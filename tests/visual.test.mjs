import test from 'node:test';
import assert from 'node:assert/strict';
import { data, newGame, at } from './util.mjs';
import { DIRS, FRAME, MOODS, POSES, STRIDE, WALK_FRAMES, dirOf, moodOf, paintPerson } from '../js/person.js';
import { LOOKS, OUTFITS } from '../js/look.js';
import { blocked, drawOrder, findPath } from '../js/paths.js';
import { PLACES, USES, isFree, solidsOf, spawnOf, standPoint, useOf, walkTo } from '../js/scenes.js';

const look = { skin: 2, hair: 5, hairColor: 1, outfit: 0, acc: 0, body: 0 };
/** Caixa do desenho e a linha mais baixa pintada. */
function box(px) { let x0 = 99, x1 = -1, y0 = 99, y1 = -1, n = 0; for (let y = 0; y < FRAME.h; y++) for (let x = 0; x < FRAME.w; x++) if (px[(y * FRAME.w + x) * 4 + 3]) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x0, x1, y0, y1, n }; }
const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const attrs = (o = {}) => ({ health: 90, hunger: 20, energy: 80, stress: 20, happiness: 50, ...o });

test('direções: cada movimento no cômodo olha para o lado certo da tela', () => {
  const at = (x, y) => DIRS[dirOf(x, y)];
  assert.deepEqual([at(1, 1), at(1, 0), at(1, -1), at(0, -1), at(-1, -1), at(-1, 0), at(-1, 1), at(0, 1)], DIRS);
  assert.equal(dirOf(0, 0, 5), 5);
});

test('caminhada: oito quadros diferentes, pés no chão e braços alternados nas oito direções', () => {
  assert.ok(WALK_FRAMES >= 6 && WALK_FRAMES <= 8);
  for (let dir = 0; dir < 8; dir++) {
    const frames = Array.from({ length: WALK_FRAMES }, (_, frame) => paintPerson(look, { dir, pose: 'andar', frame }));
    for (let i = 0; i < frames.length; i++) for (let j = 0; j < i; j++) assert.ok(!same(frames[i], frames[j]), `${DIRS[dir]} ${i}=${j}`);
    for (const f of frames) { const b = box(f); assert.ok(b.y1 >= FRAME.y - 4 && b.y1 <= FRAME.y + 11, `${DIRS[dir]} pé em ${b.y1}`); }
  }
  assert.ok(STRIDE > 1);
});

test('todo visual, pose e expressão cabem no quadro e são determinísticos', () => {
  const inside = (o, l = look) => { const px = paintPerson(l, o); const b = box(px); assert.ok(b.n > 250 && b.x0 > 0 && b.y0 > 0 && b.x1 < FRAME.w - 1 && b.y1 < FRAME.h - 1, JSON.stringify([o, l, b])); return px; };
  for (const pose of Object.keys(POSES)) for (let dir = 0; dir < 8; dir++) for (let frame = 0; frame < POSES[pose].frames; frame++) inside({ pose, dir, frame });
  for (const [key, list] of Object.entries(LOOKS)) list.forEach((_, v) => { for (let dir = 0; dir < 8; dir++) inside({ dir }, { ...look, hair: 0, [key]: v }); });
  assert.equal(OUTFITS.length, LOOKS.outfit.length);
  const seen = MOODS.map((mood) => inside({ mood }));
  seen.forEach((a, i) => seen.slice(0, i).forEach((b, j) => assert.ok(!same(a, b), `${MOODS[i]} igual a ${MOODS[j]}`)));
  assert.ok(same(inside({ pose: 'dancar', frame: 3 }), inside({ pose: 'dancar', frame: 3 })));
  // Partidas antigas não têm tipo de corpo
  const { body, ...old } = look;
  assert.ok(same(paintPerson(old), paintPerson({ ...old, body: 0 })));
});

test('personagens do jogo têm silhuetas diferentes', () => {
  const cast = data.npcs.filter((n) => !n.meet);
  const shapes = cast.map((n) => { const px = paintPerson(n.look); return Array.from({ length: FRAME.w * FRAME.h }, (_, i) => (px[i * 4 + 3] ? 1 : 0)).join(''); });
  assert.equal(new Set(shapes).size, cast.length);
});

test('expressão segue a prioridade definida', () => {
  assert.equal(moodOf(attrs({ health: 10, hunger: 99, energy: 0, stress: 99 })), 'doente');
  assert.equal(moodOf(attrs({ hunger: 80, energy: 0, stress: 99 })), 'fome');
  assert.equal(moodOf(attrs({ energy: 5, stress: 99 })), 'sono');
  assert.equal(moodOf(attrs({ energy: 20, stress: 80, happiness: 0 })), 'estressado');
  assert.equal(moodOf(attrs({ energy: 20, happiness: 0 })), 'cansado');
  assert.equal(moodOf(attrs({ happiness: 10 })), 'triste');
  assert.equal(moodOf(attrs({ happiness: 90 })), 'feliz');
  assert.equal(moodOf(attrs()), 'normal');
});

