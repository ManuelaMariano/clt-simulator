/** Relógio, emoções, convites do ZapZap, partidas da versão 3 e o fim definitivo no dia 30. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { data, sameNpcs, newGame, goToDay, clearPending, at , V7_CHANGED } from './util.mjs';
import { Game } from '../js/gameEngine.js';
import { clockOf } from '../js/calendar.js';
import { DURATION, MOOD_IDS, TONE_NAMES, moodsOf, nightEffects, strainEffects, phraseOf, startMood, timeLeft, nowOf } from '../js/moods.js';
import { careFor } from '../js/moodCare.js';
import { inviteEvent, inviteOptions, slotProblem } from '../js/invites.js';
import { resolveEffects } from '../js/effects.js';
import { ATTRIBUTES, SAVE_VERSION } from '../js/gameState.js';
import { ICONS } from '../js/art.js';
import { SaveSystem, migrationKey, validateState } from '../js/saveSystem.js';
import { TrainingGame, TRAINING_INVITE } from '../js/training.js';
import { retrospective } from '../js/endings.js';
import { PLACES } from '../js/scenes.js';
import { APPS } from '../js/phone.js';
import { OBJECTIVES, scoreOf } from '../js/objectives.js';

/** Partida calma: nada grave, nada ótimo. Cada teste muda só o que interessa. */
const calm = (attrs = {}, more = {}) => {
  const g = newGame({ seed: 'calma', mode: 'desafio' });
  Object.assign(g.state.attrs, { energy: 60, happiness: 55, health: 80, hunger: 30, stress: 35, knowledge: 40, reputation: 50, social: 50, ...attrs });
  g.state.study.active = false;
  Object.assign(g.state, { reserveCents: 0, ...more });
  return g;
};
const ids = (g) => moodsOf(g.state, data).map((m) => m.id);
const levelOf = (g, id) => moodsOf(g.state, data).find((m) => m.id === id)?.level ?? 0;
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

// ---------- Relógio
test('relógio: hora, período e ícone acompanham o período da partida', () => {
  const g = calm();
  assert.deepEqual(clockOf(g.state), { time: '07:00', icon: 'sun', period: 'Manhã', weekday: 'Segunda-feira', day: '01', month: 'Janeiro', year: 1 });
  for (const [minute, time, icon] of [[845, '14:05', 'afternoon'], [1200, '20:00', 'moon'], [1530, '01:30', 'moon']]) { at(g.state, minute); const c = clockOf(g.state); assert.equal(c.time, time); assert.equal(c.icon, icon); }
});
test('relógio: dia, mês e ano viram nos limites, e a semana continua', () => {
  const on = (month, day) => clockOf({ month, day, minute: 480 });
  assert.equal(on(1, 30).weekday, 'Terça-feira'); assert.equal(on(2, 1).weekday, 'Quarta-feira');
  assert.deepEqual([on(2, 1).day, on(2, 1).month, on(2, 1).year], ['01', 'Fevereiro', 1]);
  assert.deepEqual([on(12, 30).month, on(12, 30).year, on(13, 1).month, on(13, 1).year], ['Dezembro', 1, 'Janeiro', 2]);
});
test('relógio: só anda com atividade que gasta período, e o dia vira depois da noite', () => {
  const g = newGame({ seed: 'relogio', job: { kind: 'desempregado' } });
  g.state.eventsToday = 99; g.set('place', 'cozinha'); assert.equal(clockOf(g.state).time, '08:00');
  g.perform('mercado'); assert.equal(clockOf(g.state).time, '08:50', '10 de caminho e 40 de compras');
  g.perform('serie'); assert.equal(clockOf(g.state).time, '10:00', '10 de volta e uma hora de série');
  g.perform('serie', { minutes: 120 }); assert.equal(clockOf(g.state).time, '12:00');
  g.waitUntil(1380); g.perform('dormir'); clearPending(g); assert.equal(g.state.day, 2); assert.deepEqual([clockOf(g.state).time, clockOf(g.state).weekday], ['07:00', 'Terça-feira']);
});

