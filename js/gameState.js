/** Estado do jogo: a única fonte de verdade. Só contém dados serializáveis em JSON. */
import { hashSeed, random } from './rng.js';
import { inflation } from './inflation.js';
import { isFlexible, isSelf, shiftPeriods } from './calendar.js';
import { startDuty } from './duty.js';
import { GENDERS, startSocial } from './people.js';
import { startStories } from './stories.js';
import { startMissions } from './missions.js';
import { startVida } from './vidaState.js';

export const SAVE_VERSION = 9;
export const MODES = ['desafio', 'vida', 'realidade'];
export const ATTRIBUTES = ['energy', 'happiness', 'health', 'hunger', 'stress', 'knowledge', 'reputation', 'social'];
export const ATTR_NAMES = {
  energy: 'Energia', happiness: 'Felicidade', health: 'Saúde', hunger: 'Fome',
  stress: 'Estresse', knowledge: 'Conhecimento', reputation: 'Reputação', social: 'Vida social',
};
/** Atributos em que subir é ruim. */
export const BAD_WHEN_HIGH = new Set(['hunger', 'stress']);

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
/** Onde cada atributo começa a cobrar. Regras, emoções, rosto do personagem e dicas usam estes mesmos números. */
export const LIMITS = { energyOut: 15, energyLow: 28, healthLow: 30, hungry: 70, stressed: 70, sad: 30, verySad: 20, lonely: 20 };

/** Nota esperada antes da sorte. Também aparece no app Faculdade e na emoção de quem não entendeu a matéria. */
export function expectedGrade(state, examId) {
  const { knowledge, energy, stress } = state.attrs;
  let grade = 2.6 + knowledge * 0.062 + (energy >= 40 ? 0.6 : -0.6) - (stress > LIMITS.stressed ? 0.8 : 0) + Math.min(1, (state.stats.counters.classes ?? 0) * 0.2);
  if (examId === 'pi') grade += (state.npcs.kaue.affinity - 45) / 50;
  return clamp(grade, 0, 10);
}

/** Único ponto que altera atributos: rejeita valores inválidos e respeita os limites de 0 a 100. */
export function updateAttributes(state, changes) {
  const applied = {};
  for (const [key, amount] of Object.entries(changes)) {
    if (key === 'xp') {
      if (!Number.isFinite(amount)) throw new Error('Experiência inválida.');
      state.xp = Math.max(0, state.xp + Math.round(amount));
      applied.xp = Math.round(amount);
      continue;
    }
    if (!ATTRIBUTES.includes(key)) throw new Error(`Atributo desconhecido: ${key}`);
    if (!Number.isFinite(amount)) throw new Error(`Valor inválido para ${key}.`);
    const before = state.attrs[key];
    state.attrs[key] = clamp(Math.round(before + amount), 0, 100);
    applied[key] = state.attrs[key] - before;
  }
  return applied;
}

/** Indicadores profissionais, de 0 a 100. Ficam no TrampoJá para não lotar a tela principal. */
export const JOB_STATS = { prod: 'Produtividade', satisfaction: 'Satisfação', stability: 'Estabilidade', burnout: 'Esgotamento', team: 'Colegas' };

/** Único ponto que altera os indicadores do trabalho. Sem emprego, não faz nada. */
export function updateJob(state, changes) {
  const applied = {};
  if (!state.job.active) return applied;
  for (const [key, amount] of Object.entries(changes)) {
    if (!(key in JOB_STATS) || !Number.isFinite(amount)) throw new Error(`Indicador profissional inválido: ${key}`);
    const before = state.job[key];
    state.job[key] = clamp(Math.round(before + amount), 0, 100);
    applied[key] = state.job[key] - before;
  }
  return applied;
}

/** O que o jogador já viu de ajuda nesta partida. Não interfere em nenhuma regra. */
export const startHelp = () => ({ apps: [], bank: false, last: 0, seen: {} });

/** Emoções que nasceram de um acontecimento (até quando duram) e as que já foram vividas. Regras em js/moods.js. */
export const startMoods = () => ({ until: {}, seen: [] });
/** Convites do ZapZap: os que esperam resposta, os combinados e quando cada um apareceu. Regras em js/invites.js. */
export const startInvites = () => ({ inbox: [], plans: [], seen: {}, last: 0 });

