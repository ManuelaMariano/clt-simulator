/** Família, contexto das pessoas, aparência nova e migração da versão 8 para a 9. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { clearPending, data, goToDay, newGame } from './util.mjs';
import { LOOKS, LOOK_KEYS, NEW_KEYS, fitLook, optionsFor, outfitOf, randomLook } from '../js/look.js';
import { RELATIVES, START_FAMILY, canDate, contactsOf, isFamily, isKnown, personOf } from '../js/people.js';
import { paintPerson } from '../js/person.js';
import { SAVE_VERSION } from '../js/gameState.js';
import { SaveSystem, migrationKey, validateState } from '../js/saveSystem.js';
import { GROUPS, groupOf, peopleIn } from '../js/who.js';

const json = (x) => JSON.parse(JSON.stringify(x));
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i], get length() { return m.size; } }; };

test('aparência: toda opção existe, desenha algo diferente e cabe no save', () => {
  const base = Object.fromEntries(LOOK_KEYS.map((k) => [k, 0])); const draw = (look) => Buffer.from(paintPerson(look)).toString('base64');
  for (const key of LOOK_KEYS) {
    const start = { ...base, hair: key === 'hairColor' ? 1 : 0 }, seen = new Set(LOOKS[key].map((_, i) => draw({ ...start, [key]: i })));
    assert.ok(seen.size >= LOOKS[key].length - 1, `${key}: ${seen.size} desenhos para ${LOOKS[key].length} opções`);
    for (const gender of ['mulher', 'homem', 'nb', 'nd']) for (const i of optionsFor(gender, key)) assert.ok(LOOKS[key][i] !== undefined, `${gender} ${key} ${i}`);
  }
  const g = newGame({ look: Object.fromEntries(LOOK_KEYS.map((k) => [k, LOOKS[k].length - 1])) }); assert.deepEqual(validateState(json(g.state), data), []);
  for (const gender of ['mulher', 'homem', 'nb', 'nd']) for (let n = 0; n < 40; n++) { let i = n; const look = randomLook(gender, (m) => (i = (i * 31 + 7) % 997) % m); assert.deepEqual(fitLook(look, gender), look); assert.ok(outfitOf(look)); }
});
test('aparência: quem você já conhecia continua com a mesma cara', () => {
  const list = [];
  for (let i = 0; i < 8; i++) { const { state } = newGame({ seed: `cidade${i}` }); for (const n of data.npcs.filter((x) => x.meet)) { const p = personOf(state, data, n.id); list.push([n.id, p.name, p.gender, ['skin', 'hair', 'hairColor', 'outfit', 'acc'].map((k) => p.look[k])].join()); } }
  assert.equal(crypto.createHash('sha1').update(list.join(';')).digest('hex').slice(0, 12), 'a56b7039586a');
});
test('família: você escolhe quem existe, muda durante a partida e ninguém de fora aparece', () => {
  const g = newGame(); assert.deepEqual(g.state.social.family, START_FAMILY);
  for (const id of RELATIVES) { assert.ok(isFamily(id)); assert.equal(canDate(id), false); assert.equal(isKnown(g.state, id), START_FAMILY.includes(id)); }
  assert.ok(g.setFamily(['tia', 'irmao']).ok); assert.deepEqual([...g.state.social.family].sort(), ['irmao', 'tia']);
  const ids = contactsOf(g.state, data).map((p) => p.id); assert.ok(ids.includes('mae') && ids.includes('tia') && !ids.includes('pai'));
  assert.deepEqual(validateState(json(g.state), data), []);
  g.state.npcs.tia.affinity = 91; g.setFamily([]); g.setFamily(['tia']); assert.equal(g.state.npcs.tia.affinity, 91, 'tirar e pôr de volta não apaga a história');
});
test('família: o mês inteiro roda com ninguém e com todo mundo, sem citar quem não existe', () => {
  for (const family of [[], RELATIVES]) for (const housing of ['pais', 'dividir']) {
    const g = newGame({ plot: true, housing, seed: `fam${family.length}` }); g.setFamily(family);
    for (let i = 0; i < 400 && !g.state.finished; i++) {
      const ev = g.currentEvent();
      if (ev) { const raw = data.events.find((e) => e.id === g.state.pending[0]?.id); if (raw) for (const id of RELATIVES) if (!family.includes(id)) assert.ok(!`${raw.title} ${raw.description}`.includes(`{${id}`), `${raw.id} cita ${id}`); for (const p of ev.people ?? []) assert.ok(isKnown(g.state, p.id), p.id); clearPending(g); } else if (g.state.summary) g.clearSummary(); else g.autoDay();
    }
    assert.ok(g.state.finished); assert.deepEqual(validateState(json(g.state), data), []);
  }
});
test('contexto: todo mundo tem relação, idade, grupo e de onde vocês se conhecem, sem marcador sobrando', () => {
  const g = newGame({ social: { love: 'namorando' } }); g.setFamily(RELATIVES); for (const n of data.npcs.filter((x) => x.meet)) g.state.met[n.id] = 1;
  const groups = GROUPS.map(([id]) => id);
  for (const p of contactsOf(g.state, data)) {
    const c = g.about(p.id); assert.ok(c.relation, p.id); assert.ok(c.age >= 5 && c.age < 100, `${p.id} ${c.age}`); assert.ok(groups.includes(groupOf(g.state, p)));
    assert.ok(c.lines.some((l) => l.title === 'Faz da vida') && c.lines.some((l) => l.title === 'De onde vocês se conhecem'), p.id);
    assert.doesNotMatch(JSON.stringify(c), /[{]\w+[:}]|undefined|NaN|null,/, p.id);
  }
  assert.deepEqual(peopleIn(g.state, { title: 'x', description: '{pai:O} e {irma}' }), ['pai', 'irma']);
});
test('partidas reais da versão 8 migram sem perder nada, e só a rotina fica na agenda', () => {
  const dir = new URL('./saves-v8/', import.meta.url);
  for (const f of fs.readdirSync(dir)) {
    const raw = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')), old = raw.state ?? raw, store = memory(); store.setItem('sobrou-mes:slot:1', JSON.stringify(old));
    const res = new SaveSystem(data, store).load(1); assert.ok(res.ok, `${f}: ${res.reason}`); const s = res.state; assert.equal(s.version, SAVE_VERSION);
    assert.equal(store.getItem(migrationKey(1, 8)), JSON.stringify(old), 'a cópia do original fica guardada');
    for (const k of ['attrs', 'moneyCents', 'bills', 'pending', 'job', 'stats', 'people', 'met', 'flags', 'day', 'month', 'rng', 'items', 'look']) assert.deepEqual(s[k], json(old)[k], `${f}: ${k}`);
    for (const id of Object.keys(old.npcs)) assert.deepEqual(s.npcs[id], old.npcs[id]);
    assert.deepEqual(s.social.family, START_FAMILY); assert.ok(s.missions.items.every((m) => m.kind === 'obrigacao')); assert.deepEqual(validateState(json(s), data), []);
  }
});
