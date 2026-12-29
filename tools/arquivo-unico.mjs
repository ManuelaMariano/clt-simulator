/** Gera clt-simulator-jogar.html: o jogo inteiro em um arquivo, que abre com dois cliques. Requer: npm install */
import fs from 'node:fs';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, root), 'utf8');
const data = Object.fromEntries(fs.readdirSync(new URL('data/', root)).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(read(`data/${f}`))]));
const js = (await build({ entryPoints: [new URL('js/main.js', root).pathname], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false })).outputFiles[0].text;
const css = ['main', 'animations', 'responsive'].map((f) => read(`css/${f}.css`)).join('\n')
  .replace(/url\("\.\.\/(assets\/[^"]+)"\)/g, (_, f) => `url("data:font/woff2;base64,${fs.readFileSync(new URL(f, root)).toString('base64')}")`);
const safe = (s) => s.replace(/<\/(script|style)/gi, '<\\/$1');
const html = read('index.html')
  .replace(/\s*<link rel="stylesheet"[^>]*>/g, '')
  .replace('href="assets/icone.svg"', () => `href="data:image/svg+xml;base64,${Buffer.from(read('assets/icone.svg')).toString('base64')}"`)
  .replace('</head>', () => `  <style>${safe(css)}</style>\n</head>`)
  .replace('<script type="module" src="js/main.js"></script>', () => `<script>window.__CLT_SIMULATOR__=${JSON.stringify(data).replace(/</g, '\\u003c')}</script>\n  <script>${safe(js)}</script>`);
fs.writeFileSync(new URL('clt-simulator-jogar.html', root), html);
console.log(`clt-simulator-jogar.html: ${Math.round(html.length / 1024)} KB`);
