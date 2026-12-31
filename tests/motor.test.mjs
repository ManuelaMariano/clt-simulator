import test from 'node:test';
import assert from 'node:assert/strict';
import { data, newGame, clearPending, goToDay, legacyNextMonth, at, idleDay } from './util.mjs';
import * as eco from '../js/economy.js';
import { ATTRIBUTES, updateAttributes } from '../js/gameState.js';
import { RULES } from '../js/achievements.js';
import { ENDINGS, endingOf } from '../js/endings.js';
import { eligibleEvents, meetsConditions, eventFor, resolveChoice, castWho } from '../js/events.js';
import { SaveSystem } from '../js/saveSystem.js';
import { extraLimit } from '../js/activities.js';

const clone = (x) => structuredClone(x);
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

test('uma partida completa chega ao dia 30 e gera retrospectiva', () => {
  const g = newGame();
  goToDay(g, 31);
  assert.equal(g.state.finished, true);
  assert.equal(g.state.history.length, 30);
  assert.ok(ENDINGS[g.retrospective().id]);
});

test('a mesma seed e as mesmas decisões geram a mesma partida', () => {
  const a = newGame({ seed: 'igual' }), b = newGame({ seed: 'igual' }), c = newGame({ seed: 'outra' });
  for (const g of [a, b, c]) goToDay(g, 31);
  assert.deepEqual(a.state, b.state);
  assert.notDeepEqual(a.state.stats.decisions, c.state.stats.decisions);
});

test('atributos ficam entre 0 e 100 e rejeitam valores inválidos', () => {
  const { state } = newGame();
  updateAttributes(state, { energy: 9999, hunger: -9999 });
  assert.equal(state.attrs.energy, 100);
  assert.equal(state.attrs.hunger, 0);
  assert.throws(() => updateAttributes(state, { energy: NaN }));
  assert.throws(() => updateAttributes(state, { carisma: 1 }));
});

test('o extrato fecha com o saldo em centavos', () => {
  const g = newGame({ seed: 'extrato' });
  const start = g.state.moneyCents;
  goToDay(g, 31);
  const sum = g.state.ledger.filter((l) => l.method !== 'crédito').reduce((s, l) => s + l.cents, 0);
  assert.equal(start + sum, g.state.moneyCents);
  assert.ok(g.state.ledger.every((l) => Number.isInteger(l.cents) && Number.isInteger(l.balance)));
});

test('o salário entra uma única vez por mês, no dia 5', () => {
  const g = newGame();
  goToDay(g, 4);
  assert.equal(g.state.ledger.filter((l) => l.category === 'salario').length, 0);
  goToDay(g, 31);
  assert.equal(eco.creditSalary(g.state), false);
  const salaries = g.state.ledger.filter((l) => l.category === 'salario');
  assert.equal(salaries.length, 1);
  assert.equal(salaries[0].day, g.state.delayedMonth === 1 ? 7 : 5);
  legacyNextMonth(g);
  goToDay(g, 31);
  assert.equal(g.state.ledger.filter((l) => l.category === 'salario').length, 2);
});

test('conta não paga ganha 10% de multa no vencimento e 1% por dia depois', () => {
  const g = newGame();
  g.set('routine', { pay: false });
  const base = g.state.bills.find((b) => b.kind === 'transporte');
  goToDay(g, 3);
  assert.equal(g.state.bills.find((b) => b.id === base.id).cents, base.baseCents);
  goToDay(g, 4);
  const fine = Math.round(base.baseCents * 0.1);
  assert.equal(g.state.bills.find((b) => b.id === base.id).cents, base.baseCents + fine);
  goToDay(g, 5);
  assert.equal(g.state.bills.find((b) => b.id === base.id).cents, base.baseCents + fine + Math.round(base.baseCents * 0.01));
  assert.equal(g.state.stats.lateBills, 1);
});

test('uma conta não pode ser paga duas vezes', () => {
  const g = newGame();
  const id = g.state.bills.find((b) => b.kind === 'transporte').id;
  assert.equal(g.payBill(id).ok, true);
  const money = g.state.moneyCents;
  assert.equal(g.payBill(id).ok, false);
  assert.equal(g.state.moneyCents, money);
});

