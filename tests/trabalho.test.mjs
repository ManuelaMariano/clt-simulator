import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CLT, data, sameNpcs, newGame, clearPending, goToDay, legacyNextMonth } from './util.mjs';
import { absoluteDay, agendaOf, isRemote, isWorkday, scaleWorksOn, shiftPeriods, weekdayOf } from '../js/calendar.js';
import { SAVE_VERSION, buildJob, createBills, jobPressure, neededKnowledge } from '../js/gameState.js';
import { creditSalary, netWorth } from '../js/economy.js';
import * as career from '../js/career.js';
import { eligibleEvents } from '../js/events.js';
import { SaveSystem, migrationKey, validateState } from '../js/saveSystem.js';
import { OBJECTIVES, pickObjectives, scoreOf } from '../js/objectives.js';
import { yearlyStats } from '../js/endings.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const job = (o = {}) => buildJob(data, { ...CLT, ...o });
const worked = (j, from, to) => { const out = []; for (let d = from; d <= to; d++) if (scaleWorksOn(j, d)) out.push(d); return out; };
/** Entra no estado e pula as decisões. Só para testes. */
const live = (o) => { const g = newGame(o); g.state.pending = []; return g; };
const endMonth = (g) => goToDay(g, 31);

// ---------- Escalas
test('5x2 folga sábado e domingo em qualquer mês', () => {
  for (const d of worked(job(), 1, 360)) assert.ok((d - 1) % 7 < 5);
  assert.equal(worked(job(), 1, 28).length, 20);
});

test('5x2 com folgas alternadas trabalha cinco dias por semana e muda as folgas', () => {
  const j = job({ scale: '5x2alt' });
  const offs = new Set();
  for (let w = 0; w < 20; w++) { const days = worked(j, w * 7 + 1, w * 7 + 7); assert.equal(days.length, 5); offs.add([1, 2, 3, 4, 5, 6, 7].filter((k) => !days.includes(w * 7 + k)).join()); }
  assert.ok(offs.size >= 4);
});

test('6x1 tem exatamente uma folga por semana, inclusive na virada do mês', () => {
  for (let offset = 0; offset < 7; offset++) for (let start = 1; start < 60; start++) assert.equal(worked(job({ scale: '6x1', offset }), start, start + 6).length, 6);
});

test('12x36 nunca tem dois dias seguidos nem duas folgas seguidas', () => {
  const j = job({ scale: '12x36' });
  for (let d = 1; d < 200; d++) assert.notEqual(scaleWorksOn(j, d), scaleWorksOn(j, d + 1));
  // O dia 30 e o dia 1 do mês seguinte também se alternam
  assert.notEqual(scaleWorksOn(j, absoluteDay(1, 30)), scaleWorksOn(j, absoluteDay(2, 1)));
});

test('dias de folga escolhidos pelo jogador são respeitados', () => {
  const j = buildJob(data, { ...CLT, scale: 'custom', offDays: [2, 6], free: true });
  for (let d = 1; d < 90; d++) assert.equal(scaleWorksOn(j, d), ![2, 6].includes((d - 1) % 7));
});

test('cada turno ocupa os períodos certos e combinações impossíveis são ajustadas', () => {
  assert.deepEqual(shiftPeriods(job()), [0, 1]);
  assert.deepEqual(shiftPeriods(job({ shift: 'matutino' })), [0]);
  assert.deepEqual(shiftPeriods(job({ shift: 'vespertino' })), [1, 2]);
  assert.deepEqual(shiftPeriods(job({ shift: 'noturno' })), [2]);
  assert.deepEqual(shiftPeriods(job({ scale: 'meio', shift: 'vespertino' })), [1]);
  assert.equal(job({ scale: '12x36', shift: 'vespertino' }).shift, 'comercial');
  assert.equal(job({ scale: 'flex' }).shift, 'flexivel');
  assert.equal(job({ shift: 'flexivel' }).shift, 'comercial');
});

test('todas as combinações de escala, turno e modalidade jogam um mês no piloto automático', () => {
  for (const scale of ['5x2', '5x2alt', '6x1', '12x36', 'meio', 'flex']) for (const shift of Object.keys(data.jobs.shifts)) for (const mode of Object.keys(data.jobs.modes)) {
    const g = newGame({ job: { scale, shift, mode }, seed: `${scale}${shift}${mode}` });
    endMonth(g);
    assert.equal(g.state.finished, true, `${scale} ${shift} ${mode}`);
    if (g.state.job.active && !g.state.job.everFired) assert.ok(g.state.stats.workedDays >= 10, `${scale} ${shift}: ${g.state.stats.workedDays}`);
    assert.ok(g.state.stats.absences <= 2, `${scale} ${shift}: ${g.state.stats.absences} faltas`);
  }
});

