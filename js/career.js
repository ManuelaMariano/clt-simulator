/** Vida profissional: expediente, advertências, promoções, demissão, vagas, entrevistas e trabalho por conta própria. */
import { absoluteDay, hasBoss, isSelf, isWorkday, monthOfYear, shiftClock, shiftPeriods, weekdayOf } from './calendar.js';
import { random, randomInt, weightedPick } from './rng.js';
import { buildJob, clamp, jobPressure, kindOf, neededKnowledge, studyPeriodFor, updateAttributes, updateJob } from './gameState.js';
import { addNpcHistory, applyEffects, count, resolveEffects } from './effects.js';
import { creditOnce, pay, receive } from './economy.js';
import { queueEvent } from './events.js';
import { extraLimit, markExtra } from './activities.js';
import { startMood } from './moods.js';
import { knows } from './study.js';
import { companyId, companyOf } from './company.js';
import { inflation } from './inflation.js';
/** Dias até o corpo pedir socorro de novo no Modo Vida. */
export const BURNOUT_GAP = 45;

const today = (s) => absoluteDay(s.month, s.day);
const fail = (reason) => ({ ok: false, reason });
const notify = (s, text) => s.notifications.push({ text, app: 'trampos', day: s.day });
const round = (cents) => Math.round(cents / 1000) * 1000;

export function jobTitle(state, data) {
  const { job } = state;
  if (!job.active) return job.title ? `${job.title}, em busca de vaga` : 'Em busca de recolocação';
  if (isSelf(state)) return job.title || kindOf(state, data).name;
  const level = job.kind === 'clt' ? data.jobs.levels[job.level] : kindOf(state, data).name;
  return job.title ? `${job.title} (${level})` : level;
}
/** Posição na trilha: corporativa ou a de quem trabalha por conta própria. */
export const rankName = (state, data) => (isSelf(state) ? kindOf(state, data).ladder[state.self.level] : jobTitle(state, data));
export const tenureDays = (state) => (state.job.active ? Math.max(0, today(state) - state.job.startAbs) : 0);

/** Resumo de um contrato em texto, igual na criação, nas vagas e no emprego atual. */
/** Horário mostrado ao jogador: meio período tem 4 horas e a 12x36, 12. */
export function shiftHours(job, data) {
  const clock = shiftClock(job);
  return clock ? clock.map((m) => `${(m / 60) % 24}h`).join(' às ') : data.jobs.shifts[job.shift].hours;
}

export function describeJob(job, data) {
  const { scales, shifts, modes, kinds } = data.jobs;
  if (kinds[job.kind]?.self || job.kind === 'desempregado') return kinds[job.kind].name;
  return `${kinds[job.kind].name} · ${scales[job.scale].short} · ${shifts[job.shift].name} (${shiftHours(job, data)}) · ${modes[job.mode].name}${companyId(job) === 'comum' ? '' : ` · ${companyOf(job).name}`}`;
}

// ---------- Advertências e saída
export function addWarning(s, data, reason) {
  if (!hasBoss(s)) return null;
  s.job.warnings += 1;
  count(s, 'warnings');
  updateJob(s, { stability: -12, satisfaction: -4 });
  addNpcHistory(s, 'chefe', -5, 'Te deu uma advertência');
  const kind = s.job.warnings === 1 ? 'verbal' : 'formal';
  if (s.job.warnings >= 2) s.job.benefitsCut = true;
  const text = `Advertência ${kind}: ${reason}${s.job.warnings === 2 ? ' Bônus e comissão suspensos.' : ''}`;
  notify(s, text);
  if (s.job.warnings >= 4) fire(s, data);
  return text;
}

function leaveJob(s) {
  const { everFired, was61, title } = s.job;
  s.job = { ...buildJob({ jobs: { kinds: { desempregado: {} } } }, { kind: 'desempregado', title }), everFired, was61 };
}

export const severanceCents = (s) => round(s.job.salaryCents * Math.min(1, 0.12 + s.job.monthsHere * 0.07));

