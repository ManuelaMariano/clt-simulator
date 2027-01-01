import { whereIs } from '../js/presence.js';
import { setClock } from '../js/time.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { data, newGame, goToDay, clearPending, V7_CHANGED, at } from './util.mjs';
import { Game } from '../js/gameEngine.js';
import { SAVE_VERSION } from '../js/gameState.js';
import { SaveSystem, migrationKey, validateState } from '../js/saveSystem.js';
import { LOOKS, LOOK_KEYS, NEW_KEYS, fitLook, optionsFor, randomLook } from '../js/look.js';
import { contactsOf, isKnown, personOf, say } from '../js/people.js';
import { meetEvent, strangersAt } from '../js/meet.js';
import { guestOptions } from '../js/invites.js';
import { setVoice, voice } from '../js/dom.js';
import { PLACES } from '../js/scenes.js';

const STRANGERS = data.npcs.filter((n) => n.meet);
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i], get length() { return m.size; } }; };
const json = (x) => JSON.parse(JSON.stringify(x));
/** Conhece alguém de um jeito determinístico: vai ao lugar e tenta uma vez por dia até engatar. */
/** Vai até a pessoa: lugar e horário em que ela está hoje. */
function seek(g, id) {
  g.state.place = STRANGERS.find((n) => n.id === id).meet.place;
  for (let m = 420; m < 1500; m += 30) if (whereIs(g.state, data, id, m) === g.state.place) { setClock(g.state, m); return true; }
  return false;
}
function befriend(g, id) {
  for (let d = g.state.day; d < 28 && !isKnown(g.state, id); d++) {
    clearPending(g); if (isKnown(g.state, id)) break;
    goToDay(g, d); clearPending(g); seek(g, id); g.state.attrs.energy = 80;
    if (g.meet(id).ok) g.choose(0);
    goToDay(g, d + 1);
  }
  return isKnown(g.state, id);
}

test('gênero: cada opção vira visual correspondente, e quem não define vê tudo', () => {
  for (const key of LOOK_KEYS) {
    const all = LOOKS[key].map((_, i) => i);
    assert.deepEqual([...optionsFor('nd', key)].sort((a, b) => a - b), all, key);
    assert.deepEqual([...optionsFor('nb', key)].sort((a, b) => a - b), all, key);
    const both = new Set([...optionsFor('mulher', key), ...optionsFor('homem', key)]);
    assert.equal(both.size, all.length, `${key}: nenhuma opção some`);
  }
  const names = (g) => optionsFor(g, 'face').map((i) => LOOKS.face[i]);
  assert.ok(names('homem').includes('Barba') && !names('mulher').includes('Barba'));
  assert.ok(names('mulher').includes('Batom') && !names('homem').includes('Batom'));
  for (const g of ['mulher', 'homem']) for (let i = 0; i < 50; i++) {
    const look = randomLook(g, (n) => Math.floor(Math.random() * n));
    for (const key of LOOK_KEYS) assert.ok(optionsFor(g, key).includes(look[key]), `${g} ${key} ${look[key]}`);
    assert.deepEqual(fitLook(look, g), look, 'visual que já combina não muda');
  }
});

test('gênero do personagem entra na partida e valor inválido vira neutro', () => {
  for (const g of ['mulher', 'homem', 'nb', 'nd']) { const s = newGame({ gender: g }).state; assert.equal(s.gender, g); assert.deepEqual(validateState(json(s), data), []); }
  assert.equal(newGame({ gender: '__proto__' }).state.gender, 'nd');
  assert.equal(newGame().state.gender, 'nd');
});

test('o jogo fala no gênero escolhido', () => {
  try {
    setVoice('mulher'); assert.equal(voice('Cansado(a) e trabalhador(a), um(a) herói'), 'Cansada e trabalhadora, uma herói');
    setVoice('homem'); assert.equal(voice('Cansado(a) e trabalhador(a)'), 'Cansado e trabalhador');
    for (const g of ['nb', 'nd']) { setVoice(g); assert.equal(voice('Cansado(a)'), 'Cansado(a)'); }
    // Nenhum texto do jogo sobra com "(a)" para quem definiu o gênero
    const all = JSON.stringify(data);
    for (const g of ['mulher', 'homem']) { setVoice(g); assert.ok(!voice(all).includes('(a)'), g); }
  } finally { setVoice('nd'); }
});