export const emptyStats = () => ({
  incomeCents: 0, spentCents: 0, byCategory: {}, workedDays: 0, absences: 0, studySessions: 0, lateBills: 0,
  counters: {}, exams: {}, decisions: [], startAttrs: null, startMoneyCents: 0, startNetCents: 0, salaryCents: 0, spentAfterSalaryCents: 0,
  invites: { received: 0, accepted: 0, refused: 0, missed: 0 }, impulseCents: 0, moodDays: {}, money: [], startAffinity: {},
});

export const kindOf = (state, data) => data.jobs.kinds[state.job.kind];
/** Renda de referência: o salário de quem tem um, ou uma estimativa para os outros. */
export const incomeRef = (state, data) => (state.job.active && state.job.salaryCents > 0 ? state.job.salaryCents : kindOf(state, data).refCents ?? 150000);
/** Quem ganha mais mora em lugar mais caro: aproxima a margem das faixas salariais. */
export const costOfLiving = (state, data) => {
  const { salaryWeight, salaryReferenceCents: ref } = data.config;
  const factor = clamp(1 + (salaryWeight * (incomeRef(state, data) - ref)) / ref, 0.75, 9);
  // No Modo Vida o padrão sobe mais devagar que o salário: é isso que permite sair do quarto dividido, juntar e comprar
  return state.vida?.on && factor > 1 ? 1 + (factor - 1) * LIFE_STYLE : factor;
};
const LIFE_STYLE = 0.45;
/** Imposto do mês sobre o salário, em faixas. Só depois do primeiro mês e só para quem ganha bem. */
const TAX = [[400000, 0.15], [750000, 0.125]];
export const taxOf = (salaryCents) => TAX.reduce((t, [from, rate]) => t + Math.max(0, salaryCents - from) * rate, 0);
/** Conhecimento que se espera de quem ganha este salário. */
export const neededKnowledge = (cents) => clamp(Math.round((cents - 140000) / 7000), 0, 80);

/** Pressão do cargo, de 0 a 1: salário alto, conforto e cargo cobram seu preço. */
export function jobPressure(job, data) {
  if (!job.active) return 0;
  const kind = data.jobs.kinds[job.kind];
  if (kind.self) return 0.35;
  const extras = Object.keys(job.benefits).length * 0.015;
  const comfort = (job.mode === 'home' ? 0.06 : 0) + (job.scale === 'flex' ? 0.08 : 0) + (job.shift === 'matutino' ? 0.04 : 0);
  const half = shiftPeriods(job).length === 1 && job.scale === 'meio' ? 1.5 : 1;
  const value = 0.06 + clamp((job.salaryCents - 120000) / 580000, 0, 1.2) * 0.62 * half + extras + comfort + (job.env ?? 1) * 0.07 + job.level * 0.015;
  return clamp(value * (kind.easy ?? 1), 0.02, 1);
}

/** Contas do mês, já com moradia, trabalho, dificuldade e escolhas do jogador. */
export function createBills(state, data) {
  const { config } = data;
  const home = config.housing[state.housing];
  const diff = config.difficulties[state.difficulty];
  const kind = kindOf(state, data);
  const custom = state.custom?.bills;
  const bills = [];
  const add = (id, name, cents, day) => { if (cents > 0) bills.push({ id: `${id}-${state.month}`, kind: id, name, cents, baseCents: cents, month: state.month, day, paid: false, late: false }); };
  for (const base of config.bills) {
    let cents = base.cents;
    let name = base.name;
    if (base.id === 'aluguel') { cents = home.rentCents; name = home.rentName; }
    else if (base.id !== 'academia') cents = Math.round(cents * home.bills[base.id]);
    if (custom) cents = custom[base.id] ?? 0;
    if (base.id === 'aluguel' && state.items.includes('apartamento')) { cents = Math.round(cents / 2); name = 'Prestação do apartamento'; }
    if (base.id === 'academia' && (!state.gym || state.job.benefits.academia)) continue;
    if (base.id === 'energia') {
      cents += data.items.filter((i) => state.items.includes(i.id)).reduce((s, i) => s + (i.perks.powerCents ?? 0), 0);
      if (!custom && state.job.active && state.job.mode === 'home') cents += 4500;
    }
    if (base.id === 'transporte') {
      const vehicle = data.items.find((i) => i.perks.vehicleCents && state.items.includes(i.id));
      if (state.items.includes('bicicleta')) continue;
      if (vehicle) { cents = vehicle.perks.vehicleCents; name = 'Combustível e manutenção'; }
      else if (state.job.benefits.vt && state.job.mode !== 'home') continue;
      else if (!custom) cents = Math.round(cents * (!state.job.active || state.job.mode === 'home' ? 0.35 : state.job.mode === 'hibrido' ? 0.6 : 1));
    }
    if (cents <= 0) continue;
    if (!custom) cents *= diff.bills * costOfLiving(state, data);
    cents *= inflation(state.month);
    if (diff.billVariance) cents *= 1 + (random(state) * 2 - 1) * diff.billVariance;
    add(base.id, name, Math.round(cents / 100) * 100, base.day);
  }
  if (state.vida?.on && state.job.active && !isSelf(state)) add('imposto', 'Imposto de renda, o leão', Math.round(taxOf(state.job.salaryCents) / 100) * 100, 12);
  if (custom?.outras) add('outras', 'Outras despesas', custom.outras, 15);
  if (isSelf(state)) add('negocio', kind.costName, Math.round((kind.costCents * diff.bills) / 100) * 100, 10);
  return bills;
}

