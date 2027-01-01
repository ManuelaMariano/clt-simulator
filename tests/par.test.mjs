import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { data, newGame, goToDay, at } from './util.mjs';
import { Game } from '../js/gameEngine.js';
import { SAVE_VERSION } from '../js/gameState.js';
import { SaveSystem, validateState } from '../js/saveSystem.js';
import { RELATIVES, canDate, personOf } from '../js/people.js';
import { bondOf } from '../js/relationships.js';
import { eligibleEvents, meetsConditions } from '../js/events.js';
import { RULES } from '../js/achievements.js';

const json = (x) => JSON.parse(JSON.stringify(x));
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i], get length() { return m.size; } }; };
const ids = (g, id) => g.npcActions(id).map((a) => a.id).filter((a) => ['flirt', 'ficar', 'namorar', 'amizade'].includes(a));
const single = (seed = 'amor') => { const g = newGame({ seed }); g.state.met.halter = 1; g.state.npcs.halter.affinity = 90; return g; };
/** Insiste até a pessoa dizer sim, zerando a espera entre as tentativas. */
function until(g, id, action, done) { for (let i = 0; i < 60 && !done(); i++) { Object.assign(g.state.npcs[id], { lastFlirt: -99, lastAsk: -99, affinity: 90 }); const r = g.interact(id, action); assert.equal(r.ok, true, r.reason); } assert.ok(done(), `${action} nunca deu certo`); }

/** O mesmo campo sem a família que a versão 9 acrescentou. */
const before = (s, k) => { const v = json(s[k]); if (k === 'npcs') for (const id of RELATIVES) delete v[id]; if (k === 'social') delete v.family; return v; };
test('ninguém começa com par escolhido pelo jogo', () => {
  const { state } = newGame(); assert.equal(state.social.with, null); assert.equal(state.met.luna, undefined);
  assert.ok(!eligibleEvents({ ...state, day: 10 }, data).some((e) => e.conditions.par));
  assert.ok(!newGame().activities().some((a) => a.act.par));
});