export function fire(s, data) {
  if (!hasBoss(s)) return false;
  receive(s, severanceCents(s), 'Rescisão (valor fictício)', 'extra');
  s.job.everFired = true;
  leaveJob(s);
  s.flags = s.flags.filter((f) => f !== 'recolocado');
  s.market.vacancies = generateVacancies(s, data);
  queueEvent(s, 'deu_ruim', { counts: false });
  return true;
}

export function resign(s, data) {
  if (!s.job.active) return fail('Você não tem trabalho para largar.');
  const boss = hasBoss(s);
  const cents = boss ? round(s.job.salaryCents * 0.12) : 0;
  if (cents) receive(s, cents, 'Acerto da saída (valor fictício)', 'extra');
  leaveJob(s);
  if (!s.market.vacancies.length) s.market.vacancies = generateVacancies(s, data);
  updateAttributes(s, { stress: -10, happiness: 5 });
  return { ok: true, text: boss ? 'Você pediu demissão. O ar ficou mais leve. O bolso também.' : 'Você encerrou as atividades por conta própria.' };
}

export function registerAbsence(s, data) {
  s.stats.absences += 1;
  s.job.absences += 1;
  s.job.streak = 0;
  updateAttributes(s, { reputation: -Math.round(8 * data.config.difficulties[s.difficulty].pressure) });
  updateJob(s, { stability: -7, prod: -5 });
  pay(s, Math.round(s.job.salaryCents / 30), { desc: 'Desconto por falta', category: 'faltas', forced: true, method: 'debit' }, data.config);
  if (s.job.absences % 3 === 0) addWarning(s, data, 'três faltas.');
}

/** Consequências que mexem no contrato, vindas de qualquer evento, conversa ou expediente. */
export function settleEffects(s, data, fx) {
  for (let i = 0; i < (fx.warning ?? 0); i++) addWarning(s, data, 'o RH ficou sabendo.');
  if (fx.offer) {
    const vacancy = makeVacancy(s, data, { better: true });
    s.market.applications.push({ id: `convite-${today(s)}`, vacancy, status: 'proposta', until: today(s) + 4, points: 4, negotiated: false });
    notify(s, 'Uma empresa mandou uma proposta para você.');
  }
}

// ---------- Fim de expediente e de dia
/** Risco e pedido de aumento do comportamento escolhido. Devolve o texto do que aconteceu. */
export function resolveBehavior(s, data, behavior, share = 1) {
  if (behavior.raise) return askRaise(s, data);
  if (!behavior.risk || random(s) >= behavior.risk.chance * share * data.config.difficulties[s.difficulty].pressure) return null;
  const fx = resolveEffects(s, data, behavior.risk.effects);
  applyEffects(s, data, fx, { desc: behavior.name });
  settleEffects(s, data, fx);
  return { text: behavior.risk.text, bad: true };
}

function askRaise(s, data) {
  const { job } = s;
  job.raiseAbs = today(s);
  const chance = clamp(0.05 + (job.prod - 50) / 130 + (s.npcs.chefe.affinity - 50) / 160 + (s.attrs.reputation - 50) / 200 + job.monthsHere * 0.03 - job.warnings * 0.12 + (s.flags.includes('feedback') ? 0.1 : 0), 0.04, 0.8);
  if (random(s) < chance) {
    const pct = randomInt(s, 3, 8);
    job.salaryCents = round(job.salaryCents * (1 + pct / 100));
    updateJob(s, { satisfaction: 12 });
    updateAttributes(s, { happiness: 12 });
    return { text: `Seu chefe suspirou e disse sim: aumento de ${pct}%.` };
  }
  updateJob(s, { satisfaction: -7 });
  updateAttributes(s, { happiness: -5 });
  return { text: '"O momento não é bom para a empresa." O carro novo dele discorda.', bad: true };
}