test('turno da noite: trabalha à noite e acorda à tarde', () => {
  const g = live({ job: { shift: 'noturno' } });
  assert.equal(g.perform('trabalhar').ok, false);
  g.perform('nada'); clearPending(g); g.perform('nada'); clearPending(g);
  assert.equal(g.state.period, 2);
  assert.equal(g.perform('trabalhar').ok, true);
  clearPending(g);
  assert.equal(g.state.day, 2);
  assert.equal(g.state.period, 1);
  assert.equal(g.state.life.nightWork, 1);
});

test('jornada flexível: trabalha em qualquer período e só falta se o dia acabar', () => {
  const g = live({ job: { scale: 'flex' } });
  g.perform('nada'); clearPending(g);
  assert.equal(g.state.stats.absences, 0);
  assert.equal(g.perform('trabalhar').ok, true);
  const h = live({ job: { scale: 'flex' } });
  while (h.state.day === 1) { h.perform('nada'); clearPending(h); }
  assert.equal(h.state.stats.absences, 1);
});

test('faculdade e trabalho não brigam: a aula muda de turno e a prova libera do expediente', () => {
  for (const shift of ['matutino', 'vespertino', 'comercial', 'noturno']) {
    const g = newGame({ job: { shift }, seed: `prova-${shift}` });
    assert.ok(!shiftPeriods(g.state.job).includes(g.state.study.period), shift);
    endMonth(g);
    assert.equal(Object.keys(g.state.stats.exams).length, 3, shift);
  }
  const g = newGame({ mode: 'realidade', job: { shift: 'vespertino' }, studyPeriod: 2, custom: { moneyCents: 100000, bills: {} } });
  assert.equal(isWorkday(g.state, data, 11), false);
  assert.ok(agendaOf(g.state, data, 11).some((a) => a.type === 'folga'));
});

test('híbrido alterna casa e empresa; home office trabalha no quarto', () => {
  const g = live({ job: { mode: 'hibrido' } });
  assert.deepEqual([1, 2, 3, 4, 5].map((d) => isRemote(g.state, d)), [false, true, false, true, false]);
  const h = live({ job: { mode: 'home' } });
  assert.ok(h.activities('quarto').some((a) => a.act.id === 'trabalhar'));
  assert.ok(!h.activities('escritorio').some((a) => a.act.id === 'trabalhar'));
});

// ---------- Dinheiro e benefícios
test('vale-alimentação paga mercado, mas não paga balada', () => {
  const g = live({ job: { benefits: { va: 50000 } } });
  g.state.moneyCents = 0;
  g.state.card.limitCents = 0;
  assert.equal(g.state.wallets.va, 15000);
  const res = g.perform('mercado');
  assert.equal(res.ok, true);
  assert.equal(res.effects.va, -6900);
  assert.equal(g.state.wallets.va, 8100);
  assert.equal(g.state.moneyCents, 0);
  g.state.period = 2;
  assert.equal(g.perform('balada').ok, false);
  assert.equal(g.perform('delivery').ok, false);
});

test('vale que não cobre tudo completa com dinheiro', () => {
  const g = live({ job: { benefits: { vr: 30000 } } });
  g.state.wallets.vr = 2000;
  const money = g.state.moneyCents;
  assert.equal(g.perform('delivery').ok, true);
  assert.equal(g.state.wallets.vr, 0);
  assert.equal(g.state.moneyCents, money - 2500);
});

test('benefícios entram com o salário, uma vez por mês, e respeitam a produtividade', () => {
  const g = live({ job: { benefits: { va: 40000, vr: 30000, comissao: true, bonus: true, home: 9000 }, mode: 'home' } });
  Object.assign(g.state, { day: 5, wallets: { va: 0, vr: 0 }, moneyCents: 0, ledger: [] });
  g.state.job.prod = 80;
  assert.equal(creditSalary(g.state), true);
  assert.equal(creditSalary(g.state), false);
  assert.deepEqual(g.state.wallets, { va: 40000, vr: 30000 });
  assert.equal(g.state.moneyCents, 250000 + 20000 + 15000 + 9000);
  g.state.salaryMonths = [];
  g.state.job.benefitsCut = true;
  g.state.moneyCents = 0;
  creditSalary(g.state);
  assert.equal(g.state.moneyCents, 250000 + 9000);
});

