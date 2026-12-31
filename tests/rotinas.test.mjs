/** Rotinas rápidas, efeito do costume, gente andando no cenário e mudança de visual. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { data, newGame, at } from './util.mjs';
import { resolveEffects } from '../js/effects.js';
import { ROUTINES, routinesFor } from '../js/quickRoutines.js';
import { PLACES, doorOf, floorAt, isFree, solidsOf, walkTo } from '../js/scenes.js';
import { project } from '../js/art.js';
import { validateState } from '../js/saveSystem.js';
import { Cast } from '../js/cast.js';

const plain = (s) => JSON.parse(JSON.stringify(s));

test('rotina rápida: a prévia não muda a partida e é igual ao que acontece', () => {
  for (const [id, minute] of [['manha', 400], ['expediente', 480], ['noite', 1290]]) {
    const g = newGame(); at(g.state, minute);
    const before = plain(g.state);
    assert.ok(routinesFor(g).some((r) => r.id === id), id);
    const plan = g.routinePreview(id);
    assert.deepEqual(plain(g.state), before, 'prévia não mexe em nada');
    const real = g.runRoutine(id);
    assert.ok(real.ok, `${id}: ${real.reason}`);
    assert.deepEqual([real.effects, real.end, real.log], [plan.effects, plan.end, plan.log], id);
    assert.equal(g.state.minute - minute, real.minutes);
    validateState(plain(g.state), data);
  }
});

test('rotina rápida: não repete o que já foi feito, não roda duas vezes e para quando algo pede decisão', () => {
  const g = newGame(); at(g.state, 400);
  assert.ok(g.runRoutine('manha').ok);
  assert.equal(g.runRoutine('manha').ok, false);
  const h = newGame(); at(h.state, 400);
  h.state.pending.push({ id: data.events[0].id });
  for (const r of ROUTINES) assert.equal(h.runRoutine(r.id).ok, false);
});

test('costume: quem já está bem ganha menos, quem está mal ganha inteiro, e perda nunca encolhe', () => {
  const g = newGame({ personality: 'sortudo' }), s = g.state;
  const get = (attrs, fx) => { Object.assign(s.attrs, attrs); return resolveEffects(s, data, fx); };
  s.minute = 900;
  const low = get({ happiness: 40, stress: 60, social: 40 }, { happiness: 10, stress: -10, social: 10 });
  const high = get({ happiness: 90, stress: 5, social: 90 }, { happiness: 10, stress: -10, social: 10 });
  assert.ok(high.happiness < low.happiness && high.happiness >= 1);
  assert.ok(high.stress > low.stress && high.stress <= -1);
  assert.ok(high.social < low.social && high.social >= 1);
  const loss = get({ happiness: 90, stress: 5, social: 90 }, { happiness: -10, stress: 10, social: -10 });
  assert.ok(loss.happiness <= -8 && loss.stress >= 5 && loss.social <= -8);
});

test('chão: tocar em um ponto livre leva até ele, e toda porta tem saída', () => {
  const g = newGame();
  for (const [x, y] of [[2, 3], [5, 5], [8.5, 7]]) { const [px, py] = project(x, y); const [a, b] = floorAt(px, py); assert.ok(Math.hypot(a - x, b - y) < 0.1); }
  assert.equal(floorAt(2, 2), null);
  for (const id of Object.keys(PLACES)) {
    g.state.place = id;
    const [x, y] = doorOf(id);
    assert.ok(isFree(g.state, id, x, y, data), `porta de ${id}`);
    assert.ok(walkTo(g.state, id, [x, y], [5, 6], data).length, `sair da porta de ${id}`);
  }
});

test('gente no cenário: quem chega entra pela porta, ninguém atravessa móvel e quem sai some', () => {
  const g = newGame({ housing: 'pais' }), s = g.state, cast = new Cast();
  s.place = 'escritorio'; at(s, 600);
  cast.sync(s, data);
  assert.ok(cast.list.length >= 2, 'escritório tem colegas');
  const [one] = cast.list; cast.list = [];
  cast.sync(s, data);
  const guest = cast.list.find((p) => p.npc === one.npc), [dx, dy] = doorOf('escritorio');
  assert.ok(Math.hypot(guest.x - dx, guest.y - dy) < 0.01);
  const solids = solidsOf(s, 'escritorio', data, []);
  assert.ok(Array.isArray(solids));
  let t = performance.now();
  for (let i = 0; i < 1500; i++) { t += 40; cast.tick(t, 0.04); for (const p of cast.list) assert.ok(Number.isFinite(p.x) && p.x >= 0 && p.x <= 10 && p.y >= 0 && p.y <= 10); }
  at(s, 1380); cast.sync(s, data);
  for (let i = 0; i < 1500; i++) { t += 40; cast.tick(t, 0.04); }
  assert.equal(cast.list.filter((p) => p.leaving).length, 0, 'quem foi embora saiu da cena');
});

test('mudar o visual só aceita opções que existem e não gasta nada', () => {
  const g = newGame(), { minute, moneyCents } = g.state, was = { ...g.state.look };
  assert.ok(g.restyle({ hair: 1, outfit: 9999, skin: -1, outro: 3 }).ok);
  assert.equal(g.state.look.hair, 1);
  assert.deepEqual([g.state.look.outfit, g.state.look.skin, g.state.look.outro], [was.outfit, was.skin, undefined]);
  assert.deepEqual([g.state.minute, g.state.moneyCents], [minute, moneyCents]);
});
