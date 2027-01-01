// not YAML: only `key: value` lines with a bare scalar, a quoted string or a JSON array

export type FrontmatterValue = string | string[];

export interface ParsedFrontmatter {
  data: Record<string, FrontmatterValue>;
  body: string;
}

const BLOCK = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const LINE = /^([A-Za-z][\w-]*):\s*(.*)$/;

export function parseFrontmatter(source: string): ParsedFrontmatter {
  const match = BLOCK.exec(source);
  if (!match) return { data: {}, body: source };

  const data: Record<string, FrontmatterValue> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = LINE.exec(line);
    if (!kv) continue;
    const [, key, raw] = kv;
    const value = raw.trim();
    if (value.startsWith('[')) {
      const parsed: unknown = JSON.parse(value);
      if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) {
        throw new Error(`Front-matter key "${key}" must be an array of strings.`);
      }
      data[key] = parsed;
    } else {
      data[key] = value.replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
    }
  }

  return { data, body: source.slice(match[0].length) };
}