test('vale-transporte e auxílio academia zeram as contas; home office troca transporte por energia', () => {
  const bills = (o) => Object.fromEntries(createBills(newGame({ job: o }).state, data).map((b) => [b.kind, b.cents]));
  const base = bills({});
  assert.ok(base.transporte > 0 && base.academia > 0);
  assert.equal(bills({ benefits: { vt: true } }).transporte, undefined);
  assert.equal(bills({ benefits: { academia: true } }).academia, undefined);
  const home = bills({ mode: 'home' });
  assert.ok(home.transporte < base.transporte && home.energia > base.energia);
});

test('plano de saúde corta pela metade os gastos médicos', () => {
  const cost = (benefits) => { const g = live({ job: { benefits } }); g.state.pending = [{ id: 'sau_dente' }]; const before = g.state.moneyCents; g.choose(0); return before - g.state.moneyCents; };
  assert.equal(cost({}), 16000);
  assert.equal(cost({ saude: true }), 8000);
});

test('13º, lucros e férias são pagos uma única vez', () => {
  const g = live({ job: { benefits: { plr: true } } });
  Object.assign(g.state, { month: 12, day: 20, moneyCents: 0 });
  Object.assign(g.state.job, { yearMonths: 11, monthsHere: 12, startAbs: 1, prod: 80 });
  career.yearlyPayments(g.state, data);
  assert.equal(g.state.moneyCents, 250000);
  career.yearlyPayments(g.state, data);
  assert.equal(g.state.moneyCents, 250000);
  g.state.day = 5;
  career.yearlyPayments(g.state, data); career.yearlyPayments(g.state, data);
  assert.equal(g.state.moneyCents, 250000 + 100000);
  assert.equal(g.vacation().ok, true);
  assert.equal(g.vacation().ok, false);
  assert.equal(isWorkday(g.state, data, 8), false);
});

test('salário de quem entrou no meio do mês é proporcional', () => {
  const g = live();
  Object.assign(g.state, { month: 2, day: 5, moneyCents: 0 });
  g.state.job.startAbs = absoluteDay(1, 20);
  creditSalary(g.state);
  assert.equal(g.state.moneyCents, Math.round(250000 / 2));
});

test('salário maior exige mais: pressão, conhecimento, desgaste e custo de vida', () => {
  const low = newGame({ job: { salaryCents: 160000 } }), high = newGame({ job: { salaryCents: 700000 } });
  assert.ok(jobPressure(high.state.job, data) > jobPressure(low.state.job, data) + 0.4);
  assert.ok(neededKnowledge(700000) > neededKnowledge(160000) + 60);
  const fx = (g) => g.behaviors()[0].preview;
  assert.ok(fx(high).energy < fx(low).energy && fx(high).stress > fx(low).stress && fx(high).job.prod < fx(low).job.prod);
  const rent = (g) => g.state.bills.find((b) => b.kind === 'aluguel').cents;
  assert.ok(rent(high) > rent(low) * 1.8);
});

// ---------- Expediente
test('os nove comportamentos têm prévia fiel e funcionam', () => {
  assert.equal(data.jobs.behaviors.length, 9);
  for (const b of data.jobs.behaviors) {
    const g = live({ job: { benefits: { vr: 30000 } }, seed: `c-${b.id}` });
    Object.assign(g.state.attrs, { energy: 80, happiness: 50, health: 60, hunger: 60, stress: 40, knowledge: 30, social: 40, reputation: 60 });
    g.state.job.raiseAbs = -99; g.state.job.startAbs = -200;
    const opt = g.behaviors().find((x) => x.id === b.id);
    assert.equal(opt.ok, true, b.id);
    const res = g.perform('trabalhar', { behavior: b.id });
    assert.equal(res.ok, true);
    assert.equal(res.effects.energy, opt.preview.energy, b.id);
    assert.equal(res.effects.moneyCents, opt.preview.moneyCents ?? 0, b.id);
    assert.equal(res.effects.job.prod, opt.preview.job.prod, b.id);
  }
});

test('hora extra no expediente entra no limite semanal de trabalhos extras', () => {
  const g = live();
  g.state.limits.week.extra = data.config.extrasPerWeek;
  assert.equal(g.perform('trabalhar', { behavior: 'extra' }).ok, false);
  assert.equal(g.perform('trabalhar', { behavior: 'normal' }).ok, true);
});