test('pessoas novas: mudam de uma partida para outra e não mudam dentro da mesma', () => {
  const see = (seed) => STRANGERS.map((n) => { const p = personOf(newGame({ seed }).state, data, n.id); return [p.name, p.gender, JSON.stringify(p.look)].join(); });
  assert.deepEqual(see('a'), see('a')); assert.notDeepEqual(see('a'), see('b'));
  const genders = new Set();
  for (let i = 0; i < 40; i++) {
    const { state } = newGame({ seed: `cidade${i}` }); const people = STRANGERS.map((n) => personOf(state, data, n.id));
    const names = people.map((p) => p.name); assert.equal(new Set(names).size, names.length, 'sem nome repetido');
    for (const p of people) {
      genders.add(p.gender); assert.ok(!data.npcs.some((n) => !n.meet && n.name === p.name), p.name);
      for (const key of LOOK_KEYS) assert.ok(NEW_KEYS.includes(key) || optionsFor(p.gender, key).includes(p.look[key]), `${p.name} ${key}`);
    }
  }
  assert.deepEqual([...genders].sort(), ['homem', 'mulher', 'nb']);
});

test('quem você não conhece não aparece em lugar nenhum antes da hora', () => {
  const g = newGame({ seed: 'oculto' });
  assert.ok(contactsOf(g.state, data).every((p) => !p.meet));
  assert.equal(g.interact('biblio', 'talk').ok, false);
  assert.ok(!data.invites.flatMap((i) => guestOptions(g.state, data, i.id) ?? []).some((o) => STRANGERS.some((n) => n.id === o.id)));
  goToDay(g, 25);
  const strange = new Set(STRANGERS.filter((n) => !isKnown(g.state, n.id)).map((n) => n.id));
  assert.ok(!g.state.invites.inbox.some((i) => strange.has(data.invites.find((d) => d.id === i.id).from)));
});

test('puxar papo: precisa estar no lugar, uma vez por dia, e dar certo abre o contato', () => {
  const g = newGame({ seed: 'oi' });
  g.state.place = 'quarto'; assert.match(g.meet('biblio').reason, /não está aqui/);
  while (!seek(g, 'biblio')) goToDay(g, g.state.day + 1);
  g.state.attrs.energy = 2; assert.match(g.meet('biblio').reason, /energia/);
  g.state.attrs.energy = 80; const { minute, moneyCents } = g.state;
  assert.equal(g.meet('biblio').ok, true); assert.deepEqual(validateState(json(g.state), data), [], 'encontro pendente pode ser salvo');
  assert.equal(g.state.minute, minute);
  const ev = g.currentEvent(); assert.equal(ev.options.length, 4); assert.ok(ev.options.every((o) => o.ok));
  assert.equal(g.choose(3).ok, true); assert.equal(isKnown(g.state, 'biblio'), false, 'desistir não custa nada');
  while (whereIs(g.state, data, 'veterano') !== 'faculdade' && g.state.minute < 1500) setClock(g.state, g.state.minute + 10);
  if (whereIs(g.state, data, 'veterano') === 'faculdade') assert.match(g.meet('veterano').reason, /hoje/);
  assert.equal(g.state.moneyCents, moneyCents);
  assert.equal(befriend(g, 'biblio'), true);
  assert.ok(g.state.npcs.biblio.affinity > 15); assert.ok(g.state.unlocked.some((u) => (u.id ?? u) === 'primeiro_oi'));
  assert.ok(contactsOf(g.state, data).some((p) => p.id === 'biblio')); g.state.place = 'faculdade';
  assert.ok(!g.strangers().some((x) => x.person.id === 'biblio')); assert.match(g.meet('biblio').reason, /não está aqui/);
  assert.deepEqual(validateState(json(g.state), data), []);
});

