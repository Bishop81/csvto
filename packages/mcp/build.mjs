// Bundles @csvto/core into the published output. core is a workspace package
// with no npm presence, so a published dependency on it would be unresolvable.
// Third-party deps stay external and are declared in package.json as normal.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

await build({
  entryPoints: ['src/index.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  platform: 'node',
  target: 'node18',
  format: 'esm',
  external: Object.keys(pkg.dependencies),
  banner: { js: '#!/usr/bin/env node' },
  logLevel: 'info',
});