// ---------- Emoções
test('cada emoção tem ficha completa, ícone próprio e caminhos que existem', () => {
  assert.ok(data.moods.length >= 20);
  assert.deepEqual([...MOOD_IDS].sort(), data.moods.map((m) => m.id).sort());
  const drawings = new Set();
  const known = new Set([...data.activities.map((a) => a.id), 'talk', 'invite', 'conhecer', 'pagar', 'reserva', 'bico', 'vagas', 'familia']);
  for (const m of data.moods) {
    assert.ok(m.name && m.starts && m.ends && m.category && ['buff', 'debuff', 'neutro'].includes(m.kind), m.id);
    assert.ok(m.phrases.length >= 3 && new Set(m.phrases).size === m.phrases.length, m.id);
    assert.ok(m.care.length && m.care.every((c) => known.has(c)), `${m.id}: ${m.care}`);
    const art = ICONS[`mood_${m.id}`];
    assert.ok(art && art.split('|').length === 12 && art.split('|').every((r) => r.length === 12), m.id);
    drawings.add(art);
  }
  assert.equal(drawings.size, data.moods.length);
  assert.ok(data.moods.filter((m) => m.kind === 'buff').length >= 10 && data.moods.filter((m) => m.kind === 'debuff').length >= 12);
});
test('limites: cada emoção de atributo começa e termina no ponto certo', () => {
  for (const [id, attr, off, on] of [['fome', 'hunger', 60, 61], ['estressado', 'stress', 54, 55], ['cansado', 'energy', 29, 28], ['esgotado', 'energy', 15, 14], ['doente', 'health', 30, 29], ['na_bad', 'happiness', 31, 30], ['solitario', 'social', 35, 34]]) {
    assert.ok(!ids(calm({ [attr]: off })).includes(id), `${id} em ${off}`);
    assert.ok(ids(calm({ [attr]: on })).includes(id), `${id} em ${on}`);
  }
  assert.deepEqual([60, 61, 71, 86].map((v) => levelOf(calm({ hunger: v }), 'fome')), [0, 1, 2, 3]);
  assert.deepEqual(ids(calm()), ['de_boa']);
});
test('emoções de dinheiro: atraso, preocupação e tranquilidade', () => {
  const late = calm(); late.state.bills[0].late = true;
  assert.ok(ids(late).includes('desesperado')); assert.equal(levelOf(late, 'desesperado'), 2);
  const near = calm(); near.state.moneyCents = 0; near.state.bills[0].day = 2; assert.ok(ids(near).includes('preocupado'));
  const ok = calm({}, { moneyCents: 500000, reserveCents: 30000 }); assert.ok(ids(ok).includes('tranquilo'));
  ok.state.reserveCents = 29999; assert.ok(!ids(ok).includes('tranquilo'));
});
test('sem combinações contraditórias, em todos os cantos dos atributos', () => {
  const clash = [['motivado', 'na_bad'], ['motivado', 'esgotado'], ['motivado', 'cansado'], ['focado', 'estressado'], ['focado', 'ressaca'], ['focado', 'cansado'], ['descansado', 'esgotado'], ['descansado', 'cansado'], ['em_paz', 'estressado'], ['em_paz', 'desesperado'], ['alto_astral', 'na_bad'], ['alto_astral', 'coracao_partido'], ['tranquilo', 'desesperado'], ['tranquilo', 'preocupado'], ['esgotado', 'cansado'], ['desesperado', 'preocupado'], ['economizou', 'arrependido'], ['apaixonado', 'coracao_partido'], ['pos_role', 'bateria_social'], ['sobrecarga', 'estressado']];
  for (let n = 0; n < 4000; n++) {
    const g = calm(Object.fromEntries(ATTRIBUTES.map((k, i) => [k, [0, 14, 28, 60, 90, 100][(n * 7 + i * i * 5 + Math.floor(n / (i + 1))) % 6]])), { reserveCents: n % 2 ? 90000 : 0, moneyCents: n % 3 ? 400000 : 100 });
    if (n % 5 === 0) g.state.bills[0].late = true;
    const timed = Object.keys(DURATION); startMood(g.state, timed[n % timed.length]); startMood(g.state, timed[(n * 3 + 1) % timed.length]);
    const on = new Set(ids(g));
    for (const [a, b] of clash) assert.ok(!(on.has(a) && on.has(b)), `${a} com ${b}: ${JSON.stringify(g.state.attrs)}`);
    assert.ok(on.size >= 1 && (on.size === 1 || !on.has('de_boa')));
  }
});
test('prioridade: crítico primeiro, bônus depois, e cada tom tem nome além da cor', () => {
  const g = calm({ health: 10, hunger: 65, happiness: 90 });
  const list = moodsOf(g.state, data);
  assert.equal(list[0].id, 'doente'); assert.equal(list.at(-1).kind, 'buff');
  for (const m of list) { assert.ok(TONE_NAMES[m.tone]); assert.ok(m.level >= 1 && m.level <= 3); }
});
test('duração: conta por período, renova sem somar e some sozinha', () => {
  const g = calm();
  startMood(g.state, 'realizado'); assert.equal(timeLeft(g.state, 'realizado'), 2880);
  startMood(g.state, 'realizado'); assert.equal(timeLeft(g.state, 'realizado'), 2880);
  g.state.day += 1; assert.equal(timeLeft(g.state, 'realizado'), 1440);
  g.state.day += 1; assert.ok(!ids(g).includes('realizado'));
  startMood(g.state, 'coracao_partido'); startMood(g.state, 'apaixonado'); assert.equal(g.state.moods.until.coracao_partido, undefined);
  assert.throws(() => startMood(g.state, 'fome'));
});
test('penalidades: a janela mostra o mesmo que o motor cobra, uma vez só', () => {
  const g = calm({ hunger: 80, stress: 80, health: 20, happiness: 15, social: 10 });
  const sum = {};
  for (const m of g.moods()) for (const [k, v] of Object.entries(g.moodEffects(m.id).strain)) sum[k] = (sum[k] ?? 0) + v;
  assert.deepEqual(sum, strainEffects(g.state));
  assert.deepEqual(sum, { energy: -4, health: -1, happiness: -4, stress: 1 });
  // Os níveis leves avisam antes e ainda não cobram nada
  assert.deepEqual(strainEffects(calm({ hunger: 70, stress: 70, social: 20 }).state), {});
});
test('virada do dia: bônus e tristezas têm teto; atraso e solidão contam à parte', () => {
  const g = calm(); for (const id of ['apaixonado', 'realizado', 'empolgado']) startMood(g.state, id);
  assert.equal(nightEffects(g.state, data).happiness, 2);
  const low = calm({ social: 25 }); assert.equal(nightEffects(low.state, data).happiness, -4);
  assert.equal(nightEffects(calm({ social: 10 }).state, data).happiness, undefined);
  const late = calm(); late.state.bills.forEach((b) => { b.late = true; }); assert.equal(nightEffects(late.state, data).stress, 9);
});
test('bônus: a prévia da atividade é igual ao resultado', () => {
  for (const [attrs, id] of [[{ energy: 90, stress: 10 }, 'estudar'], [{ energy: 90, stress: 10, happiness: 90 }, 'caminhar'], [{ stress: 5 }, 'videogame']]) {
    const g = calm(attrs); g.state.eventsToday = 99; g.state.job.active = false;
    const row = g.activities().find((a) => a.act.id === id);
    assert.ok(row.ok, `${id}: ${row.reason}`);
    const res = g.perform(id);
    for (const [k, v] of Object.entries(res.effects)) if (ATTRIBUTES.includes(k)) assert.ok(v === row.effects[k] || [0, 100].includes(g.state.attrs[k]) || Math.abs(v) <= Math.abs(row.effects[k]), `${id} ${k}: ${v} e ${row.effects[k]}`);
  }
  const base = resolveEffects(calm().state, data, { knowledge: 20 }, ['estudo']).knowledge;
  assert.equal(resolveEffects(calm({ energy: 90, stress: 10 }).state, data, { knowledge: 20 }, ['estudo']).knowledge, Math.round(base * 1.1));
});
test('ler as emoções não muda a partida nem gasta sorteio, e a frase varia', () => {
  const g = calm({ hunger: 90, social: 10 }); const before = JSON.stringify(g.state); const seen = new Set();
  for (const m of g.moods()) { g.moodEffects(m.id); careFor(g, m); phraseOf(g.state, m); }
  assert.equal(JSON.stringify(g.state), before);
  const [m] = g.moods(); for (const m2 of [480, 840, 1200]) { at(g.state, m2); seen.add(phraseOf(g.state, m)); } assert.equal(seen.size, 3);
});
test('cuidados: no máximo quatro, só destinos reais, e o que não dá explica o motivo', () => {
  const places = new Set(Object.keys(PLACES)), apps = new Set(APPS.map(([id]) => id));
  for (const kind of Object.keys(data.jobs.kinds)) for (const m of data.moods) {
    const g = newGame({ seed: `cuidar-${kind}`, job: { kind }, mode: 'desafio' }); g.state.moneyCents = 2000;
    const list = careFor(g, m);
    assert.ok(list.length <= 4, m.id);
    for (const c of list) {
      assert.ok(c.label && c.sub && !/[{}]|undefined/.test(c.label + c.sub), `${m.id}: ${c.label} ${c.sub}`);
      assert.ok(c.ok || c.reason, `${m.id}: ${c.label}`);
      assert.ok(places.has(c.go.place) || apps.has(c.go.app) || g.state.bills.some((b) => b.id === c.go.bill), m.id);
    }
  }
  for (const id of data.moods.filter((m) => m.kind === 'debuff').map((m) => m.id)) assert.ok(careFor(newGame({ seed: 'saida', mode: 'desafio' }), data.moods.find((m) => m.id === id)).length, `${id} sem saída`);
});

