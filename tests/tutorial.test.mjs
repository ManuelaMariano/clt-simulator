import test from 'node:test';
import assert from 'node:assert/strict';
import { data, newGame, goToDay } from './util.mjs';
import { Game } from '../js/gameEngine.js';
import { TRAINING_BILL, TRAINING_FRIEND, TrainingGame } from '../js/training.js';
import { fold, searchHelp } from '../js/help.js';
import { TIP_GAP, TIP_REPEAT, pickTip } from '../js/tips.js';
import { APPS, APP_TIPS } from '../js/phone.js';
import { PLACES } from '../js/scenes.js';

const situations = Object.keys(data.jobs.kinds);

test('treino completo não muda nada na partida, em todas as situações e modos', () => {
  for (const mode of ['desafio', 'vida', 'realidade']) for (const kind of situations) {
    const g = newGame({ mode, seed: `treino-${kind}`, job: { kind } });
    goToDay(g, 3);
    let saved = 0;
    g.onChange = () => { saved += 1; };
    const before = JSON.stringify(g.state);
    const t = new TrainingGame(data, g.state);
    assert.equal(t.perform('mercado').ok, true, `${mode} ${kind}`);
    const { moneyCents } = t.state;
    const bill = t.state.bills.find((b) => b.id === TRAINING_BILL);
    assert.equal(t.payBill(TRAINING_BILL).ok, true);
    assert.equal(t.state.moneyCents, moneyCents - bill.cents);
    assert.equal(t.payBill(TRAINING_BILL).ok, false);
    const all = t.payAllDue();
    assert.equal(all.count, 1); assert.equal(all.left, 1);
    t.toAfternoon();
    const res = t.interact(TRAINING_FRIEND, 'invite');
    assert.equal(res.ok, true); assert.equal(res.minutes, 120);
    assert.equal(JSON.stringify(g.state), before, `${mode} ${kind}`);
    assert.equal(saved, 0);
  }
});

test('a partida segue idêntica com ou sem o treino no meio', () => {
  const a = newGame({ seed: 'gemeas' }), b = newGame({ seed: 'gemeas' });
  const t = new TrainingGame(data, b.state);
  t.perform('mercado'); t.payBill(TRAINING_BILL); t.toAfternoon(); t.interact(TRAINING_FRIEND, 'invite');
  goToDay(a, 20); goToDay(b, 20);
  assert.equal(JSON.stringify(a.state), JSON.stringify(b.state));
});

test('treino funciona com evento pendente, sem dinheiro e no fim do mês', () => {
  const g = newGame({ seed: 'aperto' });
  Object.assign(g.state, { moneyCents: 0, day: 30, minute: 1200, period: 2, pending: [{ id: 'fam_almoco' }] });
  g.state.attrs.energy = 0; g.state.npcs.rafa.affinity = 0;
  const t = new TrainingGame(data, g.state);
  assert.equal(t.payBill(TRAINING_BILL).ok, true);
  t.toAfternoon();
  assert.equal(t.interact(TRAINING_FRIEND, 'invite').ok, true);
  assert.equal(g.state.pending.length, 1);
});

test('no treino, o que não faz parte da aula é recusado', () => {
  const t = new TrainingGame(data, newGame().state);
  for (const name of ['autoDay', 'autoDays', 'replyInvite', 'choose', 'buy', 'loan', 'post', 'setTutorial', 'personalize']) assert.equal(t[name]().ok, false, name);
});

test('progresso do tutorial e da ajuda só mexe neles mesmos', () => {
  const g = newGame({ seed: 'progresso' });
  const strip = ({ tutorial, tutorialDone, help, ...rest }) => JSON.stringify(rest);
  const before = strip(g.state);
  g.setTutorial('andamento', 7); assert.deepEqual(g.state.tutorial, { status: 'andamento', step: 7 }); assert.equal(g.state.tutorialDone, false);
  g.noteHelp({ app: 'zap', bank: true, tip: 'fome' }); g.setTutorial('concluido');
  assert.equal(g.state.tutorialDone, true);
  assert.equal(strip(g.state), before);
});

test('aplicativos: todos têm dica de primeiro acesso', () => { for (const [id] of APPS) assert.ok(APP_TIPS[id].length > 20, id); });

// ---------- Central de ajuda
test('busca ignora acento, maiúscula e plural', () => {
  assert.equal(fold('Ação É'), 'acao e');
  const first = (q) => searchHelp(data.help, q)[0]?.id;
  for (const q of ['Onde pago meus boletos?', 'BOLETO', 'pagar conta', 'ônde págo boletos']) assert.equal(first(q), 'boletos', q);
  assert.equal(first('Como chamo alguém pra sair?'), 'convidar');
  assert.equal(first('Por que esse botão está bloqueado?'), 'bloqueado');
  assert.equal(first('como consigo emprego'), 'emprego');
  assert.equal(first('Como recupero uma partida?'), 'recuperar');
  assert.equal(searchHelp(data.help, 'xyzzy').length, 0);
  assert.equal(searchHelp(data.help, '').length, data.help.items.length);
});

test('ajuda: categorias usadas, passos curtos e atalhos válidos', () => {
  const { categories, items } = data.help;
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
  for (const c of Object.keys(categories)) assert.ok(items.some((i) => i.cat === c), c);
  for (const i of items) {
    assert.ok(categories[i.cat] && i.a.length >= 1 && i.a.length <= 5, i.id);
    for (const line of i.a) assert.ok(line.length <= 130, `${i.id}: ${line}`);
    if (i.go) assert.ok(i.go.label && (i.go.place ? PLACES[i.go.place] : i.go.app === null || APPS.some(([id]) => id === i.go.app)), i.id);
  }
});

// ---------- Dicas
test('dicas: uma por vez, com intervalo, e só enquanto a situação existe', () => {
  const g = newGame({ job: { kind: 'desempregado' }, seed: 'dicas' });
  Object.assign(g.state, { pending: [], day: 6, minute: 480, period: 0 });
  g.state.attrs.hunger = 80; g.state.attrs.social = 10; g.state.study.active = false;
  const before = JSON.stringify(g.state);
  assert.equal(pickTip(g.state, data).id, 'fome');
  assert.equal(JSON.stringify(g.state), before);
  g.noteHelp({ tip: 'fome' });
  assert.equal(pickTip(g.state, data), null);
  g.state.day += TIP_GAP;
  assert.equal(pickTip(g.state, data).id, 'emprego');
  g.noteHelp({ tip: 'emprego' }); g.state.day += TIP_GAP;
  assert.equal(pickTip(g.state, data).id, 'social');
  g.state.attrs.social = 80;
  assert.equal(pickTip(g.state, data), null);
  g.state.day = 6 + TIP_REPEAT;
  assert.equal(pickTip(g.state, data).id, 'fome');
  g.state.pending = [{ id: 'fam_almoco' }];
  assert.equal(pickTip(g.state, data), null);
});

test('dica social nunca sugere ex e cita quem está disponível', () => {
  const g = newGame({ social: { love: 'solteiro', ex: true, people: { rafa: { name: 'Joca' } } } });
  Object.assign(g.state, { pending: [], day: 6, minute: 840, period: 1 });
  g.state.attrs.social = 5; g.state.attrs.hunger = 10; g.state.attrs.energy = 90; g.state.study.active = false;
  const tip = pickTip(g.state, data);
  assert.equal(tip.id, 'social');
  assert.notEqual(tip.go.view.npc, 'theo');
  assert.ok(tip.text.includes(g.person(tip.go.view.npc).name));
});