/** Quanto se gastaria por mês morando em outro lugar, com o salário de hoje: { rent, total }. */
export function billsAt(state, data, housing) {
  const custom = state.custom?.bills ? { ...state.custom, bills: { ...state.custom.bills, aluguel: data.config.housing[housing].rentCents } } : state.custom;
  const bills = createBills({ ...state, housing, custom }, data);
  return { rent: bills.find((b) => b.kind === 'aluguel')?.cents ?? 0, total: bills.reduce((t, b) => t + b.cents, 0) };
}

const emptyJob = () => ({
  kind: 'desempregado', active: false, title: '', level: 0, salaryCents: 0, scale: '5x2', offset: 0, offDays: [], shift: 'comercial', mode: 'presencial',
  benefits: {}, env: 1, growth: 1, startAbs: 1, monthsHere: 0, yearMonths: 0, streak: 0, absences: 0, warnings: 0, benefitsCut: false, raiseAbs: -99, refusedAbs: -99, promotedAbs: -99,
  vacation: null, vacationYear: 0, prod: 60, satisfaction: 60, stability: 60, burnout: 10, team: 50, number: null, everFired: false, was61: false,
});

/** Monta um emprego válido a partir de uma vaga ou das escolhas do jogador. */
export function buildJob(data, conditions, previous = emptyJob()) {
  const kind = data.jobs.kinds[conditions.kind];
  if (!kind) throw new Error('Situação profissional inválida.');
  const job = { ...emptyJob(), everFired: previous.everFired, was61: previous.was61, title: String(conditions.title ?? '').trim().slice(0, 30), kind: conditions.kind, active: conditions.kind !== 'desempregado' };
  if (!job.active) return job;
  if (kind.self) return { ...job, scale: 'flex', shift: 'flexivel', mode: conditions.kind === 'freelancer' ? 'home' : 'presencial' };
  const own = !!conditions.free;
  if (!Number.isSafeInteger(conditions.salaryCents) || conditions.salaryCents < 0 || conditions.salaryCents > 5000000) throw new Error('Salário inválido.');
  job.salaryCents = own ? conditions.salaryCents : clamp(conditions.salaryCents, ...kind.salaryRange);
  job.scale = own || kind.scales.includes(conditions.scale) ? conditions.scale : kind.scales[0];
  if (!data.jobs.scales[job.scale]) throw new Error('Escala inválida.');
  job.shift = conditions.shift;
  if (!data.jobs.shifts[job.shift]) throw new Error('Turno inválido.');
  // Combinações sem sentido são ajustadas aqui, para nenhuma tela criar um conflito
  if (job.scale === 'flex') job.shift = 'flexivel';
  else if (job.shift === 'flexivel') job.shift = 'comercial';
  if (job.scale === '12x36' && !['comercial', 'noturno'].includes(job.shift)) job.shift = 'comercial';
  if (job.scale === 'meio' && job.shift === 'comercial') job.shift = 'vespertino';
  if (!data.jobs.modes[conditions.mode]) throw new Error('Modalidade inválida.');
  job.mode = conditions.mode;
  job.offset = Number.isInteger(conditions.offset) ? ((conditions.offset % 7) + 7) % 7 : job.scale === '6x1' ? 6 : 0;
  job.offDays = [...new Set(conditions.offDays ?? [])].filter((d) => Number.isInteger(d) && d >= 0 && d < 7);
  for (const [id, value] of Object.entries(conditions.benefits ?? {})) {
    const def = data.jobs.benefits[id];
    if (!def || !value || (Array.isArray(kind.benefits) && !kind.benefits.includes(id) && !own)) continue;
    if (def.remote && job.mode === 'presencial') continue;
    job.benefits[id] = def.cents ? (Number.isSafeInteger(value) && value > 0 ? Math.min(value, 300000) : def.cents) : true;
  }
  job.level = clamp(conditions.level ?? levelForSalary(job.salaryCents, job.kind), 0, 9);
  job.env = clamp(conditions.env ?? 1, 0, 3);
  job.growth = clamp(conditions.growth ?? 1, 0, 2);
  job.number = conditions.number ?? null;
  job.was61 ||= job.scale === '6x1';
  return job;
}

