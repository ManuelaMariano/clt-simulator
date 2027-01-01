/** Quem está onde, conversa cara a cara e falas. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { at, data, newGame, quiet } from './util.mjs';
import { presentAt, whereIs } from '../js/presence.js';
import { lineFor } from '../js/talk.js';
import { remember } from '../js/memory.js';
import { PLACES } from '../js/scenes.js';
import { openAt } from '../js/routine.js';
import { validateState } from '../js/saveSystem.js';

const go = (o = {}) => quiet(newGame(o));
test('ninguém em dois lugares, todo lugar aberto tem gente em algum momento e a rotina muda com o dia', () => {
  const seen = {}, days = {};
  for (const seed of ['a', 'b', 'c']) for (let day = 1; day <= 14; day++) for (let m = 360; m < 1600; m += 60) {
    const { state } = go({ seed, housing: 'pais' }); Object.assign(state, { day }); at(state, m);
    const all = Object.keys(PLACES).flatMap((p) => presentAt(state, data, p).map((id) => { (seen[p] ??= new Set()).add(id); assert.ok(openAt(data, p, m) || ['escritorio'].includes(p), `${id} em ${p} fechado às ${m / 60}`); return id; }));
    assert.equal(new Set(all).size, all.length); assert.ok(all.length < data.npcs.length); (days[m] ??= new Set()).add(all.join());
  }
  for (const p of ['escritorio', 'faculdade', 'academia', 'supermercado', 'shopping', 'barzinho', 'balada', 'ponto', 'praca', 'cozinha']) assert.ok(seen[p]?.size, p);
  assert.ok(days[1080].size > 10); for (const n of data.npcs.filter((x) => x.meet)) assert.ok(seen[n.meet.place].has(n.id), n.id);
});
test('cada pessoa presente tem lugar no cenário', () => {
  for (let day = 1; day <= 7; day++) for (let m = 360; m < 1600; m += 60) for (const housing of ['pais', 'dividir']) {
    const { state } = go({ housing, social: { love: 'casado' } }); state.day = day; at(state, m);
    for (const p of Object.keys(PLACES)) for (const id of presentAt(state, data, p)) assert.ok(PLACES[p].people?.some((x) => x.npc === id || (x.npc === 'par' && state.social.with === id)), `${id} em ${p}`);
  }
});
test('falas: toda voz tem o que dizer em toda situação, sem marcador sobrando nem repetição seguida', () => {
  for (const n of data.npcs) assert.ok(data.talks.voices[n.id], n.id);
  for (const known of [true, false]) for (const n of data.npcs.filter((x) => known || x.meet)) for (const affinity of [10, 50, 90]) {
    const g = go(); g.setFamily(data.npcs.filter((x) => x.role === 'familia').map((x) => x.id)); if (n.id === 'theo') g.state.social.ex = true; if (known && n.meet) g.state.met[n.id] = 1; g.state.npcs[n.id].affinity = affinity; let last = '';
    for (const action of ['papo', 'elogio', 'ajuda', 'ignorar', ...(n.meet ? ['flerte'] : [])]) for (let i = 0; i < 4; i++) { const t = g.say(lineFor(g.state, data, n.id, action)); assert.doesNotMatch(t, /[{}]|undefined/); if (action === 'papo') { assert.notEqual(t, 'Vocês trocaram um aceno.', `${n.id} ${affinity} ${known}`); assert.notEqual(t, last); } last = t; }
    for (const action of ['ajuda', ...(n.meet ? ['flerte'] : [])]) assert.notEqual(lineFor(g.state, data, n.id, action, { no: true }), 'Vocês trocaram um aceno.');
  }
});
test('memória aparece na conversa, e quem é desconhecido não fala como íntimo', () => {
  const g = go(); remember(g.state, { key: 'extra', who: 'chefe', text: 'x' }); g.state.day = 2; let hit = 0; for (let i = 0; i < 30; i++) if (/até mais tarde/.test(lineFor(g.state, data, 'chefe', 'papo'))) hit++; assert.ok(hit >= 3, `${hit}`);
  for (const l of data.talks.lines) if (l.new) assert.ok(!l.tier && !l.bond && !l.mem);
});
test('cara a cara: gasta tempo, uma vez por dia, prévia igual ao efeito, e só com quem está aqui', () => {
  const g = go({ housing: 'pais', job: { kind: 'desempregado' } }); at(g.state, 720); g.state.place = 'cozinha'; g.state.attrs.happiness = 40;
  assert.ok(g.present().some((p) => p.person.id === 'mae')); const papo = g.faceActions('mae').find((a) => a.id === 'papo'); assert.ok(papo.ok);
  const before = structuredClone(g.state), r = g.approach('mae', 'papo'); assert.ok(r.ok); assert.equal(g.state.minute, before.minute + papo.minutes); assert.equal(g.state.npcs.mae.affinity, before.npcs.mae.affinity + papo.preview.affinity.mae); assert.equal(g.state.attrs.social, before.attrs.social + papo.preview.social);
  assert.equal(g.approach('mae', 'papo').ok, false); assert.equal(g.approach('chefe', 'papo').ok, false); assert.equal(whereIs(g.state, data, 'chefe'), null); assert.deepEqual(validateState(JSON.parse(JSON.stringify(g.state)), data), []);
});
test('desconhecido: conversar quebra o gelo, apresentar-se abre a conversa e ignorar não cria inimigo', () => {
  const g = go({ job: { kind: 'desempregado' } }); at(g.state, 900); let id; for (const p of ['praca', 'ponto', 'supermercado']) { g.state.place = p; id = g.present().find((x) => !x.known)?.person.id; if (id) break; }
  assert.ok(id); const acts = g.faceActions(id).map((a) => a.id); for (const a of ['conhecer', 'papo', 'elogio', 'ajuda', 'flerte', 'ignorar']) assert.ok(acts.includes(a), a); assert.ok(!acts.includes('invite'));
  g.approach(id, 'papo'); assert.ok(g.state.npcs[id].affinity > 15); assert.equal(g.state.met[id], undefined); const was = g.state.npcs[id].affinity; g.approach(id, 'ignorar'); assert.equal(g.state.npcs[id].affinity, was);
  assert.ok(g.approach(id, 'conhecer').ok); assert.equal(g.state.pending[0].meet, id);
});
