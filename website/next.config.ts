import path from 'node:path';

import type { NextConfig } from 'next';

// the package docs live outside the website root; trace them or they are missing at runtime
const packageDocs = ['../dependor-di/*.md', '../dependor-di/package.json'];

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(process.cwd(), '..'),
  outputFileTracingIncludes: {
    '/security': packageDocs,
    '/security/threat-model': packageDocs,
    '/security/policy': packageDocs,
  },
};

export default nextConfig;