/** Salário inicial de um novo Desafio. `null` quer dizer que a renda da categoria é variável. */
export const challengeSalary = (data, kind) => data.config.challengeSalaries[kind] ?? null;

/**
 * Condições que valem de verdade ao começar uma partida, seja qual for o pedido da tela.
 * No Desafio, o salário vem da configuração e nada que mexa na renda pode vir de fora.
 */
export function startingJob(data, mode, job = {}) {
  if (mode !== 'desafio') return { ...job, free: mode === 'realidade' };
  const { kind, title, scale, shift, mode: place, offset, offDays } = job;
  const benefits = Object.fromEntries(Object.entries(job.benefits ?? {}).filter(([, v]) => v).map(([id]) => [id, true]));
  return { kind, title, scale, shift, mode: place, offset, offDays, benefits, salaryCents: challengeSalary(data, kind) ?? 0, free: false };
}

export const levelForSalary = (cents, kind = 'clt') => (kind !== 'clt' ? 0 : cents < 160000 ? 0 : cents < 200000 ? 1 : cents < 300000 ? 2 : cents < 430000 ? 3 : cents < 600000 ? 4 : cents < 800000 ? 5 : 6);

/** Primeiro horário de aula que não briga com o expediente. */
export function studyPeriodFor(job) {
  if (!job.active || isFlexible(job)) return 2;
  const busy = shiftPeriods(job);
  if (job.shift === 'noturno') return 1;
  return [2, 0, 1].find((p) => !busy.includes(p)) ?? 2;
}