test('aumento tem intervalo mínimo e valor limitado', () => {
  const g = live();
  g.state.job.startAbs = -200;
  g.state.job.prod = 100; g.state.npcs.chefe.affinity = 100; g.state.attrs.reputation = 100;
  g.perform('trabalhar', { behavior: 'aumento' });
  assert.ok(g.state.job.salaryCents >= 250000 && g.state.job.salaryCents <= 270000);
  assert.equal(g.behaviors().find((b) => b.id === 'aumento').ok, false);
});

// ---------- Advertência, demissão e desemprego
test('advertências escalam: verbal, formal com perda de bônus e demissão', () => {
  const g = live({ job: { benefits: { bonus: true } } });
  assert.match(career.addWarning(g.state, data, 'x'), /verbal/);
  assert.equal(g.state.job.benefitsCut, false);
  assert.match(career.addWarning(g.state, data, 'x'), /formal/);
  assert.equal(g.state.job.benefitsCut, true);
  career.addWarning(g.state, data, 'x');
  const money = g.state.moneyCents;
  career.addWarning(g.state, data, 'x');
  assert.equal(g.state.job.active, false);
  assert.equal(g.state.job.kind, 'desempregado');
  assert.ok(g.state.moneyCents > money);
  assert.ok(g.state.pending.some((p) => p.id === 'deu_ruim'));
});

test('três faltas geram advertência', () => {
  const g = live();
  for (let i = 0; i < 3; i++) career.registerAbsence(g.state, data);
  assert.equal(g.state.job.warnings, 1);
});

test('quem encosta por muito tempo acaba demitido; quem trabalha bem, não', () => {
  const run = (work) => { const g = newGame({ seed: 'encosta' }); for (let m = 0; m < 3; m++) { g.set('routine', { work }); endMonth(g); if (m < 2) legacyNextMonth(g); } return g.state.job.everFired; };
  assert.equal(run('minimo'), true);
  assert.equal(run('normal'), false);
});

test('desempregado joga seis meses sem travar, mesmo zerado', () => {
  const g = newGame({ job: { kind: 'desempregado' }, seed: 'sem-emprego' });
  g.state.moneyCents = 0; g.state.card.limitCents = 0; g.state.portions = 0;
  assert.ok(!g.activities().some((a) => ['trabalhar', 'hora_extra', 'cobrir_folga'].includes(a.act.id)));
  assert.equal(g.familyHelp().ok, true);
  assert.equal(g.familyHelp().ok, false);
  for (let m = 0; m < 6; m++) { endMonth(g); assert.equal(g.state.finished, true); if (m < 5) legacyNextMonth(g); }
  assert.ok(g.state.moneyCents >= 0);
});

test('eventos de chefe não aparecem para quem não tem chefe', () => {
  const texts = (o) => { const g = live({ job: o }); return data.events.filter((e) => e.weight > 0).filter((e) => eligibleEvents(g.state, data).includes(e)).map((e) => e.id); };
  const none = texts({ kind: 'desempregado' });
  for (const id of none) { const c = data.events.find((e) => e.id === id).conditions; assert.ok(!c.hasBoss && !c.self && !c.workday && !c.dayOff, id); }
  assert.ok(none.includes('d_curriculo') && !none.includes('trab_conversa') && !none.includes('n_5min'));
  const self = texts({ kind: 'empreendedor' });
  assert.ok(self.includes('s_movimento') && !self.includes('n_bombom') && !self.includes('d_tia'));
  // Todo evento de trabalho diz para quem serve
  for (const e of data.events.filter((x) => x.category === 'trabalho' && x.weight > 0)) assert.ok(['hasBoss', 'self', 'unemployed', 'kind'].some((k) => k in e.conditions), e.id);
  assert.ok(data.events.filter((e) => /^(n|s|d)_/.test(e.id)).length >= 40);
});

test('evento da folga só cai na folga', () => {
  const g = live();
  const has = () => eligibleEvents(g.state, data).some((e) => e.id === 'n_folga');
  assert.equal(has(), false);
  g.state.day = 6;
  assert.equal(weekdayOf(1, 6), 5);
  assert.equal(has(), true);
});