// ---------- Convites
const invited = (id, more = {}) => {
  const g = newGame({ seed: `convite-${id}`, mode: 'desafio', job: { kind: 'desempregado' } });
  g.state.moneyCents = 100000; for (const n of Object.values(g.state.npcs)) n.affinity = 80;
  g.state.invites.inbox = [{ id, on: 6, at: 1200, cheap: false, tried: false, moved: false, ...more }];
  return g;
};
test('convite aceito vira combinado, acontece na hora e cobra o que mostrou', () => {
  for (const def of data.invites) {
    const g = invited(def.id); g.state.day = 6; at(g.state, 1080); g.state.eventsToday = 99; g.state.study.active = false;
    const view = g.inviteOptions(def.id); assert.equal(view.cents + (view.preview.moneyCents ?? 0), 0);
    assert.ok(g.replyInvite(def.id, 'yes').ok, def.id); assert.equal(g.state.moneyCents, 100000, 'aceitar não cobra');
    assert.equal(g.state.stats.invites.accepted, 1);
    g.waitUntil(1185);
    const ev = g.currentEvent(); assert.ok(ev?.title.startsWith('Chegou a hora'), def.id);
    assert.ok(ev.options.length >= 2 && ev.options.at(-1).ok, 'sempre dá para desmarcar');
    const [go] = ev.options; const { moneyCents } = g.state; const res = g.choose(0); assert.ok(res.ok, `${def.id}: ${res.reason}`);
    assert.equal(g.state.moneyCents - moneyCents, go.preview.moneyCents ?? 0, def.id);
    assert.equal(g.state.invites.plans.length, 0);
  }
});
test('todo jeito de resolver um combinado funciona, inclusive no plano barato', () => {
  for (const def of data.invites) for (const cheap of def.cheap ? [false, true] : [false]) {
    const g = invited(def.id); const plan = { id: def.id, on: 6, at: 1200, cheap, guest: null, asked: [] }; g.state.invites.plans = [plan];
    for (const c of inviteEvent(g.state, data, { invite: def.id }).choices) assert.ok(c.result && c.effects && !Object.values(resolveEffects(g.state, data, c.effects, ['social'])).some(Number.isNaN), def.id);
  }
});
test('recusar conta como recusa, e quem está carente sente mais', () => {
  const g = invited('c_churras_rafa'); g.state.attrs.social = 60; const { affinity } = g.state.npcs.rafa;
  const res = g.replyInvite('c_churras_rafa', 'no'); assert.ok(res.ok); assert.equal(g.state.stats.invites.refused, 1); assert.ok(g.state.npcs.rafa.affinity < affinity); assert.equal(res.mood, 'economizou');
  const sad = invited('c_churras_rafa'); sad.state.attrs.social = 20; assert.equal(sad.replyInvite('c_churras_rafa', 'no').mood, 'frustrado');
});
test('plano mais barato e outro dia: só uma tentativa de cada', () => {
  const g = invited('c_churras_rafa'); g.replyInvite('c_churras_rafa', 'cheap');
  const [item] = g.state.invites.inbox; assert.ok(item.tried);
  const again = g.inviteOptions('c_churras_rafa').options.find((o) => o.key === 'cheap'); assert.ok(item.cheap ? !again : !again.ok);
});
test('agenda: trabalho e outro combinado bloqueiam o sim, com motivo', () => {
  const g = newGame({ seed: 'agenda' });
  assert.match(slotProblem(g.state, data, 2, 600), /trabalha/); assert.equal(slotProblem(g.state, data, 2, 1200), '');
  g.state.invites.plans = [{ id: 'c_rodizio', on: 2, at: 1200 }]; assert.match(slotProblem(g.state, data, 2, 1200), /combinou/);
  g.state.invites.inbox = [{ id: 'c_churras_rafa', on: 2, at: 840, cheap: false, tried: false, moved: false }];
  const list = inviteOptions(g.state, data, 'c_churras_rafa').options; assert.equal(list.find((o) => o.key === 'yes').ok, false); assert.ok(list.find((o) => o.key === 'move').ok);
});
test('mensagem ignorada e furo têm consequência; levar alguém depende de afinidade', () => {
  const g = invited('c_churras_rafa', { on: 1 }); const { affinity } = g.state.npcs.rafa; g.state.eventsToday = 99;
  goToDay(g, 2); assert.equal(g.state.stats.invites.missed, 1); assert.ok(g.state.npcs.rafa.affinity < affinity);
  const h = invited('c_churras_rafa'); h.replyInvite('c_churras_rafa', 'yes'); h.state.npcs.bia.affinity = 10;
  assert.match(h.guestOptions('c_churras_rafa').find((x) => x.id === 'bia').reason, /intimidade/); assert.equal(h.inviteGuest('c_churras_rafa', 'bia').ok, false);
});
test('no mês, convites chegam sem lotar, sem repetir e em dias espalhados', () => {
  for (let n = 0; n < 12; n++) {
    const g = newGame({ seed: `mes-${n}`, mode: 'desafio' }); const days = new Set(); const seen = [];
    for (let i = 0; i < 400 && !g.state.finished; i++) {
      clearPending(g); if (g.state.summary) g.clearSummary();
      assert.ok(g.state.invites.inbox.length + g.state.invites.plans.length <= 3);
      for (const x of [...g.state.invites.inbox]) { seen.push(x.id); days.add(g.state.day); g.replyInvite(x.id, 'no'); }
      if (!g.state.finished) g.autoDay();
    }
    assert.equal(new Set(seen).size, seen.length, 'convite repetido'); assert.ok(days.size >= 4 && seen.length <= 14, `${seen.length} em ${days.size} dias`);
  }
});

