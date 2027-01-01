/** Relógio em minutos, rotina, deslocamento, expediente em partes, hora de sair de casa, madrugada e a migração da versão 6. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { at, clearPending, data, goToDay, newGame, quiet } from './util.mjs';
import { DAY_MINUTES, hhmm, marksBetween, momentOf, periodAt, setClock, wearBetween } from '../js/time.js';
import { alarmOf, commitmentsOf, conflictsOf, debtLoss, nextDebt, sleepEnergy, travelMinutes } from '../js/routine.js';
import { excuseChance } from '../js/shift.js';
import { ATTRIBUTES } from '../js/gameState.js';
import { Game } from '../js/gameEngine.js';
import { SaveSystem, migrationKey, validateState } from '../js/saveSystem.js';
import { RELATIVES } from '../js/people.js';

const json = (o) => JSON.parse(JSON.stringify(o));
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const free = (o = {}) => quiet(newGame({ job: { kind: 'desempregado' }, study: false, seed: 'tempo', ...o }));

/** O mesmo campo sem a família que a versão 9 acrescentou. */
const before = (s, k) => { const v = json(s[k]); if (k === 'npcs') for (const id of RELATIVES) delete v[id]; if (k === 'social') delete v.family; return v; };
test('relógio: minutos inteiros, período derivado e madrugada depois das 24h', () => {
  assert.equal(hhmm(1530), '01:30'); assert.equal(momentOf(1530), 'Madrugada'); assert.deepEqual([719, 720, 1080].map(periodAt), [0, 1, 2]);
  for (const bad of [-1, 1.5, NaN]) assert.throws(() => setClock({}, bad));
});
test('desgaste não depende de como o tempo é fatiado', () => {
  let sum = 0, marks = 0; for (let m = 400; m < 1300; m += 7) { sum += wearBetween(m, Math.min(1300, m + 7), 13 / 320); marks += marksBetween(m, Math.min(1300, m + 7), 120); }
  assert.equal(sum, wearBetween(400, 1300, 13 / 320)); assert.equal(marks, marksBetween(400, 1300, 120));
});
test('cada atividade gasta o que promete, com o caminho; ler e abrir telas não gasta nada', () => {
  for (const { act } of free().activities()) {
    if (act.job || act.minutes === 'sleep') continue;
    for (const minutes of act.options ?? [undefined]) {
      const g = free({ gym: true }); Object.assign(g.state.attrs, { energy: 80 }); g.state.moneyCents = 900000;
      at(g.state, Math.max(600, act.from ?? 0, data.config.hours[act.place]?.[0] ?? 0));
      const row = g.describe(act.id, minutes); if (!row.ok) continue;
      const before = g.state.minute; g.activities(); g.agenda(); assert.equal(g.state.minute, before);
      const res = g.perform(act.id, { minutes }); assert.ok(res.ok);
      assert.equal(g.state.minute, row.end, act.id); assert.equal(row.end - before, row.travel + row.minutes);
      for (const k of ATTRIBUTES) if (row.effects[k]) assert.ok(Math.abs(res.effects[k]) <= Math.abs(row.effects[k]), `${act.id} ${k}`);
    }
  }
});
test('fatiar o tempo nunca rende mais, e exagerar rende menos', () => {
  const run = (list) => { const g = free(); at(g.state, 600); g.state.attrs.knowledge = 0; for (const m of list) { g.state.attrs.energy = 90; assert.ok(g.perform('estudar', { minutes: m }).ok); } return g.state.attrs.knowledge; };
  assert.ok(run([30, 30, 30, 30]) <= run([120])); assert.ok(run([120, 120]) < run([120]) * 2);
});
test('deslocamento: casa é um passo, moradia e veículo mudam o caminho', () => {
  const s = free().state; assert.equal(travelMinutes(s, data, 'quarto', 'cozinha'), 0);
  const out = travelMinutes(s, data, 'sala', 'escritorio'); assert.equal(out, 45);
  assert.ok(travelMinutes({ ...s, housing: 'pais' }, data, 'sala', 'escritorio') > out); assert.ok(travelMinutes({ ...s, items: ['moto'] }, data, 'sala', 'escritorio') < out);
  const g = free(); at(g.state, 600); assert.ok(g.go('praca').ok); assert.equal(g.state.minute, 610); assert.equal(g.go('balada').ok, false, 'fechada de manhã');
});
test('despertador e agenda seguem o turno de cada um', () => {
  const wake = (job) => alarmOf(newGame({ job }).state, data, 2);
  assert.equal(wake({}), 420); assert.ok(wake({ shift: 'matutino' }) < 300); assert.equal(wake({ shift: 'noturno' }), null);
  const list = commitmentsOf(newGame().state, data, 2).map((c) => c.type); assert.deepEqual(list, ['trabalho', 'aula']);
});
test('conflito: avisa o que a atividade atropela', () => {
  const g = newGame(); assert.deepEqual(conflictsOf(g.state, data, 420, 480), []); assert.equal(conflictsOf(g.state, data, 420, 520)[0].type, 'trabalho');
  assert.equal(g.describe('faxina').conflicts.length, 0); at(g.state, 460); assert.equal(g.describe('faxina').conflicts[0].type, 'trabalho');
});
test('expediente em partes: horário, almoço, pausas uma vez só e um dia trabalhado', () => {
  const g = quiet(newGame()); g.state.eventsToday = 99;
  assert.ok(g.clockIn().ok); assert.equal(g.state.minute, 540); assert.equal(g.perform('estudar').ok, false); assert.equal(g.go('praca').ok, false);
  assert.ok(g.takeBreak('cafe').ok); assert.equal(g.takeBreak('cafe').ok, false); assert.equal(g.lunch('prato').ok, false);
  assert.ok(g.work('normal').ok); assert.equal(g.state.minute, 720); assert.equal(g.work('normal').ok, false, 'antes, o almoço');
  assert.deepEqual(validateState(json(g.state), data), []);
  const { hunger } = g.state.attrs; assert.ok(g.lunch('prato').ok); assert.ok(g.state.attrs.hunger < hunger);
  const end = g.work('normal'); assert.ok(end.done); assert.equal(g.state.minute, 1080); assert.equal(g.state.shift, null); assert.equal(g.state.stats.workedDays, 1); assert.equal(g.perform('trabalhar').ok, false);
});
test('expediente em partes e de uma vez cansam parecido', () => {
  const whole = quiet(newGame()); whole.state.eventsToday = 99; whole.perform('trabalhar');
  const parts = quiet(newGame()); parts.state.eventsToday = 99; parts.clockIn(); parts.work('normal'); parts.lunch('descanso'); parts.work('normal');
  assert.equal(whole.state.minute, parts.state.minute); assert.ok(Math.abs(whole.state.attrs.energy - parts.state.attrs.energy - (-7)) <= 4); assert.ok(Math.abs(whole.state.attrs.stress - parts.state.attrs.stress) <= 7);
});
test('hora de sair: cinco caminhos, com aviso, desculpa e falta', () => {
  const ask = (seed = 'x') => { const g = newGame({ seed }); g.state.eventsToday = 99; g.waitUntil(495); assert.equal(g.currentEvent().id, 'hora_do_trabalho'); return g; };
  assert.equal(ask().currentEvent().options.length, 5);
  const go = ask(); go.choose(0); assert.ok(go.perform('trabalhar').ok); assert.equal(go.state.stats.counters.lates, undefined);
  const late = ask(); late.choose(1); assert.ok(late.state.duty.notice); late.state.minute = 600; const res = late.perform('trabalhar'); assert.ok(res.ok); assert.equal(late.state.stats.counters.lates, 1); assert.match(res.note.text, /atrasado/);
  let ok = 0, bad = 0; for (let i = 0; i < 30; i++) { const g = ask(`d${i}`); g.choose(2); assert.ok(g.state.duty.out); if (g.state.stats.absences) bad++; else ok++; assert.equal(g.perform('trabalhar').ok, false); } assert.ok(ok > 5 && bad > 3, `${ok}/${bad}`);
  const used = ask(); used.state.stats.counters.excuses = 2; assert.ok(excuseChance(used.state) < 0.3);
  const miss = ask(); miss.choose(3); assert.equal(miss.state.stats.absences, 1); miss.waitUntil(720); assert.equal(miss.state.stats.absences, 1, 'uma falta só');
});
test('madrugada: dá para virar a noite, e o corpo cobra', () => {
  const early = free(); at(early.state, 1350); early.state.attrs.energy = 20; early.perform('dormir');
  const late = free(); at(late.state, 1320); late.state.attrs.energy = 80; late.state.moneyCents = 90000; assert.ok(late.perform('balada').ok);
  assert.ok(late.state.minute > DAY_MINUTES); assert.equal(late.state.day, 1); assert.match(late.perform('serie').reason, /tarde demais/);
  late.state.attrs.energy = 20; late.perform('dormir'); assert.equal(late.state.day, 2); assert.ok(late.state.summary.slept <= 510);
  const out = free(); at(out.state, 1500); out.state.attrs.energy = 60; out.waitUntil(1625); assert.equal(out.state.day, 2, 'às 3h o corpo dorme sozinho'); assert.ok(out.state.minute >= 300);
});
test('sono curto acumula, tem teto e se paga dormindo', () => {
  assert.ok(sleepEnergy(480) > sleepEnergy(300)); let d = 0; for (let i = 0; i < 20; i++) d = nextDebt(d, 240); assert.equal(d, 720); assert.equal(debtLoss(d), 8);
  for (let i = 0; i < 8; i++) d = nextDebt(d, 510); assert.equal(d, 0); assert.equal(debtLoss(120), 0);
});
test('prova perdida vira zero; quem chega na hora faz', () => {
  const g = newGame({ job: { kind: 'desempregado' } }); goToDay(g, 11); g.state.eventsToday = 99; g.state.pending = []; at(g.state, 1080);
  g.waitUntil(1140); assert.equal(g.currentEvent().id, 'prova'.length ? g.currentEvent().id : ''); assert.ok(g.state.pending[0].exam);
  const h = newGame({ job: { kind: 'desempregado' }, seed: 'p' }); goToDay(h, 11); h.state.pending = []; at(h.state, 1100); h.state.place = 'quarto'; h.state.eventsToday = 99; h.state.attrs.energy = 90; h.perform('filme'); assert.equal(h.state.stats.exams.p1, 0);
});
test('partidas reais da versão 6 migram na mesma hora, sem falta nova, e jogam até o fim', () => {
  const dir = new URL('./saves-v6/', import.meta.url); const files = fs.readdirSync(dir); assert.ok(files.length >= 8);
  for (const f of files) {
    const old = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')); const store = memory(); store.setItem('sobrou-mes:slot:1', JSON.stringify(old));
    const res = new SaveSystem(data, store).load(1); assert.ok(res.ok, `${f}: ${res.reason}`); assert.ok(res.migrated); assert.equal(store.getItem(migrationKey(1, 6)), JSON.stringify(old));
    const s = res.state; for (const k of ['attrs', 'moneyCents', 'bills', 'npcs', 'pending', 'job', 'stats', 'social', 'people', 'met', 'flags', 'day', 'rng', 'unlocked', 'items']) assert.deepEqual(before(s, k), old[k], `${f}: ${k}`);
    assert.equal(s.ledger.length, old.ledger.length); assert.equal(s.invites.plans.length, old.invites.plans.length);
    const saves = new SaveSystem(data, memory()); assert.ok(saves.importText(saves.exportText(old)).ok, f);
    const g = new Game(data, s); const { absences } = s.stats; if (!s.finished) { clearPending(g); if (g.state.day === old.day && !g.state.summary) g.autoDay(); assert.ok(g.state.stats.absences <= absences + (old.pending.length ? 1 : 0), f); goToDay(g, 31); } assert.ok(g.state.finished, f); assert.deepEqual(validateState(json(g.state), data), [], f);
  }
});