export function createState(data, options) {
  const { config } = data;
  const mode = options.mode ?? 'desafio';
  if (!MODES.includes(mode)) throw new Error('Modo de jogo inválido.');
  for (const [field, group] of [['difficulty', 'difficulties'], ['housing', 'housing'], ['personality', 'personalities']])
    if (!config[group][options[field]]) throw new Error(`Opção inválida: ${field}`);
  const custom = mode === 'realidade' ? options.custom ?? {} : null;
  const job = buildJob(data, startingJob(data, mode, options.job));
  const kind = data.jobs.kinds[job.kind];
  const diff = config.difficulties[options.difficulty];
  const seed = String(options.seed || Math.floor(Math.random() * 1e9));
  // O campo antigo "estou em um relacionamento" continua valendo para quem o enviar
  const life = startSocial(data, options.social ?? (custom?.relationship ? { love: 'namorando', affinity: { par: 80 } } : {}), seed);
  const start = job.salaryCents ? Math.round((job.salaryCents * kind.startFactor) / 1000) * 1000 : kind.startCents;
  const state = {
    version: SAVE_VERSION, mode, custom, seed, rng: hashSeed(seed), createdAt: options.now ?? new Date().toISOString(),
    name: String(options.name || 'Trabalhador(a)').trim().slice(0, 16) || 'Trabalhador(a)', age: options.age ?? null, gender: Object.hasOwn(GENDERS, options.gender ?? '') ? options.gender : 'nd',
    look: { skin: 1, hair: 0, hairColor: 0, outfit: 0, acc: 0, body: 0, face: 0, ...options.look },
    personality: options.personality, difficulty: options.difficulty, housing: options.housing, gym: options.gym !== false,
    study: { active: options.study !== false, period: options.studyPeriod ?? studyPeriodFor(job) },
    month: 1, day: 1, minute: 420, period: 0, place: 'quarto',
    attrs: { energy: 100, happiness: 80, health: 100, hunger: 20, stress: 10, knowledge: 0, reputation: 50, social: 50 },
    xp: 0, job, wallets: { va: 0, vr: 0 }, paidOnce: [], delayedMonth: null,
    self: { clients: 40, stock: 2, level: 0, earnedCents: 0 },
    market: { vacancies: [], number: 24, applications: [], interview: null, helpMonth: 0 },
    moneyCents: custom ? custom.moneyCents ?? 0 : start + Math.max(-start + 20000, diff.startBonusCents), reserveCents: 0,
    card: { limitCents: 0, charges: [], everMaxed: false },
    bills: [], debts: [], ledger: [], salaryMonths: [], autoPay: false,
    portions: options.housing === 'pais' ? 4 : 2,
    items: [], deliveries: [], purchases: [],
    npcs: Object.fromEntries(data.npcs.map((n) => [n.id, { affinity: life.affinity[n.id] ?? n.affinity, history: [], lastTalk: 0, lastFavor: -99, lastInvite: -99 }])),
    social: life.social, people: life.people, met: life.met,
    flags: life.flags, scheduled: [], pending: [], eventDays: {}, eventsToday: 0,
    chat: { inbox: [], done: [] }, feed: [], gigs: [], posted: false,
    limits: { day: {}, week: {}, last: {} }, today: null, summary: null, history: [], months: [], life: {}, notifications: [], objectives: [],
    stats: emptyStats(), shift: null, duty: startDuty(), sleep: null, sleepDebt: 0, refusedStreak: 0, unlocked: [], finished: false,
    routine: { night: 'descansar', eat: true, pay: true, work: 'normal', ask: true }, tutorialDone: false, tutorial: { status: 'novo', step: 0 }, help: startHelp(), moods: startMoods(), invites: startInvites(),
    memory: [], stories: startStories(), missions: startMissions(), vida: startVida(),
  };
  // Quem já ganha bem chega com alguma bagagem, mas não com tudo o que o cargo pede
  if (job.salaryCents && !custom) state.attrs.knowledge = Math.round(neededKnowledge(job.salaryCents) * 0.5);
  if (custom) state.attrs.knowledge = Math.min(60, neededKnowledge(job.salaryCents));
  state.xp = data.jobs.levelXp[job.level];
  if (job.active) { job.startAbs = custom ? -89 : -29; job.monthsHere = 0; job.yearMonths = 0; }
  state.card.limitCents = custom?.cardLimitCents ?? Math.max(40000, Math.round((incomeRef(state, data) * config.cardLimitFactor) / 5000) * 5000);
  for (const id of ['va', 'vr']) if (job.benefits[id]) state.wallets[id] = Math.round(job.benefits[id] * 0.3);
  if (custom?.transport === 'bicicleta') state.items.push('bicicleta');
  state.travel = custom?.transport ?? 'onibus';
  if (custom?.debtCents) state.debts.push({ id: 'divida-inicial', desc: 'Dívida que veio de antes', cents: custom.debtCents, dailyRate: 0.002 });
  if (!custom && kind.startDebtCents) state.debts.push({ id: 'capital-inicial', desc: 'Capital para abrir o negócio', cents: kind.startDebtCents, dailyRate: 0.002 });
  state.startedInDebt = state.debts.length > 0;
  state.bills = createBills(state, data);
  const lastInvoice = custom ? 0 : Math.round((incomeRef(state, data) * config.lastInvoiceFactor) / 1000) * 1000;
  if (lastInvoice) state.bills.push({ id: 'fatura-0', kind: 'fatura', name: 'Fatura do mês passado', cents: lastInvoice, baseCents: lastInvoice, month: 1, day: config.salaryDay, paid: false, late: false });
  resetStats(state, data);
  return state;
}

export function resetStats(state, data) {
  state.stats = emptyStats();
  state.stats.startAttrs = { ...state.attrs };
  state.stats.startAffinity = Object.fromEntries(Object.entries(state.npcs).map(([id, n]) => [id, n.affinity]));
  state.stats.startMoneyCents = state.moneyCents;
  state.stats.startNetCents = state.moneyCents + state.reserveCents - state.debts.reduce((s, d) => s + d.cents, 0) - state.card.charges.reduce((s, c) => s + c.cents, 0);
  state.stats.salaryCents = incomeRef(state, data);
}