/** Variações que mudam o que há nos cômodos: moradia, horário, emprego e compras. */
const worlds = [];
for (const housing of Object.keys(data.config.housing)) for (const kind of ['clt', 'desempregado']) for (const period of [0, 2]) for (const items of [[], data.items.map((i) => i.id)]) { const { state } = newGame({ housing, job: { kind } }); Object.assign(state, { period, minute: [600, 0, 1230][period], items }); worlds.push(state); }

test('13 cômodos: ponto de entrada livre e caminho sem atravessar móvel até todo objeto e atividade', () => {
  assert.equal(Object.keys(PLACES).length, 13);
  for (const s of worlds) for (const id of Object.keys(PLACES)) {
    const start = spawnOf(s, id, data), solids = solidsOf(s, id, data);
    assert.ok(isFree(s, id, ...start, data), `${id}: entrada`);
    const targets = [...PLACES[id].objects.filter((o) => o.acts.length || o.more.length).map((o) => [o.name, standPoint(o).stand]), ...data.activities.filter((a) => a.place === id).map((a) => [a.id, useOf({ ...s, place: id }, a.id)?.stand])];
    for (const [name, to] of targets) {
      assert.ok(to, `${id}: ${name} sem animação`);
      const path = walkTo(s, id, start, to, data);
      assert.ok(path.length, `${id}: ${name} inalcançável`);
      const end = path.at(-1);
      assert.ok(Math.hypot(end[0] - to[0], end[1] - to[1]) < 1.3, `${id}: ${name} para longe, em ${end}`);
      let [x, y] = start;
      for (const [a, b] of path) { for (let k = 0; k <= 20; k++) assert.ok(!blocked(solids, x + ((a - x) * k) / 20, y + ((b - y) * k) / 20, 0.1), `${id}: ${name} atravessa algo`); [x, y] = [a, b]; }
    }
  }
});

test('toda atividade tem pose existente, e a esteira só vale na esteira', () => {
  for (const u of Object.values(USES)) assert.ok(POSES[u.pose] && u.dir >= 0 && u.dir < 8 && u.stand.length === 2);
  for (const a of data.activities) for (const place of a.job ? ['escritorio', 'quarto'] : [a.place]) assert.ok(useOf({ place }, a.id), a.id);
  assert.equal(useOf({ place: 'academia' }, 'cardio').pose, 'esteira');
  assert.equal(useOf({ place: 'academia' }, 'treinar', 'Halteres').pose, 'pesos');
});

test('desvio: contorna a parede e avisa quando não há passagem', () => {
  const wall = [{ x: 4, y: 0, w: 1, d: 8 }];
  const path = findPath(wall, [2, 2], [7, 2]);
  assert.ok(path.length >= 2 && path.some(([, y]) => y > 8));
  assert.deepEqual(findPath([{ x: 4, y: 0, w: 1, d: 10 }], [2, 2], [7, 2]), []);
});

test('ordem de desenho: quem está atrás vem antes; sentado aparece entre assento e encosto', () => {
  const order = (...items) => drawOrder(items).map((i) => i.id).join(' ');
  const table = { id: 'mesa', x: 3, y: 3, w: 2, d: 2 };
  assert.equal(order({ id: 'gente', x: 4, y: 2.5 }, table), 'gente mesa');
  assert.equal(order(table, { id: 'gente', x: 4, y: 5.4 }), 'mesa gente');
  assert.equal(order(table, { id: 'gente', x: 5.5, y: 3.2 }), 'mesa gente');
  assert.equal(order({ id: 'encosto', x: 5, y: 5.8, w: 1, d: 0.2 }, { id: 'gente', x: 5.5, y: 5.5 }, { id: 'assento', x: 5, y: 5, w: 1, d: 0.8 }), 'assento gente encosto');
  // Banco da praça com duas pessoas e a fonte por perto: caso que já deu ciclo
  assert.equal(order({ id: 'a', x: 7.5, y: 2.65 }, { id: 'banco', x: 6.8, y: 2.2, w: 2.4, d: 0.9 }, { id: 'fonte', x: 4, y: 4, w: 2.2, d: 2.2 }, { id: 'b', x: 8.6, y: 2.65 }).replace('fonte ', '').replace(' fonte', ''), 'banco a b');
});