test('cada pessoa nova tem lugar, cena, falas e um lugar no cenário', () => {
  const drawn = new Set(Object.keys(PLACES).flatMap((p) => (PLACES[p].people ?? []).map((x) => x.npc)));
  for (const n of STRANGERS) {
    assert.ok(PLACES[n.meet.place], n.id); assert.equal(n.meet.openers.length, 3); assert.ok(n.meet.scene && n.meet.no && n.meet.wear.length);
    assert.ok(drawn.has(n.id), `${n.id} não está desenhado`);
    for (const hello of [false, true]) { const g = newGame(); const ev = meetEvent(g.state, data, { meet: n.id, hello }); assert.ok(!/\{[a-z]+[:}]/.test(say(g.state, data, JSON.stringify(ev)))); }
  }
});

test('escritório vazio à noite, e gente nova em pelo menos oito lugares', () => {
  const s = newGame().state; at(s, 1200); assert.equal(strangersAt(s, data, 'escritorio').length, 0);
  assert.ok(new Set(STRANGERS.map((n) => n.meet.place)).size >= 8);
});

test('gente nova pode ser renomeada e voltar ao que era', () => {
  const g = newGame({ seed: 'renomear' }); assert.equal(g.personalize('halter', { name: 'X' }).ok, false, 'ainda não se conhecem');
  g.state.met.halter = 3; const before = json(g.person('halter'));
  assert.equal(g.personalize('halter', { ...before, name: 'Apelido' }).ok, true); assert.deepEqual(g.state.people.halter, { name: 'Apelido' });
  assert.equal(g.personalize('halter', {}).ok, true); assert.deepEqual(json(g.person('halter')), before);
});

test('partidas reais da versão 4 migram sem perder nada e jogam até o fim', () => {
  const dir = new URL('./saves-v4/', import.meta.url); const files = fs.readdirSync(dir); assert.ok(files.length >= 8);
  for (const f of files) {
    const old = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')); const store = memory(); store.setItem('sobrou-mes:slot:1', JSON.stringify(old));
    const res = new SaveSystem(data, store).load(1); assert.equal(res.ok, true, `${f}: ${res.reason}`); assert.equal(res.migrated, true); assert.equal(store.getItem(migrationKey(1, 4)), JSON.stringify(old));
    const s = res.state; assert.equal(s.version, SAVE_VERSION); assert.equal(s.gender, 'nd'); assert.deepEqual(s.met, { luna: 0 }); assert.equal(personOf(s, data, 'luna').name, old.people.luna?.name ?? 'Luna');
    for (const k of Object.keys(old)) if (!['version', ...V7_CHANGED, 'npcs', 'social', 'people'].includes(k)) assert.deepEqual(s[k], old[k], `${f}: ${k}`);
    assert.equal(s.social.love, old.social.love); for (const [id, p] of Object.entries(old.people)) assert.deepEqual(s.people[id], { ...(id === 'luna' ? s.people.luna : {}), ...p });
    for (const k of Object.keys(old.npcs)) assert.deepEqual(s.npcs[k], old.npcs[k]);
    const g = new Game(data, s); goToDay(g, 31); assert.equal(g.state.finished, true, f); assert.deepEqual(validateState(json(g.state), data), [], f);
  }
});

test('save adulterado com gente nova é recusado', () => {
  const saves = new SaveSystem(data, memory()); const base = () => json(newGame({ seed: 'x' }).state);
  const bad = [(s) => { s.gender = 'constructor'; }, (s) => { s.met = { rafa: 2 }; }, (s) => { s.met = { biblio: 'ontem' }; }, (s) => { delete s.met; }, (s) => { s.look.face = 99; }, (s) => { s.pending = [{ meet: 'rafa' }]; }, (s) => { s.met = { biblio: 1 }; s.pending = [{ meet: 'biblio' }]; }, (s) => { s.people = { biblio: { look: { skin: 0, hair: 0, hairColor: 0, outfit: 0, acc: 0, body: 0, face: 50 } } }; }];
  bad.forEach((f, i) => { const s = base(); f(s); assert.equal(saves.importText(saves.exportText(s)).ok, false, `caso ${i}`); });
  assert.equal(saves.importText(saves.exportText(base())).ok, true);
});
