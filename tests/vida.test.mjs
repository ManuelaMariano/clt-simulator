/** Modo Vida: continuar depois do dia 30, tudo o que passa de um mês para o outro e partidas de vários jeitos. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { clearPending, data, goToDay, newGame, quiet } from './util.mjs';
import { SaveSystem } from '../js/saveSystem.js';
import { SAVE_VERSION } from '../js/gameState.js';
import { importProblem } from '../js/saveShape.js';
import { absoluteDay } from '../js/calendar.js';
import { makeVacancy } from '../js/career.js';
import { THINKING, thoughtOf } from '../js/context.js';
import { ICONS } from '../js/art.js';
import { billsAt, createBills, taxOf } from '../js/gameState.js';
import { COMPANIES } from '../js/company.js';
import { MEASURES, dreamView } from '../js/dreams.js';
import { festivalsIn } from '../js/seasons.js';
import { plant, ripen, waiting } from '../js/later.js';
import { answerRumor, friendsOf, heardRumors, spreadRumors, startRumor } from '../js/fame.js';
import { addNews, freshNews, isAway } from '../js/npcLife.js';
import { addTrait, levelOf } from '../js/traits.js';
import { dealOf, patrimonyOf, seize } from '../js/wealth.js';
import { moveBlock } from '../js/home.js';
import { lifeHints } from '../js/today.js';
import { compareMonths, yearBook } from '../js/yearbook.js';
import { moodsOf } from '../js/moods.js';
import { STYLES, simulate } from '../tools/simular-vida.mjs';

const none = () => ({ getItem: () => null, setItem() {} });
const saves = () => new SaveSystem(data, none());
/** Chega ao fim do mês e continua. */
const next = (g) => { goToDay(g, 31); const r = g.continueLife(); assert.ok(r.ok, r.reason); clearPending(g); return g; };
const life = (o) => { const g = next(newGame({ seed: 'vida', ...o })); g.state.moneyCents = 500000; return quiet(g); };