// ---------- Eventos opcionais
test('quarenta eventos novos ou mais, com três a cinco opções diferentes e uma que cabe no bolso vazio', () => {
  const list = data.events.filter((e) => e.id.startsWith('v_'));
  assert.ok(list.length >= 40, String(list.length));
  for (const e of list) {
    assert.ok(e.choices.length >= 3 && e.choices.length <= 5, e.id);
    assert.equal(new Set(e.choices.map((c) => c.text)).size, e.choices.length, e.id);
    assert.equal(new Set(e.choices.map((c) => JSON.stringify(c.effects ?? c.outcomes ?? c))).size, e.choices.length, e.id);
    assert.ok(e.choices.some((c) => !((c.effects?.moneyCents ?? 0) < 0)), e.id);
  }
});

// ---------- Fim do mês
test('dia 30 encerra a partida de vez, em toda dificuldade', () => {
  for (const difficulty of Object.keys(data.config.difficulties)) {
    const g = newGame({ seed: `fim-${difficulty}`, mode: 'desafio', difficulty }); goToDay(g, 31);
    assert.equal(g.state.finished, true); assert.equal(g.state.day, 30); assert.equal(typeof g.nextMonth, 'undefined');
    const before = JSON.stringify(g.state);
    assert.equal(g.perform('nada').ok, false); assert.equal(g.autoDay().ok, false); assert.equal(JSON.stringify(g.state), before);
    const r = retrospective(g.state);
    assert.ok(r.title && r.rankTitle && r.score.total >= 0 && r.score.total <= 1000 && data.moods.some((m) => m.id === r.mood));
    for (const k of ['incomeCents', 'spentCents', 'leftCents', 'debtCents', 'billsPaid', 'billsTotal', 'lateBills', 'leisureCents', 'impulseCents', 'workedDays', 'absences', 'moodDays']) assert.ok(Number.isInteger(r[k]), k);
    assert.equal(g.state.history.length, 30);
  }
});

