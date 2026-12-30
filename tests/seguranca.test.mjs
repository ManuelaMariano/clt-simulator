/** Segurança: saves importados, política de conteúdo e ausência de HTML montado com texto. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { data, newGame } from './util.mjs';
import { SAVE_MAX, SaveSystem } from '../js/saveSystem.js';

const root = new URL('../', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, root), 'utf8');
const saves = new SaveSystem(data, { getItem: () => null, setItem() {}, removeItem() {} });
const accepts = (change) => { const s = structuredClone(newGame().state); change(s); return saves.importText(JSON.stringify(s)).ok; };

test('importação recusa campos com tipo errado, referências falsas e arquivos enormes', () => {
  assert.equal(accepts(() => {}), true);
  const hostile = {
    'lugar que não existe': (s) => { s.place = 'constructor'; }, 'aplicativo com marcação': (s) => { s.notifications.push({ text: 'oi', app: '<img src=x>', day: 1 }); },
    'texto no lugar de número': (s) => { s.today.moneyCents = '1;background:url(//x)'; }, 'objeto no lugar de texto': (s) => { s.feed.push({ who: {}, text: 'a', likes: 1, month: 1, day: 1 }); },
    'número gigante': (s) => { s.xp = 1e300; }, 'texto sem fim': (s) => { s.bills[0].name = 'a'.repeat(5000); }, 'evento falso': (s) => { s.scheduled.push({ event: 'x', on: 2 }); },
    'item falso': (s) => { s.deliveries.push({ item: 'x', purchase: 'a', arrives: 2 }); }, 'lista no lugar de resumo': (s) => { s.summary = []; }, 'nota com texto': (s) => { s.stats.exams.p1 = '10'; },
  };
  for (const [name, change] of Object.entries(hostile)) assert.equal(accepts(change), false, name);
  assert.equal(saves.importText(' '.repeat(SAVE_MAX + 1)).ok, false);
});

test('importação não deixa um save mexer no protótipo dos objetos', () => {
  const text = JSON.stringify(newGame().state).replace('"life":{', '"life":{"__proto__":{"invadido":1},');
  assert.ok(text.includes('__proto__'));
  assert.equal(saves.importText(text).ok, false);
  assert.equal({}.invadido, undefined);
});

test('toda partida exportada volta, inclusive depois de meses e com todos os saves antigos', () => {
  for (const mode of ['vida', 'desafio', 'realidade']) {
    const g = newGame({ mode });
    for (let i = 0; i < 70 && !g.state.finished; i++) {
      if (g.state.pending.length) { const o = g.currentEvent().options.findIndex((x) => x.ok); g.choose(o); } else if (g.state.summary) g.clearSummary(); else g.autoDay();
      const back = saves.importText(saves.exportText(g.state));
      assert.equal(back.ok, true, back.reason);
      assert.deepEqual(back.state, JSON.parse(JSON.stringify(g.state)));
    }
  }
  for (const dir of ['saves-v1', 'saves-v2']) for (const f of fs.readdirSync(new URL(dir, import.meta.url))) assert.equal(saves.importText(read(`tests/${dir}/${f}`)).ok, true, f);
});

test('nenhum arquivo do jogo monta HTML com texto, roda código de texto ou chama outro site', () => {
  for (const f of fs.readdirSync(new URL('js/', root))) {
    const code = read(`js/${f}`);
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|srcdoc|XMLHttpRequest|WebSocket|sendBeacon/, f);
    assert.doesNotMatch(code.replaceAll('http://www.w3.org/2000/svg', ''), /https?:\/\//, f);
  }
});

test('as duas versões limitam o que a página carrega, e os scripts do arquivo único batem com a política', () => {
  const policy = (html) => html.match(/http-equiv="Content-Security-Policy" content="([^"]*)"/)?.[1] ?? '';
  for (const html of [read('index.html'), read('clt-simulator-jogar.html')]) {
    assert.match(policy(html), /default-src 'none'/);
    assert.doesNotMatch(policy(html), /script-src[^;]*(unsafe|\*|https?:)/);
  }
  const single = read('clt-simulator-jogar.html');
  const scripts = [...single.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 2);
  for (const s of scripts) assert.ok(policy(single).includes(createHash('sha256').update(s).digest('base64')));
});