/** Uma vez por dia: o tempo ajusta estabilidade, esgotamento e satisfação. */
export function dailyJob(s, data, worked) {
  if (!hasBoss(s)) return;
  const { job } = s;
  const target = clamp(14 + job.prod * 0.55 - (job.prod < 25 ? 18 : 0) + s.npcs.chefe.affinity * 0.18 + s.attrs.reputation * 0.2 + Math.min(12, job.monthsHere * 3) - job.warnings * 12 - (job.env - 1) * 3, 0, 100);
  updateJob(s, { stability: Math.sign(target - job.stability) * Math.min(6, Math.abs(target - job.stability)), burnout: worked ? 0 : -5, satisfaction: worked ? 0 : 1 });
  if (worked && job.prod < 25 && random(s) < 0.14) addWarning(s, data, 'produtividade baixa.');
  if (!hasBoss(s)) return;
  if (job.satisfaction < 25) updateAttributes(s, { happiness: -2 });
  if (job.burnout >= 90) { updateAttributes(s, { stress: 12 }); job.burnout = 55; const last = s.eventDays.burnout; if (!s.vida.on || last === undefined || absoluteDay(s.month, s.day) - last >= BURNOUT_GAP) queueEvent(s, 'burnout', { counts: false }); }
}

export function checkFiring(s, data) {
  if (!hasBoss(s) || s.pending.length) return false;
  const risk = Math.max(s.job.stability < 15 ? 0.25 : 0, s.attrs.reputation < 15 ? 0.35 : 0);
  return risk > 0 && random(s) < risk && fire(s, data);
}

// ---------- Promoções
/** Tudo o que falta para a próxima promoção. Lista vazia quer dizer que ela pode chegar. */
export function promotionNeeds(s, data) {
  const { job } = s;
  if (!hasBoss(s)) return [];
  if (job.kind === 'clt' && job.level >= 9) return [{ text: 'Você já está no topo', ok: false }];
  const next = job.kind === 'clt' ? job.level + 1 : 1;
  const need = (text, ok) => ({ text, ok }), know = Math.max(5, next * 9 - (knows(s, 'lideranca') ? 6 : 0));
  const xp = job.kind === 'clt' ? data.jobs.levelXp[next] : 90;
  // No primeiro mês a subida é rápida. Depois, cada degrau pede meses de casa, senão a carreira acabaria em um semestre
  const days = job.kind !== 'clt' ? 45 : s.vida.on ? 75 + job.level * 30 : 28 + job.level * 12;
  const waited = today(s) - Math.max(s.job.startAbs, job.promotedAbs);
  return [
    need(`Experiência ${xp}`, s.xp >= xp), need(`Conhecimento ${know}`, s.attrs.knowledge >= know), need(`Reputação ${54 + next * 2}`, s.attrs.reputation >= 54 + next * 2),
    need('Produtividade 65', job.prod >= 65), need(`${days} dias no cargo`, waited >= days), need('Até 2 faltas', job.absences <= 2), need('Relação 40 com os colegas', job.team >= 40),
    need('Sem advertência formal', job.warnings < 2),
  ];
}

export function checkPromotion(s, data) {
  if (!hasBoss(s) || s.pending.some((p) => p.work) || today(s) - s.job.refusedAbs < 30) return false;
  if (promotionNeeds(s, data).some((n) => !n.ok)) return false;
  const up = s.job.kind === 'clt';
  const salaryCents = up ? round(s.job.salaryCents * (1.11 + s.job.growth * 0.03)) : Math.max(180000, round(s.job.salaryCents * 1.35));
  s.pending.push({ work: up ? 'promocao' : 'efetivacao', salaryCents });
  return true;
}

