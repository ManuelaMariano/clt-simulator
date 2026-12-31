/** Histórias, memória, missões do dia, sugestões e fases do mês. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { at, clearPending, data, goToDay, newGame, quiet } from './util.mjs';
import { chaptersLeft, planStories, storyEvent } from '../js/stories.js';
import { coldUntil, recall, remember } from '../js/memory.js';
import { missionsOf } from '../js/missions.js';
import { phaseOf } from '../js/progress.js';
import { importProblem } from '../js/saveShape.js';
import { validateState } from '../js/saveSystem.js';

const json = (o) => JSON.parse(JSON.stringify(o));
const full = (o = {}) => newGame({ plot: true, ...o });
const KINDS = [{}, { job: { kind: 'desempregado' } }, { job: { kind: 'freelancer' } }, { study: false, social: { love: 'namorando' } }];
/** Joga o mês com um jeito de escolher. */
function month(o, pick) {
  const g = full(o);
  for (let i = 0; i < 900 && !g.state.finished; i++) {
    if (g.state.pending.length) { const list = g.currentEvent().options.map((x, k) => (x.ok ? k : -1)).filter((k) => k >= 0); const r = g.choose(list[pick(list.length, i) % list.length]); assert.ok(r.ok, r.reason); continue; }
    if (g.state.summary) g.clearSummary();
    if (!g.state.finished) g.autoDay();
  }
  assert.ok(g.state.finished);
  return g;
}

