import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { data, sameNpcs, newGame, goToDay, clearPending, legacyNextMonth, V7_CHANGED, at } from './util.mjs';
import { Game } from '../js/gameEngine.js';
import { FRIENDS, LOVE, cleanName, contactsOf, personOf, say } from '../js/people.js';
import { eligibleEvents, meetsConditions, nextIsFree } from '../js/events.js';
import { OBJECTIVES, pickObjectives } from '../js/objectives.js';
import { RULES } from '../js/achievements.js';
import { SaveSystem, migrationKey, validateState } from '../js/saveSystem.js';
import * as eco from '../js/economy.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const look = { skin: 4, hair: 3, hairColor: 6, outfit: 4, acc: 1 };

test('nomes: espaços, vazios, longos, invisíveis e especiais viram texto simples', () => {
  assert.equal(cleanName('   Zé   da  Silva '), 'Zé da Silva');
  assert.equal(cleanName('   ', 'Rafa'), 'Rafa');
  assert.equal(cleanName('\u202Eoi\n\t\u200Btchau'), 'oi tchau');
  assert.equal([...cleanName('🐶'.repeat(40))].length, 16);
  assert.equal(cleanName('<b>Ju</b>'), '<b>Ju</b>');
});

test('marcadores: artigo, contração, pronome e variações seguem o tratamento escolhido', () => {
  const s = newGame({ social: { people: { rafa: { name: 'Jô', treat: 'ela' }, bia: { name: '{luna}', treat: 'elu' } } } }).state;
  assert.equal(say(s, data, '{rafa:O} e {rafa:do}: {rafa:Ele}, {rafa:g|amigo|amiga|amizade}'), 'A Jô e da Jô: Ela, amiga');
  // Um nome digitado com chaves não vira marcador
  assert.equal(say(s, data, 'Oi, {bia:o} e {bia:do}'), 'Oi, {luna} e de {luna}');
  assert.equal(say(s, data, 'sem {nada} e {rafa:x}'), 'sem {nada} e {rafa:x}');
});

test('nenhum texto cita uma pessoa pelo nome fixo e todo marcador é resolvido', () => {
  const fixed = /\b(Luna|Rafa|Bia|Duda|Kauê|Theo)\b/;
  for (const f of ['events', 'chats', 'activities', 'achievements', 'interviews', 'items', 'gigs', 'help']) assert.ok(!fixed.test(JSON.stringify(data[f] ?? [])), f);
  const { state } = newGame({ social: { love: 'casado', ex: true } });
  for (const f of ['events', 'chats', 'activities', 'npcs']) assert.ok(!/\{(?!quem|porque|novidade)[a-z]+[:}]/.test(say(state, data, JSON.stringify(data[f]))), f);
});

test('sem ex: nada na partida pressupõe esse vínculo', () => {
  const g = newGame({ mode: 'vida', social: { love: 'solteiro', ex: false }, seed: 'sem-ex' });
  assert.ok(!contactsOf(g.state, data).some((n) => n.id === 'theo'));
  assert.deepEqual(g.npcActions('theo'), []);
  assert.equal(g.interact('theo', 'talk').ok, false);
  for (let m = 0; m < 3; m++) {
    goToDay(g, 31);
    if (m < 2) legacyNextMonth(g);
  }
  const seen = JSON.stringify([g.state.feed, g.state.stats.decisions, g.state.chat, Object.keys(g.state.eventDays)]);
  assert.ok(!/theo|rel_ex|ex_caixa/i.test(seen));
  for (const e of data.events.filter((x) => JSON.stringify(x).includes('theo'))) { at(g.state, 1200); assert.equal(meetsConditions(g.state, data, e.conditions), false, e.id); }
  for (const c of data.chats.filter((x) => x.from === 'theo')) assert.equal(meetsConditions(g.state, data, c.conditions), false);
});

test('com ex: nome, tratamento, visual e afinidade escolhidos valem em tudo', () => {
  const g = newGame({ social: { love: 'solteiro', ex: true, affinity: { theo: 12 }, people: { theo: { name: 'Marina', treat: 'ela', gender: 'mulher', look } } } });
  assert.equal(g.state.npcs.theo.affinity, 12);
  assert.equal(g.person('theo').name, 'Marina');
  assert.equal(g.person('theo').look.hair, 3);
  at(g.state, 1200);
  assert.ok(eligibleEvents(g.state, data).some((e) => e.id === 'rel_ex'));
  g.state.pending = [{ id: 'rel_ex' }];
  const ev = g.currentEvent();
  assert.equal(ev.title, 'Sua ex, 2h da manhã');
  assert.match(ev.description, /da Marina/);
  assert.match(ev.options[0].text, /oi sumida/);
});