export function promotionEvent(s, data, head) {
  const up = head.work === 'promocao';
  const money = (head.salaryCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return {
    id: head.work, category: 'trabalho', tone: 'positive', title: up ? `Promoção para ${data.jobs.levels[s.job.level + 1]}` : 'Querem te efetivar!',
    description: up ? `"A gente vem observando seu trabalho." Salário de ${money}, mais cobrança e um crachá igual ao anterior.` : `Contrato CLT, 5x2 em horário comercial, por ${money}. Acabou a desculpa de "sou só estagiário(a)".`,
    choices: [
      { text: 'Aceitar com um grito interno', effects: { happiness: 18, stress: 4, reputation: 3, job: { satisfaction: 14, stability: 8 } }, result: up ? 'Cargo novo. O salário maior entra no próximo pagamento.' : 'Agora é oficial. Seu crachá tem até foto.' },
      { text: 'Recusar: estou bem assim', effects: { happiness: 3, stress: -5, affinity: { chefe: -4 }, job: { satisfaction: 3, stability: -3 } }, result: '"Respeito sua decisão." A sobrancelha dele, não.' },
    ],
  };
}

export function applyPromotion(s, data, head, accepted) {
  if (!accepted) { s.job.refusedAbs = today(s); return; }
  if (head.work === 'promocao') { s.job.level += 1; s.job.salaryCents = head.salaryCents; }
  else {
    const old = s.job;
    s.job = { ...buildJob(data, { kind: 'clt', salaryCents: head.salaryCents, scale: '5x2', shift: 'comercial', mode: old.mode, benefits: { ...old.benefits, vt: true }, title: old.title, level: 1 }, old), startAbs: old.startAbs, monthsHere: old.monthsHere, yearMonths: old.yearMonths, prod: old.prod, satisfaction: old.satisfaction, stability: old.stability, burnout: old.burnout, team: old.team };
    s.job.startAbs = Math.min(old.startAbs, today(s));
    s.xp = Math.max(s.xp, data.jobs.levelXp[1]);
    fixStudy(s);
  }
  s.job.promotedAbs = today(s);
  startMood(s, 'realizado');
  count(s, 'promotions');
  if (!s.flags.includes('promovido')) s.flags.push('promovido');
}

/** Faculdade e emprego nunca ocupam o mesmo período. */
function fixStudy(s) {
  if (!s.study.active || !hasBoss(s)) return;
  const asleep = s.job.shift === 'noturno' && s.study.period === 0;
  if (!asleep && !shiftPeriods(s.job).includes(s.study.period)) return;
  s.study.period = studyPeriodFor(s.job);
  notify(s, 'A faculdade te encaixou em outro turno por causa do trabalho.');
}

// ---------- Vagas
const LEVEL_PAY = [135000, 175000, 225000, 310000, 420000, 560000, 740000, 950000, 1250000, 1650000];

export function makeVacancy(s, data, { better = false } = {}) {
  const { jobs } = data;
  const mine = Math.max(0, jobs.levelXp.findLastIndex((x) => s.xp >= x));
  // No Modo Vida a experiência sozinha não basta: o mercado paga no máximo um cargo acima do maior que você já teve
  const level = clamp(mine + (better ? randomInt(s, 0, 1) : randomInt(s, -1, 2)), 0, s.vida.on ? Math.min(9, Math.max(1, s.vida.peak) + 1) : 9);
  const small = !better && level === 0 && random(s) < 0.4 ? (random(s) < 0.5 ? 'estagio' : 'aprendiz') : 'clt';
  const kind = jobs.kinds[small];
  const scale = small !== 'clt' ? 'meio' : weightedPick(s, [['5x2', 9], ['5x2alt', 4], ['6x1', 6], ['12x36', 3], ['meio', 2], ['flex', 2]].map(([id, weight]) => ({ id, weight }))).id;
  const shift = weightedPick(s, [['comercial', 8], ['matutino', 2], ['vespertino', 3], ['noturno', 3]].map(([id, weight]) => ({ id, weight }))).id;
  const mode = weightedPick(s, [['presencial', 7], ['hibrido', 3], ['home', 2]].map(([id, weight]) => ({ id, weight }))).id;
  const env = weightedPick(s, [2, 5, 3, 1].map((weight, id) => ({ id, weight }))).id;
  // Condições piores pagam um pouco mais
  const premium = 1 + (scale === '6x1' ? 0.06 : scale === '12x36' ? 0.04 : scale === 'meio' ? -0.35 : 0) + (shift === 'noturno' ? 0.12 : 0) + (mode === 'home' ? -0.06 : 0) + (env - 1) * 0.06;
  let cents = LEVEL_PAY[level] * inflation(s.month) * premium * (0.9 + random(s) * 0.25);
  if (small !== 'clt') cents = kind.salaryCents * (0.9 + random(s) * 0.3);
  if (better && hasBoss(s)) cents = Math.max(cents, s.job.salaryCents * (1.06 + random(s) * 0.14));
  const benefits = {};
  for (const [id, chance] of Object.entries({ va: 0.55, vr: 0.5, vt: 0.75, saude: 0.35, academia: 0.12, home: 0.5, plr: 0.2, comissao: 0.15, bonus: 0.25 }))
    if (random(s) < chance) benefits[id] = data.jobs.benefits[id].cents ? Math.round((data.jobs.benefits[id].cents * (0.7 + random(s) * 0.8)) / 1000) * 1000 : true;
  s.market.number += 1;
  const job = buildJob(data, { kind: small, salaryCents: round(cents), scale, shift, mode, benefits, env, growth: randomInt(s, 0, 2), offset: randomInt(s, 0, 6), level: small === 'clt' ? level : 0, number: s.market.number, title: s.job.title });
  return { number: s.market.number, job, minKnowledge: Math.round(neededKnowledge(job.salaryCents) * (0.65 + random(s) * 0.35)), minXp: small === 'clt' ? Math.round(jobs.levelXp[level] * 0.7) : 0 };
}
export const generateVacancies = (s, data) => Array.from({ length: 6 }, (_, i) => makeVacancy(s, data, { better: i === 5 && random(s) < 0.3 }));

export function interviewChance(s, v) {
  return clamp(0.46 + Math.min(0.25, (s.attrs.knowledge - v.minKnowledge) / 90) + Math.min(0.15, (s.xp - v.minXp) / 500) + (s.attrs.reputation - 50) / 200 + (s.flags.includes('indicada') ? 0.15 : 0) + (s.flags.includes('curriculo') ? 0.08 : 0) + (knows(s, 'ingles') ? 0.06 : 0), 0.06, 0.95);
}
const open = (a) => ['enviada', 'entrevista', 'resultado', 'proposta'].includes(a.status);

export function applyTo(s, number) {
  const at = s.market.vacancies.findIndex((v) => v.number === number);
  if (at < 0) return fail('Essa vaga já saiu do ar.');
  if (s.market.applications.filter(open).length >= 4) return fail('Você já tem quatro processos abertos.');
  const [vacancy] = s.market.vacancies.splice(at, 1);
  s.market.applications.push({ id: `vaga-${number}`, vacancy, status: 'enviada', on: today(s) + randomInt(s, 1, 3), chance: interviewChance(s, vacancy), points: 0, negotiated: false });
  s.flags = s.flags.filter((f) => f !== 'curriculo' && f !== 'indicada');
  return { ok: true, text: 'Candidatura enviada. A resposta chega em alguns dias.' };
}

/** Anda com os processos seletivos no começo de cada dia. */
export function processMarket(s, data) {
  const { market } = s;
  if (weekdayOf(s.month, s.day) === 0 || !market.vacancies.length) market.vacancies = generateVacancies(s, data);
  const now = today(s);
  for (const a of market.applications) {
    const name = `Oportunidade nº ${String(a.vacancy.number).padStart(3, '0')}`;
    if (a.status === 'enviada' && a.on <= now) {
      const called = random(s) < a.chance;
      Object.assign(a, called ? { status: 'entrevista', until: now + 4 } : { status: 'recusada', closed: now });
      notify(s, called ? `${name}: te chamaram para entrevista!` : `${name}: "seguimos com outro perfil".`);
    } else if (a.status === 'resultado' && a.on <= now) {
      const yes = random(s) < a.chance;
      Object.assign(a, yes ? { status: 'proposta', until: now + 4 } : { status: 'recusada', closed: now });
      notify(s, yes ? `${name}: chegou uma proposta!` : `${name}: não foi desta vez.`);
      if (!yes) updateAttributes(s, { happiness: -4 });
    } else if (['entrevista', 'proposta'].includes(a.status) && a.until < now && market.interview?.app !== a.id) { Object.assign(a, { status: 'expirada', closed: now }); notify(s, `${name}: o prazo passou.`); }
  }
  market.applications = market.applications.filter((a) => open(a) || now - a.closed < 7);
}

// ---------- Entrevistas
const QUESTIONS = 4;
/** Conversa, café aguado e a volta para casa. */
export const INTERVIEW_MINUTES = 90;
export function startInterview(s, data, id) {
  const app = s.market.applications.find((a) => a.id === id && a.status === 'entrevista');
  if (!app) return fail('Essa entrevista não está disponível.');
  if (s.market.interview) return s.market.interview.app === id ? { ok: true } : fail('Termine a outra entrevista primeiro.');
  if (s.pending.length || s.finished) return fail('Agora não dá.');
  if (s.shift) return fail('Você está no expediente.');
  if (s.minute < 480 || s.minute > 1200) return fail('Entrevistas são das 08:00 às 20:00.');
  if (s.attrs.energy < 10) return fail('Você dormiria na cadeira. Descanse antes.');
  const pool = data.interviews.map((q) => q.id);
  const questions = Array.from({ length: QUESTIONS }, () => pool.splice(Math.floor(random(s) * pool.length), 1)[0]);
  s.market.interview = { app: id, questions, index: 0, points: 0, tones: [], reply: '' };
  return { ok: true };
}

export function answerInterview(s, data, index) {
  const talk = s.market.interview;
  if (!talk) return fail('Não há entrevista em andamento.');
  const question = data.interviews.find((q) => q.id === talk.questions[talk.index]);
  const option = question.options[index];
  if (!option) return fail('Resposta inválida.');
  const app = s.market.applications.find((a) => a.id === talk.app);
  let points = option.score;
  for (const [key, value] of Object.entries(option.bonus ?? {})) {
    if (key === s.personality) points += value;
    if (key === 'knowledge' && s.attrs.knowledge >= value) points += 1;
    if (key === 'xp' && s.xp >= value) points += 1;
  }
  // As respostas conversam entre si: piada repetida cansa, coerência ajuda
  const before = talk.tones;
  if (option.tone === 'piada') points += before.includes('piada') ? -1 : app.vacancy.job.env === 0 ? 1 : 0;
  if (option.tone === 'sincero' && before.filter((t) => t === 'sincero').length >= 2) points += 1;
  if (option.tone === 'ensaiado' && before.includes('ensaiado')) points -= 1;
  talk.points += points;
  talk.tones.push(option.tone);
  talk.reply = option.reply;
  talk.index += 1;
  if (talk.index < QUESTIONS) return { ok: true, reply: option.reply, done: false };
  const v = app.vacancy;
  const luck = random(s) * 0.16 - 0.08;
  const hard = { facil: 0.08, normal: 0, dificil: -0.06, caotico: -0.03 }[s.difficulty];
  const chance = clamp(0.24 + talk.points * 0.055 + Math.min(0.12, (s.attrs.knowledge - v.minKnowledge) / 150) + Math.min(0.1, (s.xp - v.minXp) / 700) + (s.attrs.reputation - 50) / 250 + hard + luck, 0.05, 0.95);
  Object.assign(app, { status: 'resultado', on: today(s) + randomInt(s, 1, 3), chance, points: talk.points });
  s.market.interview = null;
  count(s, 'interviews');
  updateAttributes(s, { energy: -6, stress: 4 });
  const mood = talk.points >= 6 ? 'Ela apertou sua mão com firmeza.' : talk.points >= 2 ? '"Entraremos em contato." Pareceu sincero.' : 'Ela te acompanhou até a porta. Bem rápido.';
  return { ok: true, reply: option.reply, done: true, text: mood };
}

// ---------- Propostas
const offerOf = (s, id) => s.market.applications.find((a) => a.id === id && a.status === 'proposta');

export function negotiate(s, id) {
  const app = offerOf(s, id);
  if (!app) return fail('Essa proposta não está mais aberta.');
  if (app.negotiated) return fail('Você já negociou. Agora é sim ou não.');
  app.negotiated = true;
  if (random(s) < clamp(0.38 + app.points * 0.03 + (s.attrs.reputation - 50) / 220, 0.15, 0.8)) {
    app.vacancy.job.salaryCents = round(app.vacancy.job.salaryCents * (1.05 + random(s) * 0.07));
    return { ok: true, text: 'Eles aceitaram pagar mais!' };
  }
  if (random(s) < 0.22) { Object.assign(app, { status: 'recusada', closed: today(s) }); return { ok: true, text: '"Vamos seguir com outra pessoa." Eita.', bad: true }; }
  return { ok: true, text: '"É o nosso limite." A proposta continua de pé.' };
}

export function refuseOffer(s, id) {
  const app = offerOf(s, id);
  if (!app) return fail('Essa proposta não está mais aberta.');
  Object.assign(app, { status: 'recusada', closed: today(s) });
  return { ok: true, text: 'Proposta recusada. Você se sentiu disputado(a).' };
}

export function acceptOffer(s, data, id) {
  const app = offerOf(s, id);
  if (!app) return fail('Essa proposta não está mais aberta.');
  const old = s.job;
  const comeback = !old.active && old.everFired;
  if (old.active) resign(s, data);
  s.job = { ...app.vacancy.job, benefits: { ...app.vacancy.job.benefits }, startAbs: today(s) + 1, everFired: old.everFired, was61: old.was61 || app.vacancy.job.was61 };
  if (old.was61 && ['5x2', '5x2alt'].includes(s.job.scale)) count(s, 'left61');
  if (comeback && !s.flags.includes('recolocado')) s.flags.push('recolocado');
  s.npcs.chefe.affinity = 50;
  s.npcs.chefe.history = [];
  app.status = 'aceita';
  app.closed = today(s);
  count(s, 'hired');
  startMood(s, 'realizado');
  updateAttributes(s, { happiness: 16, reputation: Math.max(0, 50 - s.attrs.reputation) });
  fixStudy(s);
  return { ok: true, text: 'Contratado(a)! Você começa amanhã, e o próximo salário será proporcional.' };
}

// ---------- Conta própria
export function startSelf(s, data, kindId) {
  const kind = data.jobs.kinds[kindId];
  if (!kind?.self) return fail('Opção inválida.');
  if (hasBoss(s)) return fail('Peça demissão antes de trabalhar por conta própria.');
  if (s.job.active && s.job.kind === kindId) return fail('Você já trabalha assim.');
  if (kind.startDebtCents) {
    const res = pay(s, 100000, { desc: 'Abertura do negócio', category: 'negocio', method: 'debit' }, data.config);
    if (!res.ok) return fail('Abrir um negócio custa R$ 1.000 à vista.');
  }
  s.job = { ...buildJob(data, { kind: kindId, title: s.job.title }, s.job), startAbs: today(s) };
  s.self = { ...s.self, clients: Math.max(25, Math.min(40, s.self.clients)), stock: 2, level: 0 };
  return { ok: true, text: `Agora você é ${kind.name.toLowerCase()}. Boa sorte e bons clientes!` };
}

export const SELF_XP = [0, 80, 200, 380, 620];
export function afterSelfWork(s, data, cents) {
  s.self.earnedCents += cents;
  const next = s.self.level + 1;
  if (next < SELF_XP.length && s.xp >= SELF_XP[next] + (s.self.baseXp ?? 0) && s.self.clients >= 35 + next * 5) {
    s.self.level = next;
    startMood(s, 'realizado');
    updateAttributes(s, { happiness: 12, reputation: 4 });
    notify(s, `Você subiu de fase: ${kindOf(s, data).ladder[next]}!`);
  }
}

// ---------- Férias, 13º e lucros
export const vacationReady = (s) => hasBoss(s) && Math.floor(s.job.monthsHere / 12) > s.job.vacationYear && !s.job.vacation;
export function takeVacation(s) {
  if (!vacationReady(s)) return fail('As férias chegam a cada 12 meses de casa.');
  s.job.vacationYear += 1;
  s.job.vacation = { from: today(s) + 1, to: today(s) + 10 };
  creditOnce(s, `ferias-${s.job.startAbs}-${s.job.vacationYear}`, Math.round(s.job.salaryCents / 3), 'Adicional de férias');
  updateAttributes(s, { happiness: 20, stress: -20 });
  return { ok: true, text: 'Férias aprovadas! Dez dias sem expediente, a partir de amanhã.' };
}

export function yearlyPayments(s, data) {
  if (s.job.vacation && today(s) > s.job.vacation.to) s.job.vacation = null;
  if (!hasBoss(s)) return;
  const m = monthOfYear(s.month);
  if (s.day === data.config.thirteenthDay && m === 12 && s.job.kind === 'clt') {
    const months = Math.min(12, s.job.yearMonths + 1);
    if (creditOnce(s, `decimo-${s.month}`, Math.round((s.job.salaryCents * months) / 12), 'Décimo terceiro')) { s.job.yearMonths = -1; s.notifications.push({ text: 'O décimo terceiro caiu!', app: 'banco', day: s.day }); }
  }
  if (s.day === data.config.salaryDay && m % 6 === 0 && s.job.benefits.plr && !s.job.benefitsCut && s.job.monthsHere >= 1)
    if (creditOnce(s, `plr-${s.month}`, Math.round(s.job.salaryCents * 0.5 * (s.job.prod / 100)), 'Participação nos lucros')) s.notifications.push({ text: 'Caiu a participação nos lucros!', app: 'banco', day: s.day });
}

// ---------- Bicos
export function checkGig(s, data, gig) {
  if (s.pending.length || s.finished) return 'Agora não dá.';
  if (s.shift) return 'Você está no expediente.';
  if (s.minute < 420) return 'Bicos começam às 07:00.';
  if (s.minute + (gig?.minutes ?? 60) > 1440) return 'Não dá tempo de terminar hoje.';
  const limit = extraLimit(s, data);
  if (limit) return limit;
  if (s.attrs.energy < 15) return 'Cansado(a) demais.';
  if (s.attrs.health < 20) return 'Sua saúde pede descanso.';
  return gig ? '' : 'Bico indisponível.';
}
/** No Modo Vida, quem vive de bico satura a praça: do 11º em diante, o mês paga menos. */
const GIG_FULL = 10;
/** Quem está sem emprego pega o bico inteiro e recebe um pouco mais. */
export const gigEffects = (s, data, gig) => resolveEffects(s, data, { ...gig.effects, moneyCents: Math.round(gig.payCents * (s.job.active ? 1 : 1.2) * (s.vida.on && (s.stats.counters.gigs ?? 0) >= GIG_FULL ? 0.6 : 1)) }, ['extra']);

export function doGig(s, data, gigId) {
  const gig = s.gigs.includes(gigId) ? data.gigs.find((g) => g.id === gigId) : null;
  const reason = checkGig(s, data, gig);
  if (reason) return fail(reason);
  const res = applyEffects(s, data, gigEffects(s, data, gig), { desc: gig.name });
  markExtra(s);
  count(s, 'gigs');
  return { ok: true, text: `${gig.name}: feito!`, minutes: gig.minutes, effects: { ...res.applied, moneyCents: res.moneyCents } };
}

export { isWorkday, jobPressure };
