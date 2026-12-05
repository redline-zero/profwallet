import { build } from 'esbuild';
import fs from 'fs';

// Работает и с папкой src/, и если файлы лежат прямо в корне репозитория
const D = fs.existsSync('src/entry.js') ? 'src/' : './';
for (const f of ['entry.js', 'api.js', 'polyfill.js', 'index.html', 'ui.js', 'style.css']) {
  if (!fs.existsSync(D + f)) { console.error('Не найден файл: ' + D + f); process.exit(1); }
}

fs.rmSync('www', { recursive: true, force: true });
fs.mkdirSync('www', { recursive: true });
await build({
  entryPoints: [D + 'entry.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: 'safari15',
  outfile: 'www/app.js',
  define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"' },
  logLevel: 'info',
});
for (const f of ['index.html', 'ui.js', 'style.css']) fs.copyFileSync(D + f, 'www/' + f);
console.log('www/ готов');
