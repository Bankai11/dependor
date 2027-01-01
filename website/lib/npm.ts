import 'server-only';

import { createPublicKey, verify as cryptoVerify } from 'node:crypto';

export const REGISTRY_URL = 'https://registry.npmjs.org';

export const REGISTRY_REVALIDATE_SECONDS = 3600;

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export interface RegistryLatest {
  name: string;
  version: string;
  integrity: string | null;
  tarball: string | null;
  publishedAt: string | null;
  attestationsUrl: string | null;
  provenancePredicateType: string | null;
}

export interface ProvenanceStatus {
  /** Claim-level check of the attestation contents, not Sigstore verification. */
  verified: boolean;
  count: number;
  urls: string[];
  sourceRepository: string | null;
  workflowPath: string | null;
  runUrl: string | null;
  commit: string | null;
  predicateTypes: string[];
}

export interface SignatureStatus {
  verified: number;
  /** 1 when the version has no `dist.signatures` at all, otherwise 0. */
  missing: number;
  invalid: number;
}

interface VersionDoc {
  name?: unknown;
  version?: unknown;
  dist?: {
    integrity?: unknown;
    tarball?: unknown;
    signatures?: unknown;
    attestations?: { url?: unknown; provenance?: { predicateType?: unknown } };
  };
}

interface Packument {
  time?: Record<string, unknown>;
}

interface RegistryKey {
  keyid: string;
  key: string;
  expires: string | null;
}

interface AttestationsDoc {
  attestations?: Array<{
    predicateType?: unknown;
    bundle?: {
      dsseEnvelope?: { payload?: unknown };
      verificationMaterial?: { tlogEntries?: Array<{ logIndex?: unknown }> };
    };
  }>;
}

/** Scoped names are encoded as `@scope%2Fname`, which is what the registry expects. */
export function encodePackageName(pkg: string): string {
  return pkg.startsWith('@') ? `@${encodeURIComponent(pkg.slice(1))}` : encodeURIComponent(pkg);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error';
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

async function fetchJson(url: string): Promise<{ status: number; body: unknown }> {
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    next: { revalidate: REGISTRY_REVALIDATE_SECONDS },
  });
  if (!response.ok) {
    return { status: response.status, body: null };
  }
  return { status: response.status, body: (await response.json()) as unknown };
}

async function fetchPublishedAt(pkg: string, version: string): Promise<string | null> {
  // Separate URL, therefore separately cached by Next.js.
  const packument = await fetchJson(`${REGISTRY_URL}/${encodePackageName(pkg)}`);
  const time = (packument.body as Packument | null)?.time;
  return time ? asString(time[version]) : null;
}

