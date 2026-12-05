import { build } from 'esbuild';
import fs from 'fs';

fs.rmSync('www', { recursive: true, force: true });
fs.mkdirSync('www', { recursive: true });
await build({
  entryPoints: ['src/entry.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: 'safari15',
  outfile: 'www/app.js',
  define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"' },
  logLevel: 'info',
});
for (const f of ['index.html', 'ui.js', 'style.css']) fs.copyFileSync('src/' + f, 'www/' + f);
console.log('www/ готов');