// ---------- Promoções
test('promoção considera sete critérios e pode ser recusada', () => {
  const g = live();
  const ready = (s) => { Object.assign(s.job, { prod: 90, team: 70, startAbs: -300, absences: 0 }); s.xp = 5000; Object.assign(s.attrs, { knowledge: 90, reputation: 90 }); };
  assert.equal(career.checkPromotion(g.state, data), false);
  ready(g.state);
  assert.equal(career.promotionNeeds(g.state, data).filter((n) => !n.ok).length, 0);
  for (const [k, v] of [['prod', 10], ['team', 10], ['absences', 5], ['warnings', 2], ['startAbs', 1]]) { const s = structuredClone(g.state); s.job[k] = v; assert.equal(career.checkPromotion(s, data), false, k); }
  career.checkPromotion(g.state, data);
  assert.equal(g.state.pending[0].work, 'promocao');
  const h = structuredClone(g.state);
  const { level, salaryCents } = g.state.job;
  g.choose(1);
  assert.equal(g.state.job.level, level);
  assert.equal(career.checkPromotion(g.state, data), false);
  g.state = h;
  g.choose(0);
  assert.equal(g.state.job.level, level + 1);
  assert.ok(g.state.job.salaryCents > salaryCents);
});

test('a carreira tem dez níveis e o estágio pode virar CLT', () => {
  assert.equal(data.jobs.levels.length, 10);
  const g = live({ job: { kind: 'estagio', salaryCents: 140000, scale: 'meio', shift: 'vespertino' } });
  Object.assign(g.state.job, { prod: 90, team: 70, startAbs: -300 });
  g.state.xp = 500; Object.assign(g.state.attrs, { knowledge: 60, reputation: 90 });
  career.checkPromotion(g.state, data);
  assert.equal(g.state.pending[0].work, 'efetivacao');
  g.choose(0);
  assert.equal(g.state.job.kind, 'clt');
  assert.equal(validateState(JSON.parse(JSON.stringify(g.state)), data).length, 0);
});

test('conta própria sobe de fase sem hierarquia corporativa', () => {
  const g = live({ job: { kind: 'freelancer' } });
  g.state.xp = 100; g.state.self.clients = 90;
  g.perform('projeto');
  assert.equal(g.state.self.level, 1);
  assert.equal(career.rankName(g.state, data), 'Carteira formada');
  assert.equal(career.promotionNeeds(g.state, data).length, 0);
});

// ---------- Vagas e entrevistas
test('vagas são variadas, válidas e se renovam toda semana', () => {
  const g = newGame({ seed: 'vagas' });
  const seen = { scale: new Set(), mode: new Set(), shift: new Set() };
  const numbers = new Set();
  for (let i = 0; i < 40; i++) for (const v of career.generateVacancies(g.state, data)) {
    assert.ok(v.job.salaryCents > 0 && Number.isInteger(v.job.salaryCents) && v.minKnowledge >= 0);
    assert.ok(!numbers.has(v.number)); numbers.add(v.number);
    for (const k of Object.keys(seen)) seen[k].add(v.job[k]);
  }
  assert.ok(seen.scale.size >= 5 && seen.mode.size === 3 && seen.shift.size >= 4);
  const first = g.state.market.vacancies.map((v) => v.number).join();
  goToDay(g, 8);
  assert.notEqual(g.state.market.vacancies.map((v) => v.number).join(), first);
});

/** Candidata-se até chegar à etapa desejada. */
function reach(status, o = {}) {
  for (let i = 0; i < 60; i++) {
    const g = live({ ...o, seed: `processo-${i}` });
    Object.assign(g.state.attrs, { knowledge: 90, reputation: 90 });
    g.state.xp = 3000;
    g.apply(g.state.market.vacancies[0].number);
    const app = () => g.state.market.applications[0];
    for (let k = 0; k < 14; k++) {
      if (!app()) break;
      if (app().status === status) return { g, app };
      if (app().status === 'entrevista') { clearPending(g); if (g.state.summary) g.clearSummary(); g.state.attrs.energy = 90; g.interview(app().id); while (g.state.market.interview) { const q = data.interviews.find((x) => x.id === g.state.market.interview.questions[g.state.market.interview.index]); g.answer(q.options.reduce((b, x, n) => (x.score > q.options[b].score ? n : b), 0)); } continue; }
      if (g.state.summary) g.clearSummary();
      clearPending(g); g.autoDay();
    }
  }
  throw new Error(`Nunca chegou a ${status}`);
}

test('candidatura não responde na hora', () => {
  const g = live();
  const number = g.state.market.vacancies[0].number;
  assert.equal(g.apply(number).ok, true);
  assert.equal(g.apply(number).ok, false);
  const [app] = g.state.market.applications;
  assert.equal(app.status, 'enviada');
  assert.ok(app.on > absoluteDay(g.state.month, g.state.day));
});