// ---------- Tutorial e partidas antigas
test('tutorial: o cochilo muda a hora e dá fome, cozinhar resolve, e sobra um bônus para mostrar', () => {
  for (const kind of Object.keys(data.jobs.kinds)) for (const day of [1, 15, 30]) {
    const real = newGame({ seed: `aula-${kind}`, job: { kind } }); real.state.day = day; const t = new TrainingGame(data, real.state);
    assert.ok(t.perform('cochilar').ok); assert.equal(clockOf(t.state).time, '09:30'); assert.equal(t.state.pending.length, 0);
    assert.ok(t.moods().findIndex((m) => m.id === 'fome') < 4 && t.moods().some((m) => m.id === 'fome'), kind);
    assert.ok(t.perform('mercado').ok); const cook = t.perform('cozinhar'); assert.ok(cook.ok, `${kind}: ${cook.reason}`);
    assert.ok(!t.moods().some((m) => m.id === 'fome')); assert.ok(t.moods().some((m) => m.kind === 'buff'), JSON.stringify(t.moods().map((m) => m.id)));
    assert.equal(t.inviteOptions(TRAINING_INVITE).clash, '', `${kind} dia ${day}`);
  }
});
test('partidas reais da versão 3 migram sem perder nada e jogam até o fim', () => {
  const dir = new URL('./saves-v3/', import.meta.url); const files = fs.readdirSync(dir); assert.ok(files.length >= 10);
  for (const f of files) {
    const raw = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')); const old = raw.state ?? raw; const store = memory(); store.setItem('sobrou-mes:slot:1', JSON.stringify(old));
    const res = new SaveSystem(data, store).load(1); assert.equal(res.ok, true, `${f}: ${res.reason}`); assert.equal(res.migrated, true);
    assert.equal(store.getItem(migrationKey(1, 3)), JSON.stringify(old), 'cópia do original guardada');
    const s = res.state; assert.equal(s.version, SAVE_VERSION);
    for (const k of Object.keys(old)) if (!['version', ...V7_CHANGED, 'stats', 'tutorial'].includes(k)) assert.deepEqual(k === 'npcs' ? sameNpcs(s, old) : k === 'social' ? { love: s.social.love, ex: s.social.ex, together: s.social.together } : k === 'people' ? { ...s.people, luna: undefined } : s[k], k === 'people' ? { ...old.people, luna: undefined } : old[k], `${f}: ${k}`);
    for (const k of Object.keys(old.stats)) assert.deepEqual(s.stats[k], old.stats[k], `${f}: stats.${k}`);
    const g = new Game(data, s); if (g.state.market.interview) continue;
    goToDay(g, 31); assert.equal(g.state.finished, true, f); assert.equal(g.state.month, old.month); assert.deepEqual(validateState(JSON.parse(JSON.stringify(g.state)), data), [], f); assert.ok(retrospective(g.state).title);
  }
});
test('save adulterado nas partes novas é recusado', () => {
  const base = () => JSON.parse(JSON.stringify(newGame({ seed: 'adulterado' }).state)); const saves = new SaveSystem(data, memory());
  const bad = [(s) => { s.moods.until.constructor = 5; }, (s) => { s.moods.until.realizado = 1e9; }, (s) => { s.moods.seen = ['invasor']; }, (s) => { s.invites.inbox = [{ id: '__proto__', on: 2, at: 840 }]; }, (s) => { s.invites.plans = [{ id: 'c_rodizio', on: 'hoje', at: 9999 }]; }, (s) => { delete s.invites; }, (s) => { s.stats.money = 'muito'; }];
  bad.forEach((f, i) => { const s = base(); f(s); assert.equal(saves.importText(saves.exportText(s)).ok, false, `caso ${i}`); });
  assert.equal(saves.importText(saves.exportText(base())).ok, true);
  assert.ok(nowOf(base()) > 0);
});
test('nota S pede vida além do saldo: quem termina só ou infeliz para no A', () => {
  const g = calm({ happiness: 90, social: 80, energy: 90, health: 95, stress: 5, hunger: 10 }, { moneyCents: 900000, reserveCents: 50000 });
  const s = g.state; for (const b of s.bills) b.paid = true;
  Object.assign(s.job, { prod: 95, stability: 95 }); s.objectives = ['reserva', 'feliz', 'calmo'];
  assert.ok(s.objectives.every((id) => OBJECTIVES[id].done(s))); assert.equal(scoreOf(s).rank, 'S'); assert.equal(scoreOf(s).heldBack, false);
  s.attrs.social = 30; const alone = scoreOf(s); assert.ok(alone.total >= 900, String(alone.total)); assert.equal(alone.rank, 'A'); assert.equal(alone.heldBack, true);
});
test('combinado que já está sendo perguntado não pode ser desmarcado por fora', () => {
  const g = calm(); at(g.state, 840); g.state.invites.plans = [{ id: 'c_rodizio', on: 1, at: 840, cheap: false, guest: null, asked: [] }]; g.state.pending = [{ invite: 'c_rodizio' }];
  assert.equal(g.cancelPlan('c_rodizio').ok, false); assert.equal(g.inviteGuest('c_rodizio', 'bia').ok, false); assert.match(g.currentEvent().title, /Rodízio/);
  clearPending(g); assert.equal(g.state.invites.plans.length, 0);
});
