import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  // no source maps in the tarball, and unminified so the published JS is reviewable
  sourcemap: false,
  minify: false,
  splitting: false,
  treeshake: true,
  clean: true,
  target: 'node18',
  platform: 'node',
  outDir: 'dist',
});