test('entrevista: quatro perguntas, respostas influenciam e o resultado demora', () => {
  assert.ok(data.interviews.length >= 20);
  for (const q of data.interviews) assert.ok(q.options.length >= 4 && new Set(q.options.map((o) => o.score)).size > 1, q.id);
  const { g, app } = reach('entrevista');
  clearPending(g); if (g.state.summary) g.clearSummary();
  const start = structuredClone(g.state);
  const run = (best) => {
    g.state = structuredClone(start);
    g.state.attrs.energy = 90;
    assert.equal(g.interview(app().id).ok, true);
    let n = 0;
    while (g.state.market.interview) { const q = data.interviews.find((x) => x.id === g.state.market.interview.questions[g.state.market.interview.index]); const pick = q.options.reduce((b, x, i) => ((best ? x.score > q.options[b].score : x.score < q.options[b].score) ? i : b), 0); assert.equal(g.answer(pick).ok, true); n++; }
    assert.equal(n, 4);
    const a = g.state.market.applications.find((x) => x.id === app().id) ?? g.state.market.applications[0];
    return a.chance;
  };
  assert.ok(run(true) > run(false) + 0.2);
  assert.equal(g.state.market.applications[0].status, 'resultado');
});

test('personalidade e respostas anteriores mudam a pontuação', () => {
  const score = (personality, picks) => {
    const g = live({ personality });
    const vacancy = g.state.market.vacancies[0]; vacancy.job.env = 1;
    g.state.market.applications = [{ id: 'a', vacancy, status: 'entrevista', until: 99, points: 0, negotiated: false }];
    g.state.market.interview = { app: 'a', questions: ['livre', 'motiva', 'excel', 'animal'], index: 0, points: 0, tones: [], reply: '' };
    for (const p of picks) g.answer(p);
    return g.state.market.interview?.points ?? g.state.market.applications[0].points;
  };
  assert.ok(score('estudioso', [0]) > score('sortudo', [0]));
  // A segunda piada vale menos que a primeira
  assert.equal(score('sortudo', [1, 1]) - score('sortudo', [1]), -1);
});

test('proposta: negociar uma vez, recusar ou aceitar e começar no dia seguinte', () => {
  const { g, app } = reach('proposta');
  const base = structuredClone(g.state);
  const id = app().id;
  g.negotiate(id);
  assert.equal(g.negotiate(id).ok, false);
  g.state = structuredClone(base);
  assert.equal(g.refuseOffer(id).ok, true);
  assert.equal(g.acceptOffer(id).ok, false);
  g.state = structuredClone(base);
  const offer = app().vacancy.job;
  assert.equal(g.acceptOffer(id).ok, true);
  assert.equal(g.state.job.salaryCents, offer.salaryCents);
  assert.equal(g.state.job.startAbs, absoluteDay(g.state.month, g.state.day) + 1);
  assert.equal(isWorkday(g.state, data), false);
  assert.equal(g.acceptOffer(id).ok, false);
  assert.ok(g.state.unlocked.includes('contratado'));
});

test('volta por cima depois da demissão e saída da 6x1', () => {
  const { g, app } = reach('proposta', { job: { scale: '6x1' } });
  app().vacancy.job.scale = '5x2';
  career.fire(g.state, data);
  g.state.pending = [];
  g.acceptOffer(app().id);
  assert.ok(g.state.unlocked.includes('recomeco') && g.state.unlocked.includes('inimigo61') && g.state.unlocked.includes('demitido'));
});

test('trocar de emprego não multiplica salário no mesmo mês', () => {
  const { g, app } = reach('proposta');
  g.acceptOffer(app().id);
  g.state.salaryMonths = [g.state.month];
  assert.equal(creditSalary(g.state), false);
  const h = live();
  assert.equal(h.resign().ok, true);
  assert.equal(h.resign().ok, false);
  assert.equal(h.startSelf('autonomo').ok, true);
  const rich = h.state.moneyCents >= 100000;
  assert.equal(h.startSelf('empreendedor').ok, rich);
});

test('conta própria: limite semanal, estoque e ganho dentro da faixa prometida', () => {
  for (const [kind, act] of [['freelancer', 'projeto'], ['autonomo', 'atender'], ['empreendedor', 'abrir']]) {
    const g = live({ job: { kind }, seed: kind });
    let n = 0;
    while (g.state.day <= 7) {
      clearPending(g); if (g.state.summary) g.clearSummary();
      if (g.state.day > 7) break;
      Object.assign(g.state.attrs, { energy: 100, health: 100 }); g.state.self.stock = 3;
      const row = g.activities().find((a) => a.act.id === act);
      if (row.ok) { const res = g.perform(act); n++; assert.ok(res.effects.moneyCents >= row.effects.range[0] && res.effects.moneyCents <= row.effects.range[1]); } else g.perform('nada');
      if (g.state.finished) break;
    }
    assert.equal(n, data.jobs.kinds[kind].weekLimit, kind);
  }
  const g = live({ job: { kind: 'empreendedor' } });
  g.state.self.stock = 0;
  assert.equal(g.perform('abrir').ok, false);
  assert.equal(g.perform('repor').ok, true);
  assert.equal(g.state.self.stock, 3);
});