// the version document has no `time` map, so the publish time needs the packument too
export async function getLatestVersion(pkg: string): Promise<Result<RegistryLatest>> {
  try {
    const latest = await fetchJson(`${REGISTRY_URL}/${encodePackageName(pkg)}/latest`);
    if (latest.status === 404) {
      return { ok: false, error: `${pkg} is not published on registry.npmjs.org` };
    }
    if (latest.body === null) {
      return { ok: false, error: `registry responded with HTTP ${latest.status}` };
    }

    const doc = latest.body as VersionDoc;
    const version = asString(doc.version);
    if (version === null) {
      return { ok: false, error: 'registry response had no version field' };
    }

    const publishedAt = await fetchPublishedAt(pkg, version);

    return {
      ok: true,
      data: {
        name: asString(doc.name) ?? pkg,
        version,
        integrity: asString(doc.dist?.integrity),
        tarball: asString(doc.dist?.tarball),
        publishedAt,
        attestationsUrl: asString(doc.dist?.attestations?.url),
        provenancePredicateType: asString(doc.dist?.attestations?.provenance?.predicateType),
      },
    };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

interface SlsaPredicateV1 {
  buildDefinition?: {
    externalParameters?: { workflow?: { repository?: unknown; path?: unknown } };
    resolvedDependencies?: Array<{ digest?: { gitCommit?: unknown } }>;
  };
  runDetails?: { metadata?: { invocationId?: unknown } };
}

interface SlsaPredicateV02 {
  invocation?: { configSource?: { uri?: unknown; entryPoint?: unknown; digest?: { sha1?: unknown } } };
  metadata?: { buildInvocationId?: unknown };
}

function decodeDssePayload(payload: unknown): Record<string, unknown> | null {
  if (typeof payload !== 'string') return null;
  try {
    const json = JSON.parse(Buffer.from(payload, 'base64').toString('utf8')) as unknown;
    return json !== null && typeof json === 'object' ? (json as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function normalizeRepository(url: string): string {
  return url
    .replace(/^git\+/, '')
    .replace(/\.git$/, '')
    .replace(/\/$/, '')
    .toLowerCase();
}

// a 404 means no attestations: ok with verified false, not an error
export async function getProvenance(
  pkg: string,
  version: string,
  options: { expectedRepository?: string; attestationsUrl?: string | null } = {},
): Promise<Result<ProvenanceStatus>> {
  const empty: ProvenanceStatus = {
    verified: false,
    count: 0,
    urls: [],
    sourceRepository: null,
    workflowPath: null,
    runUrl: null,
    commit: null,
    predicateTypes: [],
  };

  try {
    const url =
      options.attestationsUrl ??
      `${REGISTRY_URL}/-/npm/v1/attestations/${encodePackageName(pkg)}@${version}`;
    const response = await fetchJson(url);
    if (response.status === 404) {
      return { ok: true, data: empty };
    }
    if (response.body === null) {
      return { ok: false, error: `attestations endpoint responded with HTTP ${response.status}` };
    }

    const attestations = (response.body as AttestationsDoc).attestations ?? [];
    const status: ProvenanceStatus = { ...empty, count: attestations.length, urls: [url], predicateTypes: [] };
    let hasProvenance = false;

    for (const attestation of attestations) {
      const predicateType = asString(attestation.predicateType);
      if (predicateType) status.predicateTypes.push(predicateType);

      for (const entry of attestation.bundle?.verificationMaterial?.tlogEntries ?? []) {
        const logIndex =
          asString(entry.logIndex) ?? (typeof entry.logIndex === 'number' ? String(entry.logIndex) : null);
        if (logIndex) status.urls.push(`https://search.sigstore.dev/?logIndex=${logIndex}`);
      }

      if (!predicateType?.includes('slsa.dev/provenance')) continue;
      hasProvenance = true;

      const statement = decodeDssePayload(attestation.bundle?.dsseEnvelope?.payload);
      const predicate = statement?.predicate as (SlsaPredicateV1 & SlsaPredicateV02) | undefined;
      if (!predicate) continue;

      const v1Workflow = predicate.buildDefinition?.externalParameters?.workflow;
      const v02Source = predicate.invocation?.configSource;

      status.sourceRepository =
        asString(v1Workflow?.repository) ??
        (asString(v02Source?.uri)?.replace(/^git\+/, '').replace(/@.*$/, '') ?? null);
      status.workflowPath = asString(v1Workflow?.path) ?? asString(v02Source?.entryPoint);
      status.runUrl =
        asString(predicate.runDetails?.metadata?.invocationId) ??
        asString(predicate.metadata?.buildInvocationId);
      status.commit =
        asString(predicate.buildDefinition?.resolvedDependencies?.[0]?.digest?.gitCommit) ??
        asString(v02Source?.digest?.sha1);
      if (status.runUrl) status.urls.push(status.runUrl);
    }

    const repositoryMatches =
      options.expectedRepository === undefined ||
      (status.sourceRepository !== null &&
        normalizeRepository(status.sourceRepository) === normalizeRepository(options.expectedRepository));

    status.verified = hasProvenance && repositoryMatches;
    return { ok: true, data: status };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

// the registry signs "<name>@<version>:<integrity>" with ECDSA P-256 / SHA-256
export function verifyRegistrySignature(
  spkiBase64: string,
  message: string,
  signatureBase64: string,
): boolean {
  try {
    const publicKey = createPublicKey({
      key: Buffer.from(spkiBase64, 'base64'),
      format: 'der',
      type: 'spki',
    });
    return cryptoVerify(
      'sha256',
      Buffer.from(message, 'utf8'),
      publicKey,
      Buffer.from(signatureBase64, 'base64'),
    );
  } catch {
    return false;
  }
}

// publish time is fetched to reject keys that had already expired at publish
export async function getSignatures(pkg: string, version: string): Promise<Result<SignatureStatus>> {
  try {
    const [keysResponse, versionResponse, publishedAt] = await Promise.all([
      fetchJson(`${REGISTRY_URL}/-/npm/v1/keys`),
      fetchJson(`${REGISTRY_URL}/${encodePackageName(pkg)}/${version}`),
      fetchPublishedAt(pkg, version),
    ]);

    if (keysResponse.body === null) {
      return { ok: false, error: `keys endpoint responded with HTTP ${keysResponse.status}` };
    }
    if (versionResponse.status === 404) {
      return { ok: false, error: `${pkg}@${version} is not published on registry.npmjs.org` };
    }
    if (versionResponse.body === null) {
      return { ok: false, error: `registry responded with HTTP ${versionResponse.status}` };
    }

    const keys = ((keysResponse.body as { keys?: unknown }).keys ?? []) as RegistryKey[];
    const doc = versionResponse.body as VersionDoc;
    const integrity = asString(doc.dist?.integrity);
    const signatures = Array.isArray(doc.dist?.signatures)
      ? (doc.dist.signatures as Array<{ sig?: unknown; keyid?: unknown }>)
      : [];

    if (signatures.length === 0 || integrity === null) {
      return { ok: true, data: { verified: 0, missing: 1, invalid: 0 } };
    }

    const message = `${pkg}@${version}:${integrity}`;
    const result: SignatureStatus = { verified: 0, missing: 0, invalid: 0 };

    for (const signature of signatures) {
      const sig = asString(signature.sig);
      const keyid = asString(signature.keyid);
      const key = keys.find((candidate) => candidate.keyid === keyid);

      if (!sig || !key) {
        result.invalid += 1;
        continue;
      }
      if (key.expires && publishedAt && new Date(key.expires) < new Date(publishedAt)) {
        result.invalid += 1;
        continue;
      }
      if (verifyRegistrySignature(key.key, message, sig)) {
        result.verified += 1;
      } else {
        result.invalid += 1;
      }
    }

    return { ok: true, data: result };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