test('continuar: só depois do fim, e o que era seu continua seu', () => {
  const g = newGame({ seed: 'c1' });
  assert.equal(g.continueLife().ok, false);
  g.state.items.push('livros'); g.state.npcs.rafa.affinity = 77; goToDay(g, 31); assert.ok(g.state.finished);
  const before = structuredClone(g.state);
  assert.ok(g.continueLife().ok);
  const s = g.state;
  assert.deepEqual([s.month, s.day, s.finished, s.vida.on], [2, 1, false, true]);
  assert.equal(s.moneyCents, before.moneyCents); assert.equal(s.npcs.rafa.affinity, before.npcs.rafa.affinity); assert.ok(s.items.includes('livros')); assert.deepEqual(s.met, before.met); assert.equal(s.job.salaryCents, before.job.salaryCents);
  assert.equal(s.months.length, 1); assert.equal(g.continueLife().ok, false);
  // O dia corrido segue sem buraco, e a semana não recomeça
  assert.equal(absoluteDay(s.month, s.day), 31);
});
test('salário: um por mês em um ano inteiro, e o 13º entra uma vez', () => {
  const g = newGame({ seed: 'c2' }); const pays = {};
  for (let m = 1; m <= 12; m++) { goToDay(g, 31); pays[m] = g.state.ledger.filter((l) => l.month === m && /^Salário/.test(l.desc)).length; if (m < 12) { g.continueLife(); clearPending(g); if (!g.state.job.active) return; } }
  assert.ok(Object.values(pays).every((n) => n === 1), JSON.stringify(pays));
  assert.equal(new Set(g.state.paidOnce).size, g.state.paidOnce.length);
});
test('contas: dívida e boleto aberto atravessam o mês, e nenhum nasce em dobro', () => {
  const g = newGame({ seed: 'c3' }); g.set('routine', { pay: false }); g.set('autoPay', false);
  g.state.debts.push({ id: 'divida-1-2-0-0', desc: 'Teste', cents: 50000, dailyRate: 0.004 }); goToDay(g, 31);
  const open = g.state.bills.filter((b) => !b.paid).map((b) => b.id); assert.ok(open.length);
  g.continueLife(); const ids = g.state.bills.map((b) => b.id);
  assert.ok(open.every((id) => ids.includes(id))); assert.equal(new Set(ids).size, ids.length); assert.ok(g.state.debts.some((d) => d.id === 'divida-1-2-0-0'));
});
test('partidas da 4.0 abrem, ganham o Modo Vida e continuam para o segundo mês', () => {
  const dir = new URL('./saves-v7/', import.meta.url), files = fs.readdirSync(dir); assert.ok(files.length >= 12);
  for (const f of files) {
    const text = fs.readFileSync(new URL(f, dir), 'utf8'), old = JSON.parse(text).state, r = saves().importText(text);
    assert.ok(r.ok, `${f}: ${r.reason}`); assert.ok(r.migrated); assert.equal(r.state.version, SAVE_VERSION); assert.equal(r.state.moneyCents, old.moneyCents); assert.equal(r.state.vida.on, old.month > 1);
    assert.equal(importProblem(structuredClone(r.state), data), ''); assert.deepEqual(r.state.job, old.job);
    const g = newGame(); g.state = r.state; clearPending(g); next(g); assert.equal(g.state.month, old.month + 1, f); assert.ok(saves().importText(JSON.stringify(g.state)).ok, f);
  }
});
test('save adulterado do Modo Vida é recusado, e o limpo passa', () => {
  const base = () => structuredClone(life().state);
  assert.ok(saves().importText(JSON.stringify(base())).ok);
  const bad = [(v) => { v.dreams = ['nada']; }, (v) => { v.loans = [{ item: 'castelo', name: 'x', cents: 1, months: 1, left: 1, from: 1 }]; }, (v) => { v.invest.cdb = -5; }, (v) => { v.traits.economico = 5000; }, (v) => { v.pets = [{ id: 'dragao', name: 'x', since: 1 }]; }, (v) => { v.people = { ninguem: {} }; },
    (v) => { v.plan = { semana: ['voar'], fds: [] }; }, (v) => { v.places = ['lua']; }, (v) => { v.courses = { magia: 1 }; }, (v) => { v.dealOn = 'ontem'; }, (v) => { v.chronicle = [{ on: 'x', text: 1 }]; }];
  bad.forEach((f, i) => { const s = base(); f(s.vida); assert.equal(saves().importText(JSON.stringify(s)).ok, false, `caso ${i}`); });
});