// ---------- Modos
test('modo desafio tem três objetivos, nota e vira Vida Adulta ao continuar', () => {
  const g = newGame({ mode: 'desafio', seed: 'desafio' });
  assert.equal(g.state.objectives.length, 3);
  assert.deepEqual(pickObjectives(g.state), g.state.objectives);
  endMonth(g);
  const score = scoreOf(g.state);
  assert.ok(score.total >= 0 && score.total <= 1000 && 'SABCD'.includes(score.rank));
  assert.equal(g.retrospective().score.total, score.total);
  legacyNextMonth(g);
  assert.equal(g.state.mode, 'vida');
  assert.equal(newGame({ mode: 'desafio', job: { kind: 'desempregado' } }).state.objectives[0], 'emprego');
  assert.ok(Object.keys(OBJECTIVES).length > 10);
});

test('Vida Adulta: 13 meses preservam emprego e somam estatísticas anuais', () => {
  const g = newGame({ seed: 'ano' });
  for (let m = 1; m <= 13; m++) { endMonth(g); assert.equal(g.state.months.length, m); if (m < 13) { const { npcs, reserveCents, items } = g.state; legacyNextMonth(g); assert.deepEqual(g.state.npcs, npcs); assert.equal(g.state.reserveCents, reserveCents); assert.deepEqual(g.state.items, items); } }
  const years = yearlyStats(g.state.months);
  assert.deepEqual(years.map((y) => y.months), [12, 1]);
  assert.equal(years[0].incomeCents, g.state.months.slice(0, 12).reduce((t, m) => t + m.incomeCents, 0));
  if (!g.state.job.everFired) assert.equal(g.state.ledger.filter((l) => l.desc === 'Décimo terceiro').length, 1);
  assert.equal(g.state.ledger.filter((l) => l.desc === 'Salário' && l.month === 6).length <= 1, true);
});

test('compras de vida adulta ficam fora do desafio e mudam as contas', () => {
  const g = newGame({ mode: 'desafio' });
  g.state.moneyCents = 9000000;
  assert.equal(g.buy('moto', 'debit').ok, false);
  g.state.mode = 'vida';
  assert.equal(g.buy('moto', 'debit').ok, true);
  g.state.items = ['moto', 'apartamento'];
  const bills = createBills(g.state, data);
  assert.equal(bills.find((b) => b.kind === 'aluguel').name, 'Prestação do apartamento');
  assert.equal(bills.find((b) => b.kind === 'transporte').name, 'Combustível e manutenção');
});

test('Minha realidade usa exatamente o que foi configurado', () => {
  const g = newGame({ mode: 'realidade', age: 22, study: false, gym: false, job: { title: 'Astronauta', salaryCents: 333300, scale: 'custom', offDays: [0], shift: 'vespertino', benefits: { va: 12300 } }, custom: { moneyCents: 12345, cardLimitCents: 77700, debtCents: 50000, transport: 'ape', relationship: true, bills: { aluguel: 60100, agua: 0, energia: 10000, internet: 8000, celular: 3000, transporte: 0, outras: 9900 } } });
  const s = g.state;
  assert.equal(s.moneyCents, 12345);
  assert.equal(s.card.limitCents, 77700);
  assert.equal(s.job.salaryCents, 333300);
  assert.equal(career.jobTitle(s, data).startsWith('Astronauta'), true);
  assert.deepEqual(s.bills.map((b) => [b.kind, b.cents]), [['aluguel', 60100], ['energia', 10000], ['internet', 8000], ['celular', 3000], ['outras', 9900]]);
  assert.ok(s.flags.includes('namoro') && s.debts[0].cents === 50000);
  assert.equal(isWorkday(s, data, 1), false);
  assert.equal(isWorkday(s, data, 7), true);
  assert.ok(!g.activities().some((a) => a.act.id === 'aula'));
  endMonth(g);
  assert.deepEqual(g.state.stats.exams, {});
});