test('todo conteúdo que fala do par só aparece quando existe um', () => {
  for (const f of ['events', 'chats', 'invites']) for (const x of data[f]) {
    assert.ok(!/\{luna|"luna"/.test(JSON.stringify(x)), x.id);
    if (/\{par[:}]|"par":[-\d[]|"from":"par"/.test(JSON.stringify(x))) { assert.equal(x.conditions.par, true, x.id); assert.equal(meetsConditions(newGame().state, data, x.conditions), false, x.id); }
  }
});

test('amizade, ficar e namorar: o jogador decide, com quem quiser', () => {
  for (const id of ['halter', 'rafa', 'bia']) {
    const g = single(`amor-${id}`);
    assert.equal(bondOf(g.state, id), 'Amizade'); assert.deepEqual(ids(g, id), ['flirt']);
    until(g, id, 'flirt', () => g.state.social.with === id);
    assert.equal(g.state.social.love, 'solteiro'); assert.equal(bondOf(g.state, id), 'Paquera'); assert.deepEqual(ids(g, id), ['flirt', 'ficar', 'namorar', 'amizade']);
    until(g, id, 'ficar', () => g.state.social.love === 'ficando'); assert.deepEqual(ids(g, id), ['namorar', 'amizade']);
    until(g, id, 'namorar', () => g.state.social.love === 'namorando'); assert.ok(g.state.flags.includes('namoro')); assert.equal(RULES.namoro(g.state), true);
    assert.deepEqual(ids(g, id), ['amizade']); assert.match(g.say(g.person(id).desc), /namorad|amor/i); assert.equal(g.person('par').id, id);
    assert.deepEqual(validateState(json(g.state), data), []);
    assert.equal(g.interact(id, 'amizade').ok, true); assert.deepEqual([g.state.social.love, g.state.social.with, g.state.flags.includes('namoro')], ['solteiro', null, false]);
    assert.ok(g.state.npcs[id].affinity > 40, 'continua na sua vida'); assert.deepEqual(validateState(json(g.state), data), []);
  }
});

test('família, chefe e ex não viram par, e quem está com alguém precisa resolver antes', () => {
  assert.ok(!['mae', 'chefe', 'theo'].some(canDate));
  const g = newGame({ social: { love: 'namorando', ex: true } }); const par = g.state.social.with;
  for (const id of ['mae', 'theo']) assert.deepEqual(ids(g, id), []);
  const [flirt] = g.npcActions('rafa').filter((a) => a.id === 'flirt'); assert.equal(flirt.ok, false); assert.ok(flirt.reason.includes(g.person(par).name));
  assert.equal(g.interact('rafa', 'flirt').ok, false); assert.equal(g.state.social.with, par);
});

test('paquerar e pedir têm limite, e um não custa pouco', () => {
  const g = single('limite'); assert.equal(g.interact('halter', 'flirt').ok, true); assert.match(g.npcActions('halter').find((a) => a.id === 'flirt').reason, /por dia/);
  g.state.npcs.rafa.affinity = 20; assert.match(g.npcActions('rafa').find((a) => a.id === 'flirt').reason, /20 de 30/);
  g.state.social.with = 'halter'; g.state.npcs.halter.affinity = 50; assert.match(g.npcActions('halter').find((a) => a.id === 'namorar').reason, /50 de 65/);
});

test('terminar desmarca o que era a dois e guarda o nome certo no histórico', () => {
  const g = newGame({ seed: 'fim', social: { love: 'namorando' } }); const ex = g.state.social.with; const name = g.person(ex).name;
  at(g.state, 840); g.state.pending = [{ id: 'par_convite' }]; g.choose(1); at(g.state, 840);
  const title = g.state.stats.decisions.at(-1).title; assert.ok(!title.includes('{par'));
  g.state.invites.inbox = [{ id: 'c_encontro_luna', on: 4, at: 1200, cheap: false, tried: false, moved: false }]; g.state.invites.plans = [{ id: 'c_feirinha_luna', on: 6, at: 840, cheap: false, guest: null, asked: [] }]; g.state.chat.inbox = [{ id: 'luna_oi', month: 1, day: 1 }]; g.state.scheduled = [{ event: 'par_remarcado', on: 5 }]; g.state.pending = [];
  assert.equal(g.interact(ex, 'amizade').ok, true);
  assert.deepEqual([g.state.invites.inbox, g.state.invites.plans, g.state.chat.inbox, g.state.scheduled], [[], [], [], []]);
  assert.ok(g.say(title).includes(name)); assert.ok(g.state.npcs[ex].history.every((h) => !h.text.includes('{par')));
});

test('evento que termina o namoro ainda cita a pessoa certa', () => {
  const g = newGame({ seed: 'x', social: { love: 'complicado' } }); g.state.pending = [{ id: 'comp_conversa' }]; const r = g.choose(1);
  assert.equal(g.state.social.with, null); assert.ok(!/alguém|\{/.test(r.result));
});

test('match apresenta alguém novo e só aparece sem paquera', () => {
  const event = data.events.find((e) => e.id === 'rel_match'); let hit = 0;
  for (let i = 0; i < 12; i++) {
    const g = newGame({ seed: `match${i}` }); assert.equal(meetsConditions(g.state, data, event.conditions), true);
    g.state.pending = [{ id: 'rel_match' }]; g.choose(0); const { with: id } = g.state.social;
    if (!id) continue;
    hit++; assert.ok(g.state.met[id] >= 1); assert.ok(g.contacts().some((p) => p.id === id)); assert.deepEqual(validateState(json(g.state), data), []); assert.equal(meetsConditions(g.state, data, event.conditions), false);
  }
  assert.ok(hit > 0);
});

test('começar com alguém: pessoa da cidade, diferente a cada partida e do gênero pedido', () => {
  const seen = new Set();
  for (let i = 0; i < 20; i++) for (const partner of ['mulher', 'homem', 'nb']) {
    const g = newGame({ seed: `par${i}`, social: { love: 'casado', partner } }); const p = g.person('par'); seen.add(p.id);
    assert.equal(p.gender, partner); assert.deepEqual(validateState(json(g.state), data), []); assert.equal(RULES.primeiro_oi(g.state), false);
  }
  assert.ok(seen.size > 5);
});

test('partidas reais da versão 5 migram, e a Luna continua com quem já jogava', () => {
  const dir = new URL('./saves-v5/', import.meta.url); const files = fs.readdirSync(dir); assert.ok(files.length >= 6);
  for (const f of files) {
    const old = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')); const store = memory(); store.setItem('sobrou-mes:slot:1', JSON.stringify(old));
    const res = new SaveSystem(data, store).load(1); assert.equal(res.ok, true, `${f}: ${res.reason}`); const s = res.state; assert.equal(s.version, SAVE_VERSION);
    assert.equal(personOf(s, data, 'luna').name, old.people.luna?.name ?? 'Luna');
    const want = ['namorando', 'casado', 'complicado'].includes(old.social.love) || (old.social.love === 'solteiro' && old.npcs.luna.affinity >= 40) ? 'luna' : null; assert.equal(s.social.with, want, f);
    for (const k of ['npcs', 'pending', 'moneyCents', 'attrs', 'gender', 'flags']) assert.deepEqual(before(s, k), old[k], `${f}: ${k}`);
    for (const id of data.npcs.filter((n) => n.meet && n.id !== 'luna').map((n) => n.id)) assert.ok(personOf(s, data, id).name);
    const g = new Game(data, s); goToDay(g, 31); assert.equal(g.state.finished, true, f); assert.deepEqual(validateState(json(g.state), data), [], f);
  }
});

test('par inválido em save importado é recusado', () => {
  const saves = new SaveSystem(data, memory()); const base = () => json(newGame({ social: { love: 'namorando' } }).state);
  const bad = [(s) => { s.social.with = 'mae'; }, (s) => { s.social.with = 'invasor'; }, (s) => { s.social.with = null; }, (s) => { s.met = {}; }, (s) => { s.social.love = 'sem_interesse'; }, (s) => { delete s.social.with; }];
  bad.forEach((f, i) => { const s = base(); f(s); assert.equal(saves.importText(saves.exportText(s)).ok, false, `caso ${i}`); });
  assert.equal(saves.importText(saves.exportText(base())).ok, true);
});