test('dados: todo caminho aponta para algo que existe', () => {
  const ev = new Set(data.events.map((e) => e.id));
  const scan = (o, at) => { if (!o || typeof o !== 'object') return; if (o.later) for (const l of [o.later].flat()) assert.ok(ev.has(l.event), `${at}: ${l.event}`); if (o.rumor?.event) assert.ok(ev.has(o.rumor.event), at); for (const t of Object.keys(o.traits ?? {})) if (typeof o.traits[t] === 'number') assert.ok(data.traits.some((x) => x.id === t), `${at}: ${t}`); for (const v of Object.values(o)) scan(v, at); };
  for (const e of [...data.events, ...data.stories]) scan(e, e.id);
  for (const d of data.dreams) for (const s of d.steps) assert.ok(MEASURES.includes(s.is), `${d.id}: ${s.is}`);
  for (const a of data.lives) for (const [k, s] of Object.entries(a.steps)) { for (const g of s.go ?? []) assert.ok(a.steps[g.to], `${a.id}:${k}`); if (s.event) assert.ok(ev.has(s.event), s.event); }
  assert.equal(new Set(data.events.map((e) => e.id)).size, data.events.length); assert.ok(Object.keys(COMPANIES).length >= 5); assert.ok(data.traits.length >= 20);
  for (let m = 1; m <= 12; m++) for (const f of festivalsIn(data, m)) assert.ok(f.on >= 1 && f.on <= 30, f.id);
});
test('efeito borboleta: a consequência espera a hora, lembra de onde veio e acontece uma vez', () => {
  const s = life().state, e = data.events.find((x) => x.choices.some((c) => c.later)), c = e.choices.find((x) => x.later);
  s.vida.later = []; plant(s, c, { from: e.title, text: c.text }); assert.equal(waiting(s).length, 1);
  const item = s.vida.later[0]; assert.ok(item.on > absoluteDay(s.month, s.day)); assert.equal(ripen(s, data, () => true), null);
  item.on = 1; item.until = 9999; item.chance = 1; const r = ripen(s, data, () => true); assert.equal(r.event, item.event); assert.equal(ripen(s, data, () => true), null);
});
test('boatos: só andam entre quem se conhece, nunca chegam a quem não faz sentido, e dá para responder', () => {
  const g = life(), s = g.state; s.vida.rumors = []; startRumor(s, { id: 't', first: 'rafa', text: 'você faltou por causa de um pastel' });
  assert.equal(heardRumors(s).length, s.npcs.rafa.affinity >= 55 ? 1 : 0);
  for (let i = 0; i < 20; i++) spreadRumors(s, data);
  const { knows } = s.vida.rumors[0]; for (const id of knows.slice(1)) assert.ok(knows.some((k) => friendsOf(data, k).includes(id)), id); assert.ok(!knows.includes('theo') || s.social.ex);
  s.npcs.rafa.affinity = 80; s.vida.rumors[0].state = 'andando'; assert.ok(answerRumor(s, 't', 'desculpas').ok); assert.equal(answerRumor(s, 't', 'desculpas').ok, false);
});
test('personalidade: vem do hábito, o oposto enfraquece e nada passa do teto', () => {
  const s = life().state; s.vida.traits = {}; addTrait(s, data, 'consumista', 600); addTrait(s, data, 'economico', 400); assert.ok(s.vida.traits.consumista < 600); assert.equal(levelOf(s, 'economico'), 1); addTrait(s, data, 'economico', 9999); assert.ok(s.vida.traits.economico <= 1000);
});
test('conversa sobre a novidade: cada uma rende uma vez, com quatro jeitos ou mais de responder', () => {
  const g = life(), s = g.state; s.npcs.rafa.affinity = 70; assert.equal(freshNews(s, 'rafa')?.x, undefined); s.vida.news = [];
  addNews(s, { who: 'rafa', kind: 't', text: '{rafa} comprou uma bicicleta.', post: 'Pedalei.' }); assert.ok(g.npcActions('rafa').some((a) => a.id === 'novidade'));
  assert.ok(g.askNews('rafa').ok); const ev = g.currentEvent(); assert.match(ev.description, /comprou uma bicicleta/); assert.doesNotMatch(JSON.stringify([ev.title, ev.description, ev.options.map((o) => o.text)]), /[{}]{1}[a-z]/); assert.ok(ev.options.length >= 4); assert.ok(g.choose(0).ok); clearPending(g); assert.equal(g.askNews('rafa').ok, false);
});
test('Espia: curtir e comentar valem uma vez, e publicar conta só o que aconteceu', () => {
  const g = life(), s = g.state; s.vida.news = []; addNews(s, { who: 'bia', kind: 't', text: 'x', post: 'Oi' }); const { id } = g.state.vida.news[0];
  assert.ok(g.life('like', id).ok); assert.equal(g.life('like', id).ok, false); assert.ok(g.life('comment', id, 'carinhoso').ok); assert.equal(g.life('comment', id, 'carinhoso').ok, false);
  assert.equal(g.life('share', 1, 'inventado').ok, false); const m = g.state.vida.chronicle.at(-1); g.state.posted = false; assert.ok(g.life('share', m.on, m.text).ok); assert.equal(g.life('share', m.on, m.text).ok, false);
});

test('Espia: publicar todo dia por meses não deixa o mural crescer sem fim', () => {
  const g = life(); for (let i = 0; i < 100; i++) { g.state.vida.chronicle.push({ on: 1000 + i, text: `momento ${i}`, kind: 'vida', big: false }); g.state.posted = false; g.life('share', 1000 + i, `momento ${i}`); g.state.vida.chronicle.pop(); }
  assert.ok(g.state.vida.news.length <= 60); assert.ok(g.state.vida.news.some((n) => n.who === 'eu')); assert.ok(saves().importText(JSON.stringify(g.state)).ok);
});
test('lembrança criada em conversa guarda a pessoa certa, e o save volta', () => {
  const g = life(), s = g.state; s.npcs.rafa.affinity = 70; s.vida.news = []; addNews(s, { who: 'rafa', kind: 't', text: '{rafa} perdeu a chave.', tone: 'ruim' });
  assert.ok(g.askNews('rafa').ok); assert.ok(g.choose(0).ok); assert.equal(g.state.memory.at(-1).who, 'rafa'); assert.ok(saves().importText(JSON.stringify(g.state)).ok);
});