test('quem não quer romance não recebe evento nem paquera', () => {
  const g = newGame({ social: { love: 'sem_interesse' } });
  g.state.npcs.rafa.affinity = 100;
  for (const day of [1, 6, 14, 20]) for (const period of [480, 840, 1200]) {
    g.state.day = day; at(g.state, period);
    assert.ok(!eligibleEvents(g.state, data).some((e) => e.category === 'relacionamentos'), `${day}/${period}`);
  }
  assert.ok(!g.npcActions('rafa').some((a) => ['flirt', 'ficar', 'namorar'].includes(a.id)));
});

test('parceria: convite pode ser aceito, sair de graça ou ser remarcado, com custo real', () => {
  const base = () => { const g = newGame({ social: { love: 'casado' }, personality: 'economico', job: { kind: 'desempregado' }, seed: 'par' }); g.state.pending = [{ id: 'par_convite' }]; at(g.state, 840); g.state.eventsToday = 9; return g; };
  const paid = base(); const money = paid.state.moneyCents; const love = paid.state.npcs[paid.state.social.with].affinity;
  const res = paid.choose(0);
  assert.equal(res.ok, true);
  assert.equal(paid.state.moneyCents, money - 4500);
  assert.equal(paid.state.minute, 960);
  assert.equal(paid.state.npcs[paid.state.social.with].affinity, love + 10);
  const free = base(); assert.equal(free.choose(1).ok, true); assert.equal(free.state.moneyCents, money); assert.equal(free.state.minute, 960);
  const later = base(); assert.equal(later.choose(2).ok, true); assert.equal(later.state.minute, 840); assert.deepEqual(later.state.scheduled, [{ event: 'par_remarcado', on: 3 }]);
  later.state.eventsToday = 99;
  for (let i = 0; i < 30 && !later.state.pending.some((p) => p.id === 'par_remarcado'); i++) { clearPending(later); if (later.state.summary) later.clearSummary(); if (!later.perform('dormir').ok) later.waitUntil(later.state.minute + 120); }
  assert.ok(later.state.pending.some((p) => p.id === 'par_remarcado'));
});

test('evento que gasta tempo só aparece quando o próximo período está livre', () => {
  const g = newGame({ job: { shift: 'vespertino' } });
  at(g.state, 700);
  assert.equal(nextIsFree(g.state, data), false);
  g.state.day = 6; at(g.state, 700);
  assert.equal(nextIsFree(g.state, data), true);
  at(g.state, 1380);
  assert.equal(nextIsFree(g.state, data), false);
  const s = newGame({ job: { kind: 'desempregado' } }).state; s.day = 11; at(s, 1080);
  assert.equal(nextIsFree(s, data), false);
});

test('a história muda o relacionamento', () => {
  const g = newGame({ social: { love: 'complicado' } });
  g.state.pending = [{ id: 'comp_conversa' }]; g.choose(1);
  assert.equal(g.state.social.love, 'solteiro');
  const h = newGame({ social: { love: 'ficando' } });
  h.state.npcs[h.state.social.with].affinity = 80; h.state.pending = [{ id: 'rel_namoro' }]; h.choose(0);
  assert.equal(h.state.social.love, 'namorando');
  assert.ok(h.state.unlocked.includes('namoro'));
});

test('começar casado não dá conquista de presente, e todo perfil consegue objetivos e conquistas', () => {
  for (const love of Object.keys(LOVE)) for (const ex of [true, false]) {
    const g = newGame({ social: { love, ex }, seed: `${love}${ex}` });
    assert.equal(RULES.namoro(g.state), false, love);
    assert.equal(RULES.superei(g.state), false, love);
    assert.equal(pickObjectives(g.state).length, 3);
    const reach = (flag) => data.events.some((e) => (!e.conditions.ex || ex) && (e.conditions.ex !== false || !ex) && (!e.conditions.love || e.conditions.love.includes(love) || ['namorando'].some((l) => e.conditions.love.includes(l) && love !== 'sem_interesse')) && JSON.stringify(e.choices).includes(`"${flag}"`));
    assert.ok(reach('oficializou') || reach('namoro'), `namoro ${love}`);
    assert.ok(reach('superou') || reach('viradaPagina'), `página ${ex}`);
  }
  assert.ok(!Object.values(OBJECTIVES).some((o) => /namor|ex\b/i.test(o.text)));
});