test('crédito compromete o limite e parcelas somam o total com juros', () => {
  const { state } = newGame();
  const limit = eco.availableLimit(state);
  const res = eco.pay(state, 33333, { desc: 'x', category: 'compras', method: 'credit', installments: 10 }, data.config);
  assert.equal(res.ok, true);
  const total = eco.installmentTotal(33333, 10);
  assert.equal(state.card.charges.reduce((s, c) => s + c.cents, 0), total);
  assert.equal(eco.availableLimit(state), limit - total);
  assert.deepEqual(state.card.charges.map((c) => c.invoice), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('a fatura fecha no dia 20, vence no 25 e devolve o limite ao ser paga', () => {
  const g = newGame({ seed: 'fatura' });
  g.set('routine', { pay: false });
  g.state.moneyCents = 5_000_000;
  assert.equal(g.buy('planta', 'credit', 3).ok, true);
  goToDay(g, 21);
  const bill = g.state.bills.find((b) => b.id === 'fatura-1');
  assert.equal(bill.day, 25);
  assert.equal(bill.cents, 1500);
  const before = eco.availableLimit(g.state);
  g.payBill(bill.id);
  assert.equal(eco.availableLimit(g.state), before + 1500);
});

test('ninguém gasta o que não tem', () => {
  const g = newGame();
  g.state.moneyCents = 0;
  g.state.card.limitCents = 0;
  g.state.portions = 0;
  const before = clone(g.state);
  assert.equal(g.perform('delivery').ok, false);
  assert.equal(g.perform('cozinhar').ok, false);
  assert.equal(g.buy('videogame', 'credit', 10).ok, false);
  assert.deepEqual(g.state, before);
});

test('imprevisto inevitável vira dívida, nunca saldo negativo', () => {
  const { state } = newGame();
  state.moneyCents = 1000;
  state.card.limitCents = 0;
  eco.pay(state, 5000, { desc: 'Dentista', category: 'saude', forced: true }, data.config);
  assert.equal(state.moneyCents, 0);
  assert.equal(state.debts[0].cents, 4000);
});

test('empréstimo e reserva não criam patrimônio', () => {
  const g = newGame();
  const net = eco.netWorth(g.state);
  assert.equal(g.reserve(10000).ok, true);
  assert.equal(eco.netWorth(g.state), net);
  assert.equal(g.loan(50000).ok, true);
  assert.ok(eco.netWorth(g.state) < net);
  assert.equal(g.loan(50000).ok, false);
});

test('devolver uma compra restaura exatamente o valor pago', () => {
  for (const [method, n] of [['debit', 1], ['credit', 3]]) {
    const g = newGame({ seed: 'devolve' });
    g.state.moneyCents = 500000;
    const net = eco.netWorth(g.state);
    const income = g.state.ledger.length;
    g.buy('planta', method, n);
    g.state.deliveries[0].arrives = 1;
    g.state.day = 1;
    const p = g.state.purchases[0];
    p.arrivedOn = 1; p.joy = 0; g.state.items.push('planta'); g.state.deliveries = [];
    assert.equal(g.returnItem('planta').ok, true);
    assert.equal(eco.netWorth(g.state), net, method);
    assert.ok(g.state.ledger.length > income);
    assert.equal(g.buy('planta', 'debit').ok, false);
  }
});

test('trabalhos extras dividem o mesmo limite diário e semanal', () => {
  const g = newGame({ job: { kind: 'freelancer' } });
  let done = 0;
  for (let i = 0; i < 80 && g.state.day <= 7; i++) {
    clearPending(g);
    if (g.state.day > 7) break;
    g.state.attrs.energy = 100;
    if (g.perform('freelance').ok) done++;
    else { if (g.doGig(g.state.gigs[0]).ok) done++; else idleDay(g); }
  }
  assert.equal(done, data.config.extrasPerWeek);
  assert.equal(typeof extraLimit(g.state, data), 'string');
});

test('faltar ao trabalho custa reputação e dinheiro', () => {
  const g = newGame();
  const rep = g.state.attrs.reputation;
  g.perform('cochilar', { minutes: 90 }); assert.equal(g.currentEvent().id, 'hora_do_trabalho'); assert.equal(g.choose(4).ok, true);
  assert.equal(g.state.stats.absences, 0);
  g.waitUntil(540); clearPending(g); g.waitUntil(620);
  assert.equal(g.state.stats.absences, 1);
  assert.ok(g.state.attrs.reputation < rep);
  assert.ok(g.state.ledger.some((l) => l.category === 'faltas'));
});

test('a prévia é igual ao efeito aplicado', () => {
  for (const personality of Object.keys(data.config.personalities)) for (const { act } of newGame({ personality }).activities()) {
    const g = newGame({ personality, difficulty: 'normal' });
    Object.assign(g.state.attrs, { energy: 60, happiness: 40, health: 50, hunger: 90, stress: 50, knowledge: 30, social: 40 });
    g.state.moneyCents = 900000;
    const from = act.student ? 1140 : act.job ? 440 : Math.max(420, act.from ?? 0, data.config.hours[act.place]?.[0] ?? 0);
    at(g.state, from); g.state.eventsToday = 99;
    const row = g.activities().find((a) => a.act.id === act.id);
    if (!row.ok) continue;
    const res = g.perform(act.id);
    assert.equal(res.ok, true, act.id);
    for (const k of ATTRIBUTES) if (row.effects[k]) assert.equal(res.effects[k], row.effects[k], `${personality}/${act.id}/${k}`);
    if (row.effects.range) assert.ok(res.effects.moneyCents >= row.effects.range[0] && res.effects.moneyCents <= row.effects.range[1]);
    else assert.equal(res.effects.moneyCents, row.effects.moneyCents ?? 0);
  }
});

test('ação recusada não altera nada', () => {
  const g = newGame();
  const before = JSON.stringify(g.state);
  assert.equal(g.perform('balada').ok, false);
  assert.equal(g.perform('nao_existe').ok, false);
  assert.equal(g.choose(0).ok, false);
  assert.equal(JSON.stringify(g.state), before);
});

test('eventos: 60 ou mais, ids únicos, referências válidas e sempre com saída', () => {
  assert.ok(data.events.length >= 60);
  assert.equal(new Set(data.events.map((e) => e.id)).size, data.events.length);
  const flat = [...data.events.flatMap((e) => e.choices.flatMap((c) => (c.risk ? c.outcomes : [c]))), ...data.chats.flatMap((c) => c.replies)];
  for (const { effects } of flat) {
    for (const s of effects.schedule ?? []) assert.ok(data.events.some((e) => e.id === s.event), s.event);
    for (const id of Object.keys(effects.affinity ?? {})) assert.ok(id === 'par' || id === 'quem' || data.npcs.some((n) => n.id === id), id);
    if (effects.item) assert.ok(data.items.some((i) => i.id === effects.item));
  }
  for (const event of data.events) {
    const g = newGame();
    g.state.moneyCents = 0;
    g.state.card.limitCents = 0;
    g.state.pending = [{ id: event.id }];
    assert.ok(g.currentEvent().options.some((o) => o.ok), event.id);
  }
});

test('todas as opções de todos os eventos funcionam', () => {
  for (const event of data.events) event.choices.forEach((_, i) => {
    const g = newGame();
    g.state.moneyCents = 1_000_000;
    const res = resolveChoice(g.state, data, castWho(eventFor(g.state, event, data), 'rafa'), i);
    assert.equal(res.ok, true, event.id);
    assert.ok(res.result.length > 3);
  });
});

test('eventos respeitam condições e intervalo de repetição', () => {
  const g = newGame({ job: { shift: 'comercial' }, housing: 'sozinho' });
  const ids = eligibleEvents(g.state, data).map((e) => e.id);
  assert.ok(ids.includes('trab_comigo'));
  assert.ok(!ids.includes('fre_calote') && !ids.includes('d_tia') && !ids.includes('n_madrugada') && !ids.includes('n_folga') && !ids.includes('casa_mae_quarto') && !ids.includes('caos_capivara') && !ids.includes('fam_mae_retorno'));
  g.state.eventDays.trab_comigo = 1;
  assert.ok(!eligibleEvents(g.state, data).some((e) => e.id === 'trab_comigo'));
  assert.equal(meetsConditions(g.state, data, { weekend: true }), false);
  assert.equal(meetsConditions(g.state, data, { npc: { bia: [90, 100] } }), false);
});

test('consequência futura chega no dia marcado', () => {
  const g = newGame();
  g.state.pending = [{ id: 'fam_mae_din' }];
  assert.equal(g.choose(0).ok, true);
  goToDay(g, 6);
  assert.ok(!g.state.stats.decisions.some((d) => d.title === 'A marmita da vitória'));
  goToDay(g, 8);
  assert.ok(g.state.stats.decisions.some((d) => d.title === 'A marmita da vitória'));
});

test('as provas acontecem nas noites marcadas', () => {
  const g = newGame({ seed: 'provas' });
  goToDay(g, 31);
  assert.deepEqual(Object.keys(g.state.stats.exams).sort(), ['p1', 'p2', 'pi']);
});

test('todas as respostas do ZapZap funcionam', () => {
  for (const chat of data.chats) chat.replies.forEach((_, i) => {
    const g = newGame();
    g.state.moneyCents = 900000;
    g.state.chat.inbox = [{ id: chat.id, month: 1, day: 1 }];
    assert.equal(g.replyChat(chat.id, i).ok, true, chat.id);
    assert.equal(g.state.chat.inbox.length, 0);
    assert.equal(g.replyChat(chat.id, i).ok, false);
  });
});

test('relacionamentos: papo, convite, favor e histórico', () => {
  const g = newGame();
  assert.equal(g.interact('rafa', 'talk').ok, true);
  assert.equal(g.interact('rafa', 'talk').ok, false);
  assert.equal(g.interact('rafa', 'favor').ok, false);
  g.state.npcs.mae.affinity = 90;
  const money = g.state.moneyCents;
  assert.equal(g.interact('mae', 'favor').ok, true);
  assert.equal(g.state.moneyCents, money + 12000);
  assert.equal(g.interact('mae', 'favor').ok, false);
  assert.ok(g.state.npcs.mae.history.length > 0);
});

test('conquistas: 30 ou mais, uma regra para cada e todas alcançáveis', () => {
  assert.ok(data.achievements.length >= 30);
  assert.deepEqual(data.achievements.map((a) => a.id).sort(), Object.keys(RULES).sort());
  const s = clone(newGame().state);
  for (const id of Object.keys(RULES)) if (id !== 'banco_ama') assert.equal(RULES[id](s), false, `${id} não pode começar desbloqueada`);
  const reach = {
    salario_passeio: (x) => { x.stats.spentAfterSalaryCents = x.stats.salaryCents; }, hoje_mereco: (x) => { x.stats.counters.delivery = 5; }, guerreiro_clt: (x) => { x.job.streak = 10; }, banco_ama: (x) => { x.card.everMaxed = true; },
    fitness_janeiro: (x) => { x.finished = true; x.stats.counters.gym = 1; }, lenda_onibus: (x) => { x.stats.counters.missedBus = 3; }, so_se_vive: (x) => { x.stats.byCategory.lazer = 50001; }, adulto_funcional: (x) => { x.finished = true; x.bills.forEach((b) => { b.paid = true; }); },
    centavos: (x) => { x.finished = true; x.moneyCents = 100; }, fantasma: (x) => { x.stats.counters.maxRefused = 5; }, academico: (x) => { x.stats.exams = { p1: 6, pi: 7, p2: 8 }; }, mae_avisou: (x) => { x.stats.counters.regrets = 1; }, milagre: (x) => { x.finished = true; x.bills.forEach((b) => { b.paid = true; }); },
    primeiro_dia: (x) => { x.day = 2; }, meio_mes: (x) => { x.day = 15; }, fim_mes: (x) => { x.finished = true; }, reserva: (x) => { x.reserveCents = 50000; }, chef: (x) => { x.stats.counters.cooked = 15; }, rato_academia: (x) => { x.stats.counters.gym = 8; }, nerd: (x) => { x.attrs.knowledge = 90; },
    promovido: (x) => { x.flags.push('promovido'); }, namoro: (x) => { x.flags.push('namoro'); }, superei: (x) => { x.flags.push('superou'); }, melhor_amigo: (x) => { x.npcs.bia.affinity = 90; }, filho_ano: (x) => { x.npcs.mae.affinity = 90; }, influencer: (x) => { x.stats.counters.posts = 10; }, balada3: (x) => { x.stats.counters.clubs = 3; },
    zen: (x) => { x.history.push({ attrs: { stress: 0 } }); }, casa_nova: (x) => { x.items = ['planta', 'poster', 'luzes', 'roupas', 'ventilador']; }, parcelou: (x) => { x.stats.counters.tenTimes = 1; }, demitido: (x) => { x.job.everFired = true; }, recomeco: (x) => { x.flags.push('recolocado'); }, caos: (x) => { x.finished = true; x.difficulty = 'caotico'; }, segundo_mes: (x) => { x.history = Array.from({ length: 7 }, (_, i) => ({ day: i + 1, balance: 0, attrs: { ...x.attrs, social: 60, happiness: 80 } })); }, caramelo: (x) => { x.flags.push('caramelo'); },
    cansado_liso: (x) => { x.finished = true; x.moneyCents = 4999; }, patrimonio: (x) => { x.finished = true; x.stats.workedDays = 20; }, noturno: (x) => { x.life.nightWork = 1; }, salario_emocional: (x) => { x.life.unpaidDuty = 1; }, rh_conhece: (x) => { x.life.warnings = 3; }, sextou: (x) => { x.life.saturdays = 3; },
    pj: (x) => { x.self.earnedCents = 500000; }, herdeiro: (x) => { x.startedInDebt = true; }, sonho: (x) => { x.reserveCents = 50000000; }, cafe: (x) => { x.life.coffee = 1; }, inimigo61: (x) => { x.life.left61 = 1; }, familia_firma: (x) => { x.life.extraHours = 5; }, nao_para: (x) => { x.life.offWork = 1; }, contratado: (x) => { x.life.hired = 1; }, chefia: (x) => { x.finished = true; x.life.promotions = 1; x.job.prod = 80; },
    nota_s: (x) => { x.finished = true; x.mode = 'desafio'; x.objectives = ['pontual', 'feliz', 'saude']; x.moneyCents = 9000000; x.bills.forEach((b) => { b.paid = true; }); x.job.prod = 100; x.job.stability = 100; Object.assign(x.attrs, { happiness: 100, health: 100, energy: 100, stress: 0 }); },
    pix_ferias: (x) => { for (let d = 1; d <= 22; d++) x.ledger.push({ month: 1, day: d, cents: -100, desc: 'x' }); }, presenca: (x) => { x.stats.invites.accepted = 8; }, extrato: (x) => { x.stats.impulseCents = 30000; },
    economizei: (x) => { x.finished = true; x.stats.invites.refused = 7; x.moneyCents = 100000; x.attrs.social = 20; }, memorias: (x) => { x.finished = true; x.attrs.happiness = 90; x.debts.push({ id: 'x', desc: 'x', cents: 9000000, dailyRate: 0 }); },
    primeiro_oi: (x) => { x.met = { biblio: 2 }; }, rodinha: (x) => { x.met = Object.fromEntries(data.npcs.filter((n) => n.meet).slice(0, 5).map((n) => [n.id, 2])); },
    romantico: (x) => { x.stats.counters.romance = 4; }, func_falido: (x) => { x.finished = true; x.job.prod = 80; x.moneyCents = 100; }, historia: (x) => { x.stats.counters.roles = 12; }, sentiu_tudo: (x) => { x.moods.seen = data.moods.slice(0, 16).map((m) => m.id); },
  };
  for (const id of Object.keys(RULES)) { const x = clone(s); reach[id](x); assert.equal(RULES[id](x), true, id); }
});

test('todos os finais são alcançáveis', () => {
  const base = clone(newGame({ housing: 'pais' }).state);
  base.finished = true;
  base.bills.forEach((b) => { b.paid = true; });
  base.stats.exams = { p1: 7, pi: 7, p2: 7 };
  const cases = {
    mae: (s) => { s.debts.push({ id: 'x', desc: 'x', cents: 900000, dailyRate: 0 }); }, serasa: (s) => { s.stats.lateBills = 4; }, endividado: (s) => { s.debts.push({ id: 'x', desc: 'x', cents: s.moneyCents + 10000, dailyRate: 0 }); }, equilibrio: () => {},
    ceo: (s) => { s.attrs.stress = 80; s.attrs.reputation = 90; s.attrs.knowledge = 80; }, rico: (s) => { s.moneyCents = 900000; s.attrs.happiness = 20; }, roles: (s) => { s.attrs.stress = 80; s.stats.counters.roles = 9; }, adulto: (s) => { s.attrs.stress = 80; }, sobrevivente: (s) => { s.stats.lateBills = 1; },
    memorias: (s) => { s.debts.push({ id: 'x', desc: 'x', cents: 900000, dailyRate: 0 }); s.attrs.happiness = 90; s.stats.counters.roles = 9; }, consumista: (s) => { s.moneyCents = 5000; s.stats.impulseCents = 60000; }, eremita: (s) => { s.moneyCents = 400000; s.attrs.social = 10; s.stats.invites.refused = 5; },
    romance: (s) => { s.stats.counters.romance = 4; s.social.with = 'bia'; s.npcs.bia.affinity = 90; }, firma: (s) => { s.attrs.stress = 80; s.stats.counters.extraHours = 5; }, paz: (s) => { s.attrs.energy = 20; s.moneyCents = 9000; s.attrs.stress = 10; },
  };
  assert.deepEqual(Object.keys(cases).sort(), Object.keys(ENDINGS).sort());
  for (const [id, fn] of Object.entries(cases)) { const s = clone(base); fn(s); assert.equal(endingOf(s), id); }
});

test('salvar, carregar, exportar e importar preservam a partida', () => {
  const g = newGame();
  goToDay(g, 9);
  const saves = new SaveSystem(data, memory());
  saves.save(1, g.state);
  assert.deepEqual(saves.load(1).state, g.state);
  assert.equal(saves.load(2).empty, true);
  const back = saves.importText(saves.exportText(g.state));
  assert.deepEqual(back.state, JSON.parse(JSON.stringify(g.state)));
  saves.remove(1);
  assert.equal(saves.load(1).empty, true);
});

test('save corrompido volta para a cópia de segurança', () => {
  const g = newGame();
  const store = memory();
  const saves = new SaveSystem(data, store);
  saves.save(1, g.state);
  g.perform('mercado');
  saves.save(1, g.state);
  store.setItem('sobrou-mes:slot:1', '{"quebrado');
  const res = saves.load(1);
  assert.equal(res.ok, true);
  assert.equal(res.recovered, true);
  store.setItem('sobrou-mes:slot:1:backup', '???');
  assert.equal(saves.load(1).corrupted, true);
});

test('importação recusa dados inválidos', () => {
  const saves = new SaveSystem(data, memory());
  const bad = (fn) => { const s = clone(newGame().state); fn(s); return saves.importText(JSON.stringify(s)).ok; };
  assert.equal(saves.importText('oi').ok, false);
  assert.equal(saves.importText('null').ok, false);
  assert.equal(bad((s) => { s.moneyCents = 1.5; }), false);
  assert.equal(bad((s) => { s.attrs.energy = 900; }), false);
  assert.equal(bad((s) => { s.version = 99; }), false);
  assert.equal(bad((s) => { s.items = ['iate']; }), false);
  assert.equal(bad((s) => { delete s.npcs.mae; }), false);
  assert.equal(bad((s) => { s.difficulty = 'constructor'; }), false);
  assert.equal(bad((s) => { s.job.scale = '7x0'; }), false);
  assert.equal(bad((s) => { s.wallets.va = -1; }), false);
  assert.equal(bad((s) => { s.market.vacancies = [{ number: 1 }]; }), false);
  assert.equal(bad(() => {}), true);
});

test('o segundo mês mantém dinheiro e cobra as parcelas', () => {
  const g = newGame({ seed: 'dois' });
  g.state.moneyCents = 900000;
  g.buy('poster', 'credit', 5);
  goToDay(g, 31);
  const money = g.state.moneyCents;
  legacyNextMonth(g);
  assert.equal(g.state.month, 2);
  assert.equal(g.state.moneyCents, money);
  goToDay(g, 21);
  assert.ok(g.state.bills.some((b) => b.id === 'fatura-2' && b.cents > 0));
});

test('todo lugar tem pelo menos uma atividade', () => {
  const places = ['quarto', 'banheiro', 'cozinha', 'sala', 'escritorio', 'faculdade', 'academia', 'supermercado', 'shopping', 'barzinho', 'balada', 'ponto', 'praca'];
  for (const p of places) assert.ok(data.activities.some((a) => a.place === p), p);
  for (const a of data.activities) assert.ok(places.includes(a.place), a.id);
});