test('histórias: pelo menos 12, cada uma com 3 capítulos e 2 finais alcançáveis, e nenhum beco sem saída', () => {
  assert.ok(data.stories.length >= 12);
  for (const s of data.stories) {
    assert.ok(chaptersLeft(s, 'inicio') >= 3, s.id); assert.ok(Object.keys(s.endings).length >= 2);
    const reach = new Set(), ends = new Set();
    const walk = (id) => { if (reach.has(id)) return; reach.add(id); const st = s.stages[id]; assert.ok(st, `${s.id}:${id}`); for (const r of st.route ?? []) walk(r.to); if (st.route) assert.equal(st.route.at(-1).min, undefined); else assert.ok(st.choices.some((c) => !c.if), 'sempre há saída'); for (const c of st.choices) { if (c.go) { walk(c.go); assert.ok(c.after[0] >= 1); } else { assert.ok(s.endings[c.end], `${s.id}:${c.end}`); ends.add(c.end); } } };
    walk('inicio'); assert.deepEqual([...reach].sort(), Object.keys(s.stages).sort(), s.id); assert.deepEqual([...ends].sort(), Object.keys(s.endings).sort(), s.id);
    // Toda escolha tem uma saída sem dinheiro e nenhuma repete o resultado da outra
    for (const st of Object.values(s.stages)) if (st.choices.length) { assert.ok(st.choices.some((c) => !c.if && !(c.effects.moneyCents < 0)), `${s.id}: ${st.title}`); assert.equal(new Set(st.choices.map((c) => c.result)).size, st.choices.length); }
    for (const t of JSON.stringify(s).matchAll(/\{([a-z]+)[:}]/g)) assert.ok(['novo', 'par', ...data.npcs.map((n) => n.id)].includes(t[1]), t[0]);
  }
});
test('pontos: todo caminho condicional pode ser alcançado e pode ser perdido', () => {
  for (const s of data.stories) {
    const seen = {};
    const walk = (id, p) => { const st = s.stages[id]; if (st.route) { const r = st.route.find((x) => x.min === undefined || p >= x.min); (seen[id] ??= new Set()).add(r.to); walk(r.to, p); return; } for (const c of st.choices) { if (c.if) (seen[`${id}:${c.text}`] ??= new Set()).add(p >= c.if.points); if (c.go) walk(c.go, p + (c.points ?? 0)); } };
    walk('inicio', 0);
    for (const [k, set] of Object.entries(seen)) assert.ok(set.size >= (s.stages[k]?.route?.length ?? 2), `${s.id} ${k}: ${[...set]}`);
  }
});
test('cada partida recebe de 3 a 5 histórias que combinam com ela, em dias diferentes', () => {
  const sets = new Set();
  for (const o of KINDS) for (let i = 0; i < 12; i++) {
    const { plan } = full({ ...o, seed: `h${i}` }).state.stories; assert.ok(plan.length >= 3 && plan.length <= 5, `${plan.length}`);
    assert.ok(new Set(plan.map((p) => p.on)).size > 1); sets.add(plan.map((p) => p.id).sort().join());
  }
  assert.ok(sets.size > 25, `${sets.size}`);
  const a = full({ seed: 'igual' }).state, b = full({ seed: 'igual' }).state; assert.deepEqual(a.stories, b.stories); assert.deepEqual(a.missions, b.missions);
});
test('mês inteiro: as histórias terminam, os saves são válidos em todo passo e escolhas diferentes dão finais diferentes', () => {
  let ended = 0; const ends = {};
  for (const [k, o] of KINDS.entries()) for (const [j, pick] of [() => 0, () => 1, (n) => n - 1].entries()) {
    const g = month({ ...o, seed: `mes${k}` }, pick);
    assert.deepEqual(validateState(json(g.state), data), []); assert.equal(importProblem(json(g.state), data), '');
    assert.equal(g.state.stories.active.length, 0); const { done } = g.stories(); ended += done.length; assert.ok(done.length >= 2, `${k}/${j}: ${done.length}`);
    for (const d of done) assert.doesNotMatch(`${d.title}${d.hook}${d.ending.title}${d.ending.text}`, /[{}]|undefined/);
    (ends[k] ??= new Set()).add(done.map((d) => d.ending.title).join('|'));
    assert.ok(g.state.missions.done > 25, `${g.state.missions.done}`);
  }
  assert.ok(ended >= 36, `${ended}`); for (const s of Object.values(ends)) assert.equal(s.size, 3);
});
test('todo capítulo de toda história abre, mostra o porquê e aceita todas as escolhas', () => {
  for (const s of data.stories) for (const stage of Object.keys(s.stages)) for (const points of [0, 3, 9]) {
    const st = s.stages[stage]; const n = 4;
    for (let i = 0; i < n; i++) {
      const g = full({ social: { love: s.conditions.par ? 'namorando' : 'solteiro' }, job: s.conditions.unemployed ? { kind: 'desempregado' } : s.conditions.self ? { kind: 'freelancer' } : {} });
      g.state.moneyCents = 900000; g.state.duty.ask = null; g.state.duty.out = true; g.state.limits.day.trabalhar = 1; const who = s.novo ? 'xadrez' : null;
      g.state.stories = { plan: [], active: [{ id: s.id, stage, on: 1, points, who }], done: [], last: 0 }; g.state.pending = [{ story: s.id }];
      const ev = g.currentEvent(); if (i >= ev.options.length) continue;
      assert.doesNotMatch(`${ev.title}${ev.description}${ev.why}${ev.options.map((o) => o.text)}`, /[{}]/); if (stage !== 'inicio' && s.stages[stage].why) assert.ok(ev.why);
      const o = ev.options[i], before = g.state.moneyCents, r = g.choose(i); assert.equal(r.ok, o.ok, `${s.id}:${stage}:${i} ${r.reason}`);
      if (!r.ok) { assert.ok(o.reason); continue; }
      assert.doesNotMatch(r.result, /[{}]/); assert.equal(g.state.moneyCents - before, o.preview.moneyCents ?? 0, 'a prévia é o que acontece'); assert.deepEqual(validateState(json(g.state), data), [], `${s.id}:${stage}:${i}`);
      const again = g.choose(i); if (!g.state.pending.length) assert.equal(again.ok, false);
    }
  }
});
test('interesse romântico: o par é quem a história apresentou, e perder o emprego interrompe a história do trabalho', () => {
  const g = full({ social: { love: 'solteiro' } }); g.state.met.xadrez = 1; g.state.stories = { plan: [], active: [{ id: 'coracao', stage: 'conversa', on: 1, points: 5, who: 'xadrez' }], done: [], last: 0 }; g.state.pending = [{ story: 'coracao' }];
  assert.ok(g.choose(0).ok); assert.equal(g.state.social.with, 'xadrez'); assert.equal(g.state.social.love, 'ficando'); assert.ok(recall(g.state, { key: 'juntos', who: 'par' }));
  const h = quiet(full()); h.state.stories = { plan: [], active: [{ id: 'promocao', stage: 'rival', on: 20, points: 0, who: null }], done: [], last: 0 }; h.resign(); goToDay(h, 2); assert.equal(h.state.stories.done[0].outcome, 'interrompida'); assert.ok(h.stories().done[0].ending.text);
});
test('memória: quem leva dois furos para de chamar por uma semana, e lembranças têm prazo', () => {
  const g = full(); const s = g.state; s.day = 5;
  remember(s, { key: 'furou', who: 'bia', text: 'a' }); assert.equal(coldUntil(s, 'bia'), 0); remember(s, { key: 'furou', who: 'bia', text: 'b' }); assert.equal(coldUntil(s, 'bia'), 12); assert.equal(coldUntil(s, 'rafa'), 0);
  s.day = 12; assert.equal(coldUntil(s, 'bia'), 0); assert.ok(recall(s, { key: 'furou', ago: [5, 8] })); assert.equal(recall(s, { key: 'furou', ago: [0, 3] }), null);
});
test('missões: no máximo quatro obrigações e três opcionais, todas possíveis e com destino que existe', () => {
  const places = new Set(data.activities.map((a) => [a.place].flat()[0]));
  for (const d of data.missions) { for (const id of [...(d.goal.act ?? []), ...(d.goal.all ?? []), d.go.act].filter(Boolean)) assert.ok(data.activities.some((a) => a.id === id), `${d.id}: ${id}`); if (d.go.place) assert.ok(places.has(d.go.place)); assert.ok(d.text && d.how && d.title.length <= 42, d.id); }
  for (const o of KINDS) { const g = full({ ...o, seed: 'miss' }); for (let day = 1; day < 12; day++) { goToDay(g, day); const list = g.missions(); const n = (k) => list.filter((m) => m.kind === k).length; assert.ok(n('obrigacao') <= 4 && n('opcional') <= 3 && n('opcional') >= 1 && n('especial') <= 1, `${day}: ${list.map((m) => m.id)}`); if (o.job) assert.ok(!list.some((m) => m.id.startsWith('trabalho'))); } }
});
test('missões: completar paga uma vez, perder não cobra duas, e a prévia é o prêmio', () => {
  const g = quiet(full({ job: { kind: 'desempregado' }, study: false })); const base = { ...full().state.missions.items[0].base, applied: 0, loose: 0, reserve: 0 };
  g.state.missions.items = [{ id: 'cozinhar', type: 'modelo', ref: 'cozinhar', at: null, kind: 'opcional', state: 'aberta', base }];
  g.state.attrs.happiness = 50; const row = g.describe('cozinhar'), [m] = missionsOf(g.state, data);
  const r = g.perform('cozinhar'); assert.equal(r.missions.length, 1); assert.equal(g.state.attrs.happiness, 50 + (row.effects.happiness ?? 0) + m.reward.happiness);
  const { happiness } = g.state.attrs; at(g.state, 1100); const again = g.perform('cozinhar'); assert.deepEqual(again.missions, []); assert.equal(g.state.missions.done, 1); assert.equal(g.state.attrs.happiness, happiness + again.effects.happiness);
});
test('missões: conta, trabalho e falta seguem a partida', () => {
  const g = quiet(full()); assert.equal(g.missions().find((m) => m.type === 'trabalho').state, 'aberta'); g.perform('trabalhar'); assert.equal(g.missions().find((m) => m.type === 'trabalho').state, 'feita');
  const h = quiet(full()); h.waitUntil(495 + 0); clearPending(h); const k = quiet(full()); at(k.state, 480); k.waitUntil(780); if (k.state.pending[0]?.duty) k.choose(3); assert.equal(k.missions().find((m) => m.type === 'trabalho').state, 'perdida'); assert.equal(k.state.stats.absences, 1);
});
test('"o que fazer agora": até três sugestões, sempre possíveis, em qualquer hora de qualquer vida', () => {
  let n = 0;
  for (const o of KINDS) { const g = full({ ...o, seed: 'conselho' }); for (let i = 0; i < 160 && !g.state.finished; i++) {
    const tips = g.advice(); assert.ok(tips.length >= 1 && tips.length <= 3, `dia ${g.state.day} ${g.state.minute}`); for (const t of tips) { assert.ok(t.title && t.why && t.go); assert.doesNotMatch(t.title + t.why, /[{}]|undefined|NaN/); if (t.go.act) assert.ok(g.describe(t.go.act).ok, t.id); n++; }
    if (g.state.pending.length) g.choose(g.currentEvent().options.findIndex((x) => x.ok)); else if (g.state.summary) g.clearSummary(); else if (g.state.shift) { const v = g.shift(); if (v.lunch) g.lunch(v.meals.find((m) => m.ok).id); else g.work('normal'); } else if (tips[0].go.act) g.perform(tips[0].go.act); else if (!g.perform('dormir').ok) g.waitUntil(g.state.minute + 45);
  } assert.ok(g.state.day > 8, `seguir os conselhos anda: ${g.state.day}`); } assert.ok(n > 500);
});
test('fases: cobrem os 30 dias, e o que está trancado diz como abrir', () => {
  assert.deepEqual([1, 7, 8, 14, 15, 21, 22, 30].map((d) => phaseOf(d).id), ['adaptacao', 'adaptacao', 'oportunidades', 'oportunidades', 'consequencias', 'consequencias', 'final', 'final']);
  const locked = data.activities.filter((a) => a.unlock); assert.ok(locked.length >= 5); const g = quiet(full()); for (const a of locked) { const r = g.describe(a.id); if (!r.ok) assert.ok(r.reason.length > 5); }
});