test('renomear amigos mantém id, afinidade e histórico, e cada save tem os seus nomes', () => {
  const store = memory();
  const saves = new SaveSystem(data, store);
  const a = newGame({ seed: 'um' }), b = newGame({ seed: 'dois' });
  a.interact('rafa', 'talk');
  const before = structuredClone(a.state.npcs);
  for (const id of FRIENDS) assert.equal(a.personalize(id, { name: `Novo ${id}`, look, treat: 'elu' }).ok, true);
  assert.deepEqual(a.state.npcs, before);
  b.personalize('rafa', { name: '<img src=x>' });
  saves.save(1, a.state); saves.save(2, b.state);
  const A = saves.load(1).state, B = saves.load(2).state;
  assert.equal(personOf(A, data, 'rafa').name, 'Novo rafa');
  assert.equal(personOf(B, data, 'rafa').name, '<img src=x>');
  assert.equal(personOf(B, data, 'bia').name, 'Bia');
  assert.equal(data.npcs.find((n) => n.id === 'rafa').name, 'Rafa');
  // Voltar ao nome original limpa a escolha
  a.personalize('rafa', {});
  assert.equal(a.person('rafa').name, 'Rafa');
  // O histórico cita quem for pelo nome atual
  a.state.ledger.push({ month: 1, day: 1, minute: 480, desc: 'Rolê com {bia}', category: 'lazer', cents: -1, method: 'débito', balance: 0 });
  assert.equal(a.say(a.state.ledger.at(-1).desc), 'Rolê com Novo bia');
});

test('save com personalização adulterada é recusado', () => {
  const saves = new SaveSystem(data, memory());
  const bad = (fn) => { const s = structuredClone(newGame().state); fn(s); return saves.importText(JSON.stringify(s)).ok; };
  assert.equal(bad(() => {}), true);
  assert.equal(bad((s) => { s.people.rafa = { name: 'x'.repeat(40) }; }), false);
  assert.equal(bad((s) => { s.people.ninguem = { name: 'Oi' }; }), false);
  assert.equal(bad((s) => { s.people.rafa = { look: { skin: 99 } }; }), false);
  assert.equal(bad((s) => { s.social.love = 'viuvo'; }), false);
  assert.equal(bad((s) => { s.tutorial = null; }), false);
});

// ---------- Convites
const ready = (o = {}) => { const g = newGame({ job: { kind: 'desempregado' }, seed: 'convite', ...o }); at(g.state, 840); g.state.eventsToday = 9; g.state.npcs.rafa.affinity = 60; return g; };
const invite = (g, id = 'rafa') => g.npcActions(id).find((a) => a.id === 'invite');

test('convite bloqueado diz o motivo e como liberar', () => {
  const cases = [
    [(s) => { s.npcs.rafa.affinity = 30; }, /30 de 40.*[Bb]ata um papo/], [(s) => { s.npcs.rafa.lastInvite = 0; }, /em 3 dias/], [(s) => { at(s, 480); }, /a partir das 11:00/],
    [(s) => { s.attrs.energy = 5; }, /5 de 10.*cochilo/], [(s) => { s.moneyCents = 0; s.card.limitCents = 0; }, /R\$\s40,00/],
  ];
  assert.equal(invite(ready()).ok, true);
  for (const [fn, text] of cases) { const g = ready(); fn(g.state); const before = JSON.stringify(g.state); assert.match(invite(g).reason, text); assert.equal(g.interact('rafa', 'invite').ok, false); assert.equal(JSON.stringify(g.state), before); }
});

test('convite aceito cobra a prévia exata e um período; recusado não cobra nada', () => {
  let yes = 0, no = 0;
  for (const personality of Object.keys(data.config.personalities)) for (let i = 0; i < 12; i++) {
    const g = ready({ personality, seed: `c${i}` });
    const p = g.invitePreview('rafa');
    assert.equal(p.cents, personality === 'rolezeiro' ? 4800 : 4000);
    const { moneyCents } = g.state;
    const card = eco.usedLimit(g.state);
    const res = g.interact('rafa', 'invite');
    assert.equal(res.ok, true);
    if (res.minutes) { yes++; assert.equal(g.state.moneyCents, moneyCents - p.cents); assert.equal(g.state.minute, 960); assert.equal(res.effects.happiness, Math.min(20, p.effects.happiness)); }
    else { no++; assert.equal(g.state.moneyCents, moneyCents); assert.equal(eco.usedLimit(g.state), card); assert.equal(g.state.minute, 840); }
    assert.equal(invite(g).ok, false);
  }
  assert.ok(yes > 10 && no > 3, `${yes}/${no}`);
});