test('um ano no automático não gera dinheiro infinito', () => {
  for (const kind of ['freelancer', 'autonomo', 'empreendedor', 'desempregado']) {
    const g = newGame({ job: { kind }, seed: `rico-${kind}` });
    g.set('routine', { night: 'freela' });
    for (let m = 0; m < 12; m++) { endMonth(g); assert.ok(g.state.stats.incomeCents < 1200000, `${kind}: ${g.state.stats.incomeCents}`); if (m < 11) legacyNextMonth(g); }
  }
});

test('automático de vários dias para na primeira decisão', () => {
  const g = live({ seed: 'dias' });
  const res = g.autoDays(30);
  assert.equal(res.ok, true);
  assert.ok(g.state.pending.length > 0 || g.state.finished);
});

// ---------- Migração
const oldSaves = fs.readdirSync(new URL('./saves-v1/', import.meta.url)).map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(new URL(`./saves-v1/${f}`, import.meta.url), 'utf8'))]);

test('partidas reais da versão 1 migram sem perder nada', () => {
  assert.ok(oldSaves.length >= 11);
  for (const [name, file] of oldSaves) {
    const old = file.state;
    const store = memory();
    store.setItem('sobrou-mes:slot:1', JSON.stringify(old));
    const res = new SaveSystem(data, store).load(1);
    assert.equal(res.ok, true, name);
    assert.equal(res.migrated, true);
    const s = res.state;
    assert.equal(s.version, SAVE_VERSION);
    for (const k of ['name', 'seed', 'rng', 'month', 'day', 'period', 'moneyCents', 'reserveCents', 'xp', 'personality', 'difficulty', 'housing']) assert.deepEqual(s[k], old[k], `${name}: ${k}`);
    for (const k of ['attrs', 'items', 'bills', 'debts', 'card', 'ledger', 'npcs', 'unlocked', 'look', 'chat', 'purchases', 'deliveries', 'history', 'salaryMonths']) assert.deepEqual(k === 'npcs' ? sameNpcs(s, old) : s[k], old[k], `${name}: ${k}`);
    if (old.job.active) assert.equal(s.job.salaryCents, old.job.id === 'freelancer' ? 0 : old.job.salaryCents, name);
    assert.equal(s.pending.length, old.pending.length);
    // A cópia de segurança é idêntica ao original
    assert.equal(store.getItem(migrationKey(1, 1)), JSON.stringify(old));
    // E a partida continua até o fim
    const { Game } = GameModule;
    const g = new Game(data, s);
    if (g.state.finished) legacyNextMonth(g);
    endMonth(g);
    assert.equal(g.state.finished, true, name);
    assert.deepEqual(validateState(JSON.parse(JSON.stringify(g.state)), data), [], name);
  }
});
const GameModule = await import('../js/gameEngine.js');

test('cada profissão antiga vira condições equivalentes', () => {
  const saves = new SaveSystem(data, memory());
  const got = Object.fromEntries(oldSaves.map(([n, f]) => [n, saves.importText(JSON.stringify(f)).state]));
  assert.deepEqual([got.estagiario.job.kind, got.estagiario.job.scale, got.estagiario.job.shift], ['estagio', 'meio', 'vespertino']);
  assert.deepEqual([got.atendente.job.kind, got.atendente.job.scale], ['clt', '6x1']);
  assert.deepEqual([got.ecommerce.job.scale, got.ecommerce.job.shift, got.ecommerce.job.title], ['5x2', 'comercial', 'Analista de e-commerce']);
  assert.equal(got.freelancer.job.kind, 'freelancer');
  assert.equal(got.demitida.job.active, false);
  assert.equal(got['segundo-mes'].mode, 'vida');
  assert.deepEqual(got['evento-pendente'].pending.map((p) => p.id), ['trab_sexta', 'trab_elogio']);
  assert.ok(got['evento-pendente'].flags.includes('promovido'));
  assert.equal(got['evento-pendente'].eventDays.trab_100, 3);
});

test('save novo é exportado e importado sem mudanças, com entrevista em andamento', () => {
  const { g, app } = reach('entrevista');
  clearPending(g); if (g.state.summary) g.clearSummary(); g.state.attrs.energy = 90;
  g.interview(app().id);
  const saves = new SaveSystem(data, memory());
  const back = saves.importText(saves.exportText(g.state));
  assert.equal(back.ok, true);
  assert.equal(back.migrated, false);
  assert.deepEqual(back.state, JSON.parse(JSON.stringify(g.state)));
});

test('patrimônio nunca nasce do nada ao trocar de situação', () => {
  const g = live();
  const before = netWorth(g.state);
  g.resign();
  assert.ok(netWorth(g.state) - before <= 30000);
});