test('dinheiro: investir só muda de lugar, resgate não passa do que existe, ações pedem curso', () => {
  const g = life(), s = () => g.state, net = patrimonyOf(s(), data);
  assert.ok(g.life('fund', 'cdb', 100000).ok); assert.equal(patrimonyOf(s(), data), net); assert.equal(g.life('fund', 'cdb', -100001).ok, false); assert.equal(g.life('fund', 'acoes', 1000).ok, false); assert.equal(g.life('fund', 'cdb', 1e12).ok, false);
  assert.ok(g.life('fund', 'cdb', -100000).ok); assert.equal(patrimonyOf(s(), data), net);
});
test('acordo: junta o que está atrasado, dá desconto, cobra em parcelas e só volta depois de 90 dias', () => {
  const g = life(); g.state.moneyCents = 5000; g.state.debts = [{ id: 'divida-1-1-0-0', desc: 'x', cents: 200000, dailyRate: 0.004 }]; const d = dealOf(g.state); assert.equal(d.reason, ''); assert.ok(d.months * d.cents < d.total);
  assert.ok(g.life('deal').ok); assert.equal(g.state.debts.length, 0); assert.equal(g.state.vida.loans.length, 1); assert.equal(g.life('deal').ok, false);
  next(g); assert.ok(g.state.bills.some((b) => b.id === 'parcela-acordo-3')); assert.ok(saves().importText(JSON.stringify(g.state)).ok);
});
test('não pagar não compensa: depois de 60 dias a conta é cobrada de quem tem saldo, e o acordo não é para quem pode pagar', () => {
  const g = life(), s = g.state, bill = (id, cents) => ({ id, kind: 'agua', name: 'Água', cents, baseCents: cents, month: 1, day: 5, paid: false, late: true }); s.month = 4; s.day = 1;
  s.bills = [bill('a-1', 50000), bill('b-1', 9000000)]; s.moneyCents = 90000; assert.notEqual(dealOf({ ...s, moneyCents: 1e9 }).reason, ''); assert.deepEqual(seize(s), ['Água']); assert.equal(s.moneyCents, 40000); assert.deepEqual(seize(s), []); assert.ok(s.moneyCents >= 30000);
});
test('financiamento e moradia: exigem condição, cobram certo, e vender ou devolver encerra as parcelas', () => {
  const g = life(); assert.equal(g.life('finance', 'moto').ok, false); g.state.vida.courses.cnh = -1; g.state.job.salaryCents = 900000;
  assert.ok(g.life('finance', 'moto').ok); assert.ok(g.state.items.includes('moto')); assert.equal(g.life('finance', 'moto').ok, false); assert.ok(g.life('sell', 'moto').ok); assert.ok(!g.state.items.includes('moto')); assert.equal(g.state.vida.loans.length, 0);
  g.state.moneyCents = 900000; g.state.job.salaryCents = 500000; assert.equal(moveBlock(g.state, data, 'sozinho'), ''); assert.ok(g.life('move', 'sozinho').ok); assert.equal(g.state.housing, 'sozinho'); assert.equal(g.life('move', 'pais').ok, false); next(g); assert.match(g.state.bills.find((b) => b.kind === 'aluguel').name, /Aluguel/); assert.ok(g.life('move', 'pais').ok);
});
test('moradia: o aluguel cobrado é o que a tela mostrou, e o padrão sobe mais devagar que o salário', () => {
  for (const salaryCents of [220000, 500000, 1000000]) { const g = life({ job: { kind: 'clt', salaryCents } }), s = g.state; s.moneyCents = 3000000; for (const m of s.months) m.incomeCents = salaryCents;
    const shown = billsAt(s, data, 'sozinho'); if (g.life('move', 'sozinho').ok) { const now = createBills(g.state, data); assert.equal(now.find((b) => b.kind === 'aluguel').cents, shown.rent); assert.equal(now.reduce((t, b) => t + b.cents, 0), shown.total); assert.ok(shown.total <= salaryCents); } }
  assert.equal(taxOf(400000), 0); assert.equal(taxOf(500000), 15000); assert.ok(taxOf(1000000) < 200000);
});
test('curso: matrícula, aulas, conclusão uma vez só', () => {
  const g = life(), c = data.courses[1]; assert.ok(g.life('course', c.id).ok); assert.equal(g.life('course', data.courses[2].id).ok, false);
  for (let i = 0; i < 90 && g.state.vida.courses[c.id] !== -1; i++) { clearPending(g); g.state.attrs.energy = 90; g.perform('curso'); clearPending(g); if (g.state.summary) g.clearSummary(); if (g.state.finished) g.continueLife(); else g.autoDay(); }
  assert.equal(g.state.vida.courses[c.id], -1); assert.equal(g.life('course', c.id).ok, false);
});
test('sonhos: até três, trocáveis, e o prêmio sai uma vez', () => {
  const g = life(), free = data.dreams.filter((d) => dreamView(g.state, data, d.id).percent < 100); for (const d of free.slice(0, 3)) assert.ok(g.life('dream', d.id).ok); assert.equal(g.life('dream', free[3].id).ok, false); g.life('dream', free[0].id); assert.equal(g.state.vida.dreams.length, 2);
  for (const d of data.dreams) { const v = dreamView(g.state, data, d.id); assert.ok(v.percent >= 0 && v.percent <= 100, d.id); assert.ok(v.steps.length >= 2); }
});
test('viagem: não atravessa dia de trabalho nem o fim do mês, e os dias passam de verdade', () => {
  const g = newGame({ seed: 'vg', job: { kind: 'desempregado' }, study: false }); next(g); quiet(g); g.state.moneyCents = 900000; const t = data.trips.find((x) => !x.course), day = g.state.day;
  const r = g.travel(t.id); assert.ok(r.ok, r.reason); assert.equal(g.state.day, day + t.nights); assert.ok(g.state.vida.places.includes(t.id)); clearPending(g); goToDay(g, 30); clearPending(g); assert.equal(g.travel(t.id).ok, false);
});
test('viagem: história interrompida no meio do passeio não deixa capítulo órfão', () => {
  const g = newGame({ seed: 'vh', job: { kind: 'desempregado' }, study: false }); next(g); quiet(g); g.state.moneyCents = 900000; const love = data.stories.find((x) => x.conditions.par && x.stages.inicio.choices);
  g.state.stories.active = [{ id: love.id, stage: 'inicio', on: 1, points: 0, who: null }]; g.state.social.with = null; const t = data.trips.find((x) => !x.course);
  assert.ok(g.travel(t.id).ok); for (const p of g.state.pending) if (p.story) assert.ok(g.state.stories.active.some((x) => x.id === p.story)); const c = clearPending(g); assert.equal(g.state.pending.length, 0, c);
});
test('rotina própria: o automático segue a ordem e recusa o que não existe', () => {
  const g = life({ job: { kind: 'desempregado' } }); assert.ok(g.life('plan', { semana: ['ler', 'voar', 'ler'], fds: ['caminhar'] }).ok); assert.deepEqual(g.state.vida.plan, { semana: ['ler'], fds: ['caminhar'] });
});
test('sem emprego: o automático manda currículo e para quando chega resposta', () => {
  const g = life({ job: { kind: 'desempregado' } }); let called = false;
  for (let i = 0; i < 60 && !called; i++) { clearPending(g); if (g.state.summary) g.clearSummary(); if (g.state.finished) g.continueLife(); g.autoDay(); called = !!g.jobCall(); }
  assert.ok(called); g.set('routine', { jobs: false }); g.state.market.applications = []; clearPending(g); g.autoDay(); assert.equal(g.state.market.applications.length, 0);
});
test('vagas do Modo Vida: no máximo um cargo acima do maior que você já teve', () => {
  const g = life(), s = g.state; s.xp = 99999; s.vida.peak = 3; for (let i = 0; i < 60; i++) assert.ok(makeVacancy(s, data).job.level <= 4);
});
test('objetos: a frase muda com a situação, o ícone existe e o atalho abre um app de verdade', () => {
  const apps = new Set(['banco', 'zap', 'fome', 'loja', 'trampos', 'calendario', 'faculdade', 'vida']);
  const states = [newGame().state, life().state, life({ job: { kind: 'desempregado' } }).state]; const seen = {};
  for (const base of states) for (const energy of [10, 60]) for (const stress of [10, 80]) for (const portions of [0, 6]) for (const minute of [600, 1300]) for (const day of [3, 7, 20]) {
    const s = structuredClone(base); Object.assign(s.attrs, { energy, stress }); Object.assign(s, { portions, minute, day });
    for (const name of THINKING) { const t = thoughtOf(s, data, name); assert.ok(t.text && !/undefined|NaN|null/.test(t.text), name); (seen[name] ??= new Set()).add(t.text); if (t.go) { assert.ok(apps.has(t.go.app)); assert.ok(ICONS[t.go.ico], t.go.ico); } }
  }
  for (const name of THINKING) assert.ok(seen[name].size >= 2, name);
});
test('hoje na sua vida: nada no primeiro mês, no máximo quatro, e sempre com texto pronto', () => {
  assert.deepEqual(lifeHints(newGame().state, data), []); const g = life();
  for (let i = 0; i < 40; i++) { const h = lifeHints(g.state, data); assert.ok(h.length <= 4); for (const x of h) assert.doesNotMatch(g.say(x.text), /[{}]|undefined|NaN/); clearPending(g); if (g.state.summary) g.clearSummary(); if (g.state.finished) g.continueLife(); else g.autoDay(); }
});
test('emoções do Modo Vida: não aparecem no primeiro mês e seguem a data', () => {
  const a = newGame({ seed: 'e' }).state, ids = (s) => moodsOf(s, data).map((m) => m.id); a.day = 5; a.minute = 1200; assert.ok(!ids(a).includes('sextou'));
  const s = life().state; for (let d = 1; d <= 7; d++) { s.day = d; s.minute = 1200; s.attrs.happiness = 70; const w = (absoluteDay(s.month, d) - 1) % 7; assert.equal(ids(s).includes('sextou'), w === 4, `dia ${d}`); assert.equal(ids(s).includes('domingo_noite'), w === 6, `dia ${d}`); }
});
test('retrospectivas: comparam meses de verdade, e o ano fecha com doze', () => {
  const s = life().state; assert.equal(compareMonths(s), null); const m = s.months[0];
  s.months = Array.from({ length: 12 }, (_, i) => ({ ...m, month: i + 1, incomeCents: 1000 * (i + 1), patrimony: i * 100 })); s.month = 12;
  const c = compareMonths(s); assert.deepEqual([c.from, c.to], [11, 12]); assert.equal(c.rows.find((r) => r.id === 'incomeCents').diff, 1000); const y = yearBook(s); assert.ok(y.whole); assert.equal(y.incomeCents, 78000); assert.equal(y.patrimonyTo, 1100); assert.equal(yearBook(s, 2), null);
});
test('quem mudou de cidade não aparece em cena', () => { const s = life().state; s.vida.people.rafa = { away: 'outra cidade' }; assert.ok(isAway(s, 'rafa')); assert.equal(freshNews(s, 'rafa'), null); });

for (const style of Object.keys(STYLES)) test(`três meses no estilo ${style}: regras valem todo dia e o save volta`, () => { const r = simulate(style, 3, 'teste'); assert.equal(r.longe, 0, 'evento com quem está longe'); assert.ok(r.kb < 160, `${r.kb} KB`); assert.ok(r.repetidoMin === null || r.repetidoMin >= 5, r.perto); });

test('hora de sair: se o emprego acabou antes da resposta, a decisão fecha sem erro e sem falta', () => {
  const at = newGame({ seed: 'dt' }); clearPending(at); at.state.pending = [{ duty: 'trabalho' }]; const n = at.currentEvent().options.length;
  for (let i = 0; i < n; i++) { const g = newGame({ seed: 'dt' }); clearPending(g); assert.ok(g.resign().ok); g.state.pending = [{ duty: 'trabalho' }]; const before = g.state.stats.absences; const r = g.choose(i); if (!r.ok) continue; assert.equal(g.state.stats.absences, before); assert.ok(!g.state.pending.some((p) => p.duty)); }
});