// ---------- Avisos de boletos
test('avisos: amanhã, hoje e atrasada aparecem uma vez cada e apontam para o boleto', () => {
  const g = newGame({ job: { kind: 'desempregado' }, seed: 'avisos' });
  g.set('routine', { pay: false });
  const bill = g.state.bills.find((b) => b.kind === 'internet');
  const seen = [];
  for (let day = 16; day <= 21; day++) { goToDay(g, day); seen.push(...g.state.notifications.filter((n) => n.bill === bill.id).map((n) => `${n.day}:${n.text}`)); }
  assert.deepEqual(seen, ['17:Vence amanhã: Internet', '18:Vence hoje: Internet', '19:Atrasada: Internet']);
  assert.equal(eco.billStatus(g.state, g.state.bills.find((b) => b.id === bill.id)).id, 'atrasada');
});

test('débito automático sem saldo avisa uma vez e paga quando dá', () => {
  const g = newGame({ job: { kind: 'desempregado' }, seed: 'debito-3' });
  g.set('routine', { pay: false }); g.set('autoPay', true);
  goToDay(g, 15);
  g.state.moneyCents = 0; g.state.card.limitCents = 0;
  const bill = g.state.bills.find((b) => b.kind === 'internet');
  const fails = [];
  for (const day of [18, 19, 20, 21]) { goToDay(g, day); g.state.moneyCents = 0; fails.push(...g.state.notifications.filter((n) => /Débito automático não passou: Internet/.test(n.text))); }
  assert.equal(fails.length, 1);
  assert.equal(fails[0].bill, bill.id);
  g.state.moneyCents = 5000000;
  goToDay(g, 23);
  assert.equal(g.state.bills.find((b) => b.id === bill.id).paid, true);
  assert.equal(g.state.ledger.filter((l) => l.desc === 'Internet').length, 1);
});

test('boleto do mês anterior continua localizável e pagável depois da virada', () => {
  const g = newGame({ seed: 'virada' });
  g.set('routine', { pay: false });
  goToDay(g, 31);
  legacyNextMonth(g);
  const old = eco.urgentBills(g.state).find((b) => b.month === 1);
  assert.ok(old);
  g.state.moneyCents = 9000000;
  const twin = g.state.bills.find((b) => b.kind === old.kind && b.month === 2);
  assert.equal(g.payBill(old.id).ok, true);
  assert.equal(g.state.bills.find((b) => b.id === old.id).paid, true);
  if (twin) assert.equal(g.state.bills.find((b) => b.id === twin.id).paid, false);
});

// ---------- Migração da versão 2
test('partidas reais da versão 2 migram sem perder nada e jogam até o fim', () => {
  const dir = new URL('./saves-v2/', import.meta.url);
  const files = fs.readdirSync(dir);
  assert.ok(files.length >= 12);
  for (const f of files) {
    const old = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')).state;
    const store = memory();
    store.setItem('sobrou-mes:slot:2', JSON.stringify(old));
    const res = new SaveSystem(data, store).load(2);
    assert.equal(res.ok, true, `${f}: ${res.reason}`);
    assert.equal(res.migrated, true);
    assert.equal(store.getItem(migrationKey(2, 2)), JSON.stringify(old));
    const s = res.state;
    for (const k of Object.keys(old)) if (!['version', ...V7_CHANGED, 'feed', 'notifications', 'stats'].includes(k)) assert.deepEqual(k === 'npcs' ? sameNpcs(s, old) : s[k], old[k], `${f}: ${k}`);
    for (const k of Object.keys(old.stats)) assert.deepEqual(s.stats[k], old.stats[k], `${f}: stats.${k}`);
    assert.equal(s.social.ex, true);
    assert.equal(s.social.love, old.flags.includes('namoro') ? 'namorando' : 'solteiro');
    if (old.tutorialDone) assert.notEqual(s.tutorial.status, 'novo');
    const g = new Game(data, s);
    if (g.state.finished) legacyNextMonth(g);
    goToDay(g, 31);
    assert.equal(g.state.finished, true, f);
    assert.deepEqual(validateState(JSON.parse(JSON.stringify(g.state)), data), [], f);
  }
});
