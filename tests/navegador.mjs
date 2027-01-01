/**
 * Teste de ponta a ponta no navegador, com o jogo de verdade.
 *   npm install --no-save playwright-core && npx playwright-core install chromium
 *   node tests/navegador.mjs [url] [parte ...]
 * Sem url, abre o próprio servidor. Com file:///.../clt-simulator-jogar.html, testa o arquivo único.
 * Partes: criar tutorial rolagem telas toques teclado antigas seguranca vida. CHROMIUM=caminho usa um navegador já instalado.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { clearPending, newGame } from './util.mjs';
import { setClock } from '../js/time.js';

const HERE = import.meta.dirname, ROOT = path.dirname(HERE), SLOT = 'sobrou-mes:slot:1';
const SIZES = [[360, 800], [390, 844], [412, 915], [768, 1024], [1366, 768], [1920, 1080]];
const args = process.argv.slice(2), given = args[0]?.includes('://') ? args.shift() : null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

const server = given ? null : http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.split('?')[0]), file = path.join(ROOT, name === '/' ? 'index.html' : name);
  fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] ?? 'text/plain' }); res.end(err ? '' : body); });
});
if (server) await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
const URL_ = given ?? `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--no-sandbox'] });

const results = [];
const check = (name, value, extra = '') => { results.push(!!value); console.log(`${value ? 'ok   ' : 'FALHA'} ${name}${value || !extra ? '' : `: ${extra}`}`); };

/** Uma página limpa. `state` entra como a partida do espaço 1. */
async function open([width, height], { state = null, calm = true } = {}) {
  const small = width < 1000;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: small, isMobile: small, reducedMotion: calm ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL_);
  if (state) { await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SLOT, typeof state === 'string' ? state : JSON.stringify(state)]); await page.reload(); await page.click('[data-play=continue]'); }
  return { ctx, page, errors, saved: () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SLOT) };
}
/** Partida pronta: no dia 1, sem nada pendente, no lugar e na hora pedidos. */
function match(place = 'quarto', minute = 700, change = () => {}) {
  const g = newGame({ seed: 'visual', plot: true, name: 'Ana', gender: 'mulher' });
  g.setTutorial('concluido'); clearPending(g); g.state.shift = null; g.state.place = place; setClock(g.state, minute); g.state.duty.ask = null; g.state.duty.out = true;
  change(g);
  return g.state;
}
/** Uma partida já vivida, de tests/saves-v8. */
function later(name, change = () => {}) { const s = JSON.parse(fs.readFileSync(path.join(HERE, 'saves-v8', `${name}.json`), 'utf8')); change(s); return s; }
/** Fecha o resumo do dia e responde o que aparecer, até a sala ficar livre. */
async function settle(page) {
  await page.waitForSelector('dialog[open]', { timeout: 3000 }).catch(() => {});
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(120);
    if (!await page.locator('dialog[open]').count()) return;
    const choice = page.locator('dialog[open] .choice:not(:disabled)');
    await (await choice.count() ? choice.first() : page.locator('dialog[open] .primary, dialog[open] .close').first()).click();
  }
}
/** Passa as páginas até o item aparecer. */
async function reach(page, sel) { const back = page.locator('.phone [data-page=prev]'); while (await back.count() && await back.isEnabled()) await back.click(); for (let i = 0; i < 12 && !await page.locator(sel).first().isVisible(); i++) await page.locator('.phone [data-page=next]').click(); }
/** Nada sobra para o lado, o jogo não rola a página e nenhum botão é pequeno demais para o dedo. */
const measure = (page) => page.evaluate(() => {
  const bad = [], html = document.documentElement, top = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (html.scrollWidth > innerWidth) bad.push('página larga');
  if (document.querySelector('.game') && html.scrollHeight > innerHeight + 1) bad.push('página rola');
  if (top && top.scrollWidth > top.clientWidth + 1) bad.push('janela larga');
  for (const b of (top ?? document).querySelectorAll('button')) {
    const r = b.getBoundingClientRect();
    if (r.width && getComputedStyle(b).visibility !== 'hidden' && (r.width < 34 || r.height < 34)) bad.push(`${b.getAttribute('aria-label') ?? b.textContent}: ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return bad;
});

/** Caixas que ainda precisam rolar, entre as que o seletor pega. */
const scrolls = (page, sel) => page.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.offsetParent && e.scrollHeight > e.clientHeight + 2).map((e) => `${e.className} rola ${e.scrollHeight} em ${e.clientHeight}`), sel);

const PARTS = {
  /** No celular, o principal fica à vista: nada de descer até o fim. */
  async rolagem() {
    const all = [[360, 640], ...SIZES.slice(0, 4), [844, 390]];
    for (const group of [all.slice(0, 3), all.slice(3)]) await Promise.all(group.map(async (size) => {
      const bad = [], see = async (page, name, sel) => { await page.waitForTimeout(100); bad.push(...(await scrolls(page, sel)).map((b) => `${name}: ${b}`), ...(await measure(page)).map((b) => `${name}, ${b}`)); };
      const { ctx, page, errors } = await open(size, { state: match('praca', 1000) });
      try {
        await settle(page);
        for (const place of ['praca', 'quarto', 'cozinha', 'shopping', 'faculdade']) {
          if (place !== 'praca') { await page.click(`.places [data-place=${place}]`); await settle(page); }
          await see(page, place, '.here');
          for (const sel of ['.clock', '.wallet', '.places', '.attrs', '.dock']) if (!await page.locator(sel).first().isVisible()) bad.push(`${place}: ${sel} fora da tela`);
        }
        if (await page.isVisible('.phone-fab')) await page.click('.phone-fab');
        for (const app of ['banco', 'zap', 'fome', 'loja', 'trampos', 'calendario', 'faculdade', 'socialapp', 'vida']) { await page.click('.home-btn'); await page.click(`[data-app=${app}]`); await see(page, app, '.phone-body'); }
      } catch (e) { bad.push(e.message.split('\n').slice(0, 9).join(' ')); }
      await ctx.close();
      const end = await open(size, { state: later('fim-do-ano') });
      try {
        for (let i = 0; i < 6 && !await end.page.locator('.end-hero').count(); i++) await settle(end.page);
        const tabs = end.page.locator('.end > .tabs button'); for (let i = 0; i < await tabs.count(); i++) { await tabs.nth(i).click(); await see(end.page, await tabs.nth(i).innerText(), '.end-body'); }
      } catch (e) { bad.push(`fim: ${e.message.split('\n')[0]}`); }
      await end.ctx.close();
      check(`nada rola até o fim em ${size.join('x')}`, !bad.length && !errors.length && !end.errors.length, [...bad, ...errors, ...end.errors].slice(0, 4).join(' | '));
    }));
  },
  async criar() {
    const { ctx, page, errors, saved } = await open(SIZES[1]);
    await page.click('[data-play=new]'); await page.click('[data-id=next]');
    check('sem nome não passa do primeiro passo', await page.locator('[data-id=name]').isVisible()); await page.fill('[data-id=name]', 'Ana');
    const bad = [];
    for (let i = 0; i < 12 && await page.locator('[data-id=next]').count(); i++) { bad.push(...await measure(page), ...await scrolls(page, '.creator-body')); await page.click('[data-id=next]'); await page.waitForTimeout(80); }
    check('criação em passos, sem rolar', !bad.length, bad.slice(0, 3).join(' | ')); await page.click('[data-id=start]');
    await page.waitForSelector('.game');
    check('partida nova grava sozinha', (await saved())?.name === 'Ana');
    await page.reload(); await page.click('[data-play=continue]'); await page.waitForSelector('.game');
    check('partida continua depois de recarregar', (await saved())?.name === 'Ana' && !errors.length, errors[0]);
    await ctx.close();
  },
  async tutorial() {
    await Promise.all([SIZES[0], SIZES[4]].map(async (size) => {
      const { ctx, page, errors } = await open(size, { state: match('quarto', 420, (g) => { g.state.tutorial = { status: 'novo', step: 0 }; g.state.tutorialDone = false; }) });
      let id = '', steps = 0;
      try {
        await page.waitForSelector('.tour');
        for (; steps < 45; steps++) {
          id = await page.locator('.tour').getAttribute('data-step', { timeout: 400 }).catch(() => null);
          if (!id) break;
          await tourStep(page, id); if (id === 'fim') break;
          await page.waitForTimeout(260);
          for (let i = 0; i < 6 && await page.locator('.tour').getAttribute('data-step', { timeout: 300 }).catch(() => null) === id; i++) await page.waitForTimeout(250);
          if (await page.locator('.tour').getAttribute('data-step', { timeout: 300 }).catch(() => null) === id) throw new Error('não avançou');
        }
        check(`tutorial inteiro em ${size.join('x')}`, steps >= 20 && !errors.length, errors[0]);
      } catch (e) { check(`tutorial inteiro em ${size.join('x')}`, false, `${id}: ${e.message.split('\n')[0]}`); }
      await ctx.close();
    }));
  },
  async telas() {
    const SCREENS = {
      jogo: [match(), async () => {}],
      agenda: [match(), (p) => p.click('.mission-btn')],
      família: [match(), async (p) => { if (await p.isVisible('.phone-fab')) await p.click('.phone-fab'); await p.click('.home-btn'); await p.click('[data-app=zap]'); await reach(p, '[data-key=familia]'); await p.click('[data-key=familia]'); }],
      'quem é': [match(), async (p) => { if (await p.isVisible('.phone-fab')) await p.click('.phone-fab'); await p.click('.home-btn'); await p.click('[data-app=zap]'); await reach(p, '[data-npc=pai]'); await p.click('[data-npc=pai]'); await p.click('.phone [data-tab=quem]'); }],
      você: [match(), (p) => p.click('.you-btn')],
      'o que fazer': [match(), (p) => p.click('[data-key=what]')],
      trabalhar: [match('escritorio', 530, (g) => { g.state.duty.out = false; }), (p) => p.click('.here [data-act=trabalhar]')],
      pessoa: [match('praca', 1000), (p) => p.click('.here [data-person]')],
      cozinhar: [match('cozinha', 700), (p) => p.click('[data-spot="Fogão e pia"]')],
    };
    for (const pair of [SIZES.slice(0, 3), SIZES.slice(3)]) await Promise.all(pair.map(async (size) => {
      const bad = []; let all = [];
      for (const [name, [state, act]] of Object.entries(SCREENS)) {
        const { ctx, page, errors } = await open(size, { state });
        try { await settle(page); await act(page); await page.waitForTimeout(250); bad.push(...(await measure(page)).map((b) => `${name}, ${b}`)); } catch (e) { bad.push(`${name}: ${e.message.split('\n')[0]}`); }
        all = all.concat(errors); await ctx.close();
      }
      check(`${Object.keys(SCREENS).length} telas em ${size.join('x')}`, !bad.length && !all.length, [...bad, ...all].slice(0, 3).join(' | '));
    }));
  },
  async toques() {
    // Joga tocando ao acaso, por 20 segundos em cada tamanho
    await Promise.all([[SIZES[0], later('mes-6')], [SIZES[1], match('quarto', 420)], [SIZES[4], later('fim-do-mes-1')]].map(async ([size, state], i) => {
      const { ctx, page, errors } = await open(size, { state });
      if (state.finished) { await settle(page); await page.click('[data-go=continuar]:visible'); await page.waitForSelector('.game'); }
      await page.waitForSelector('.game');
      let r = 77 + i * 31, taps = 0, wide = ''; const until = Date.now() + 20000;
      while (Date.now() < until && await page.locator('.game').count()) {
        r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; taps += 1;
        wide ||= await page.evaluate((pick) => {
          const top = [...document.querySelectorAll('dialog[open]')].at(-1);
          const all = [...(top ?? document).querySelectorAll('button:not(:disabled)')].filter((e) => e.offsetParent && !/Pausa|Excluir|Importar|Exportar|Sair para|demiss|tutorial|Apagar/i.test(e.getAttribute('aria-label') ?? e.textContent));
          const main = all.filter((e) => e.matches('.primary, [data-confirm], .choice')), pool = main.length && pick % 2 ? main : all;
          pool[(pick >> 3) % pool.length]?.click();
          return document.documentElement.scrollWidth > innerWidth ? `sobrou para o lado depois de ${pool[0]?.textContent}` : '';
        }, r).catch(() => '');
        await page.waitForTimeout(10);
      }
      check(`toques ao acaso em ${size.join('x')} (${taps})`, taps > 100 && !errors.length && !wide, errors[0] ?? wide);
      await ctx.close();
    }));
  },
  /** Depois do dia 30: as três opções, o mês seguinte, todas as telas novas, a conversa sobre a novidade e o objeto que muda. */
  async vida() {
    for (const pair of [SIZES.slice(0, 3), SIZES.slice(3)]) await Promise.all(pair.map(async (size) => {
      const bad = [], look = async (page, name) => { await page.waitForTimeout(120); bad.push(...(await measure(page)).map((b) => `${name}, ${b}`)); if (/\{[a-z]+[:}]|undefined|NaN/.test(await page.locator('body').innerText())) bad.push(`${name}: texto por preencher`); };
      const { ctx, page, errors, saved } = await open(size, { state: later('fim-do-mes-1') });
      try {
        await settle(page); await page.waitForSelector('.end-hero'); const before = await saved();
        const more = page.locator('.end > .tabs button', { hasText: 'Mais' }); if (await more.isVisible()) await more.click();
        for (const go of ['continuar', 'nova', 'menu']) if (!await page.locator(`[data-go=${go}]`).count()) bad.push(`falta a opção ${go}`);
        await look(page, 'fim do mês'); await page.click('[data-go=continuar]:visible'); await page.waitForSelector('.game'); await look(page, 'mês novo');
        const now = await saved(); if (now.month !== before.month + 1 || now.moneyCents !== before.moneyCents) bad.push('o mês novo perdeu alguma coisa');
      } catch (e) { bad.push(`continuar: ${e.message.split('\n')[0]}`); }
      await ctx.close();
      const life = await open(size, { state: later('mes-6', (s) => { s.pending = []; s.attrs.energy = 20; setClock(s, 1290); s.place = 'quarto'; s.shift = null; s.vida.news.push({ id: 'duda-9-t', who: 'duda', kind: 't', text: '{duda} adotou uma tartaruga.', post: 'Bem-vinda.', tone: 'bom', on: 159, liked: false, replied: '' }); s.vida.people.duda.away = ''; }) }), p = life.page;
      try {
        await settle(p);
        await p.click('[data-spot=Cama]'); await p.waitForSelector('.thought'); await look(p, 'cama'); await p.click('dialog[open] .close');
        if (await p.isVisible('.phone-fab')) await p.click('.phone-fab');
        await p.click('.home-btn'); await p.click('[data-app=vida]');
        for (const id of ['sonhos', 'jeito', 'aberto', 'linha', 'boatos', 'pessoas', 'moradia', 'casa', 'cursos', 'viagens', 'rotina']) { await reach(p, `[data-life=${id}]`); await p.click(`[data-life=${id}]`); await look(p, id); await p.click('.back'); }
        await p.click('.home-btn'); await p.click('[data-app=banco]'); await p.click('[data-tab=futuro]'); await look(p, 'futuro');
        await p.click('.home-btn'); await p.click('[data-app=socialapp]'); await look(p, 'Espia');
        await p.click('.home-btn'); await p.click('[data-app=zap]'); await reach(p, '[data-npc=duda]'); await p.click('[data-npc=duda]'); await p.click('[data-act=novidade]'); await p.waitForSelector('dialog[open] .choice'); await look(p, 'novidade');
        if (!(await p.locator('dialog[open]').last().innerText()).includes('tartaruga')) bad.push('a conversa não cita a novidade');
      } catch (e) { bad.push(`vida: ${e.message.split('\n').slice(0, 3).join(' ')}`); }
      check(`Modo Vida em ${size.join('x')}`, !bad.length && !errors.length && !life.errors.length, [...bad, ...errors, ...life.errors].slice(0, 3).join(' | '));
      await life.ctx.close();
    }));
  },
  async teclado() {
    const { ctx, page, errors } = await open(SIZES[4], { state: match() });
    await settle(page);
    for (const [key, sel] of [['j', 'dialog [data-tab]'], ['v', 'dialog'], ['h', 'dialog']]) {
      await page.keyboard.press(key); await page.waitForTimeout(150);
      check(`tecla ${key.toUpperCase()} abre e Esc fecha`, await page.locator(sel).count());
      await page.keyboard.press('Escape'); await page.waitForTimeout(120);
      if (await page.locator('dialog[open]').count()) check(`Esc depois de ${key}`, false);
    }
    check('teclado sem erros', !errors.length, errors[0]); await ctx.close();
  },
  async antigas() {
    const files = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((v) => fs.readdirSync(path.join(HERE, `saves-v${v}`)).filter((f) => f.endsWith('.json')).map((f) => [v, f]));
    const bad = [];
    const one = async ([v, f]) => {
      const raw = JSON.parse(fs.readFileSync(path.join(HERE, `saves-v${v}`, f), 'utf8')), old = raw.state ?? raw;
      const { ctx, page, errors } = await open(SIZES[4], { state: old });
      try {
        await page.waitForSelector('.game, .end-hero');
        const copy = await page.evaluate((k) => localStorage.getItem(k), `${SLOT}:v${v}`);
        if (copy !== JSON.stringify(old)) bad.push(`${v}/${f}: cópia do original`);
        if (errors.length) bad.push(`${v}/${f}: ${errors[0]}`);
      } catch (e) { bad.push(`${v}/${f}: ${e.message.split('\n')[0]}`); }
      await ctx.close();
    };
    for (let i = 0; i < files.length; i += 6) await Promise.all(files.slice(i, i + 6).map(one));
    check(`${files.length} partidas das versões 1 a 8 abrem e guardam o original`, !bad.length, bad.slice(0, 3).join(' | '));
  },
  async seguranca() {
    const { ctx, page } = await open(SIZES[4]);
    const outside = []; await ctx.route('https://example.com/**', (r) => { outside.push(r.request().url()); r.abort(); });
    const fake = JSON.parse(fs.readFileSync(path.join(HERE, 'saves-v2', 'realidade.json'), 'utf8')); fake.state.place = 'constructor';
    await page.click('text=Partidas salvas');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.slot').first().locator('text=Importar').click()]);
    await chooser.setFiles({ name: 'falso.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fake)) });
    await page.waitForTimeout(400);
    check('arquivo com dado falso é recusado', await page.evaluate((k) => localStorage.getItem(k) === null, SLOT));
    await page.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.invadido = 1'; document.body.append(s); const i = new Image(); i.src = 'https://example.com/x.png'; document.body.append(i); fetch('https://example.com/y').catch(() => {}); });
    await page.waitForTimeout(400);
    check('código injetado não roda e nada sai para outro site', await page.evaluate(() => window.invadido === undefined) && !outside.length);
    await ctx.close();
    const evil = await open(SIZES[1], { state: match('quarto', 700, (g) => { g.state.name = '<img src=x>'; }) });
    await settle(evil.page); await evil.page.click('.you-btn');
    check('nome com HTML aparece como texto', await evil.page.locator('dialog img[src=x]').count() === 0 && (await evil.page.locator('dialog').innerText()).includes('<img'));
    await evil.ctx.close();
  },
};

/** Faz um passo do tutorial como a pessoa faria. */
async function tourStep(page, id) {
  const next = page.locator('.coach .primary');
  if (await next.count()) { await next.click(); return; }
  const click = async (s) => { await page.click(s); await page.waitForTimeout(60); };
  const close = () => click('dialog[open] .close, dialog[open] .modal-actions .ghost');
  const DO = {
    tempo: async () => { await click('.here [data-act=cochilar]'); await click('[data-confirm=cochilar]'); },
    agora: async () => { await click('[data-key=what]'); await close(); },
    lugar: async () => { await click('.places [data-place=supermercado]'); },
    compras: async () => { await click('.here [data-act=mercado]'); await click('[data-confirm=mercado]'); },
    emocao: async () => { await click('[data-mood=fome]'); await close(); },
    cuidar: async () => { await click('.here [data-act=cozinhar]'); await click('[data-confirm=cozinhar]'); },
    pagar: () => page.click('[data-bill="treino-luz"] button'),
    convite: () => page.click('[data-act=invite] button'),
  };
  if (DO[id]) { await DO[id](); return; }
  await page.evaluate(() => {
    const r = document.querySelector('.tour-ring').getBoundingClientRect();
    const hit = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2).find((x) => x.matches('button, button *'));
    (hit?.closest('button') ?? document.querySelector('.phone-body button:not(:disabled)')).click();
  });
}

for (const name of args.length ? args : Object.keys(PARTS)) {
  if (!PARTS[name]) { console.log(`Parte desconhecida: ${name}`); results.push(false); continue; }
  try { await PARTS[name](); } catch (e) { check(name, false, e.message.split('\n')[0]); }
}
await browser.close(); server?.close();
console.log(`${results.filter(Boolean).length} de ${results.length} verificações passaram`);
process.exitCode = results.every(Boolean) ? 0 : 1;
