import test from 'node:test';
import assert from 'node:assert/strict';
import { data, newGame, goToDay, CLT, legacyNextMonth } from './util.mjs';
import { SaveSystem } from '../js/saveSystem.js';
import { challengeSalary, incomeRef, levelForSalary } from '../js/gameState.js';
import { applyPromotion } from '../js/career.js';

const KINDS = Object.keys(data.jobs.kinds);
const pay = data.config.challengeSalaries;
const none = { getItem: () => null, setItem() {}, removeItem() {} };

test('Desafio: o salário inicial vem da configuração, seja qual for o pedido da tela', () => {
  assert.deepEqual(pay, { clt: 200000, estagio: 140000, aprendiz: 100000 });
  for (const kind of KINDS) for (const salaryCents of [1, 70000, 1000000, 5000000, -5, NaN, undefined]) {
    const { state } = newGame({ mode: 'desafio', job: { kind, salaryCents, free: true, level: 9, benefits: { va: 299999, home: 299999, comissao: true }, mode: 'home' }, custom: { moneyCents: 9e8 } });
    assert.equal(state.job.salaryCents, pay[kind] ?? 0, `${kind} ${salaryCents}`);
    assert.equal(state.job.level, levelForSalary(pay[kind] ?? 0, kind));
    if (state.job.benefits.va) assert.equal(state.job.benefits.va, data.jobs.benefits.va.cents);
    if (state.job.benefits.home) assert.equal(state.job.benefits.home, data.jobs.benefits.home.cents);
    assert.equal(state.custom, null);
  }
});

test('Desafio: saldo, contas, pressão e referência usam o salário travado', () => {
  const free = newGame({ mode: 'desafio', job: { salaryCents: 900000 } }).state;
  const same = newGame({ mode: 'desafio', job: { salaryCents: 200000 } }).state;
  assert.deepEqual(free, same);
  assert.equal(incomeRef(free, data), 200000);
  assert.equal(free.stats.salaryCents, 200000);
});

test('Desafio: a profissão é livre e não muda a renda', () => {
  const a = newGame({ mode: 'desafio', job: { title: 'CEO de banco' } }).state;
  const b = newGame({ mode: 'desafio', job: { title: '' } }).state;
  assert.equal(a.job.title, 'CEO de banco');
  assert.equal(a.job.salaryCents, b.job.salaryCents);
  assert.equal(a.moneyCents, b.moneyCents);
});

test('categorias de renda variável seguem com as próprias regras', () => {
  for (const kind of ['freelancer', 'autonomo', 'empreendedor']) {
    const g = newGame({ mode: 'desafio', job: { kind } });
    assert.equal(challengeSalary(data, kind), null);
    assert.equal(g.state.job.salaryCents, 0);
    assert.ok(g.activities().some((a) => a.effects.range?.[1] > 0), kind);
  }
  assert.equal(newGame({ mode: 'desafio', job: { kind: 'desempregado' } }).state.job.active, false);
});

test('Vida Adulta e Minha realidade continuam aceitando o salário escolhido', () => {
  assert.equal(newGame({ mode: 'vida', job: { salaryCents: 431700 } }).state.job.salaryCents, 431700);
  assert.equal(newGame({ mode: 'realidade', job: { salaryCents: 52300 }, custom: {} }).state.job.salaryCents, 52300);
});

test('o salário conquistado no Desafio nunca é redefinido', () => {
  const saves = new SaveSystem(data, none);
  const g = newGame({ mode: 'desafio', seed: 'aumento' });
  g.set('tutorialDone', true);
  applyPromotion(g.state, data, { work: 'promocao', salaryCents: 260000 }, true);
  goToDay(g, 31);
  const earned = g.state.job.salaryCents;
  assert.ok(earned === 0 || earned >= 260000);
  const copy = saves.importText(saves.exportText(g.state)).state;
  assert.equal(copy.job.salaryCents, earned);
  legacyNextMonth(g);
  assert.equal(g.state.job.salaryCents, earned);
});

test('partidas antigas de Desafio mantêm o salário que já tinham', async () => {
  const fs = await import('node:fs');
  const text = fs.readFileSync(new URL('./saves-v2/desafio-salario-alto-inicio.json', import.meta.url), 'utf8');
  const res = new SaveSystem(data, none).importText(text);
  assert.equal(res.ok, true, res.reason);
  assert.equal(res.state.job.salaryCents, 700000);
  assert.ok(CLT.salaryCents !== 700000);
});
