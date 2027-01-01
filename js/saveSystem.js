/** Saves em LocalStorage: três slots, cópia de segurança, versão, importação e exportação. */
import { ATTRIBUTES, JOB_STATS, MODES, SAVE_VERSION, buildJob, clamp, startHelp, startInvites, startMoods } from './gameState.js';
import { DURATION, MOOD_IDS, nowOf } from './moods.js';
import { startDuty } from './duty.js';
import { planStories, startStories } from './stories.js';
import { startMissions } from './missions.js';
import { PASS_OUT, periodAt } from './time.js';
import { GENDERS, LOVE, RELATIVES, canDate, cleanFamily, hasPartner, isKnown, validPerson } from './people.js';
import { LOOKS, NEW_KEYS } from './look.js';
import { startVida } from './vidaState.js';
import { SUBS, FUNDS } from './wealth.js';
import { MAX_DREAMS } from './dreams.js';
import { absoluteDay, examOn, hasBoss, isFlexible, isWorkday, shiftClock, shiftPeriods } from './calendar.js';
import { travelMinutes } from './routine.js';
import { importProblem } from './saveShape.js';
import { OBJECTIVES, pickObjectives } from './objectives.js';

export const SLOTS = [1, 2, 3];
/** Tamanho máximo de um arquivo importado. */
export const SAVE_MAX = 3_000_000;
// O prefixo é do nome antigo do jogo. Mudá-lo apagaria as partidas de quem já jogava.
const PREFIX = 'sobrou-mes';
const EXPORT_ID = 'clt-simulator';
const key = (slot) => `${PREFIX}:slot:${slot}`;
const backupKey = (slot) => `${key(slot)}:backup`;
/** Cópia intocada do save antigo, feita antes de migrar. */
export const migrationKey = (slot, version) => `${key(slot)}:v${version}`;

// ---------- Migração da versão 1 (quando o jogo se chamava Sobrou Mês)
/** Cada profissão antiga vira um conjunto equivalente de condições de trabalho. */
const OLD_JOBS = {
  estagiario: { kind: 'estagio', scale: 'meio', shift: 'vespertino', level: 0, benefits: {}, names: ['Estagiário(a)', 'Assistente', 'Analista júnior'] },
  atendente: { kind: 'clt', scale: '6x1', shift: 'comercial', level: 1, benefits: { vr: 45000 }, names: ['Atendente', 'Atendente sênior', 'Supervisor(a) de loja'] },
  auxiliar: { kind: 'clt', scale: '5x2', shift: 'comercial', level: 1, benefits: { vr: 33000 }, names: ['Auxiliar administrativo', 'Assistente administrativo', 'Analista administrativo'] },
  ecommerce: { kind: 'clt', scale: '5x2', shift: 'comercial', level: 2, benefits: { vr: 33000 }, names: ['Analista de e-commerce', 'E-commerce pleno', 'Coordenação de e-commerce'] },
  designer: { kind: 'clt', scale: '5x2', shift: 'comercial', level: 2, benefits: { vr: 33000 }, names: ['Designer', 'Designer pleno', 'Direção de arte'] },
  dev: { kind: 'clt', scale: '5x2', shift: 'comercial', level: 2, benefits: { vr: 33000 }, names: ['Desenvolvimento', 'Desenvolvimento pleno', 'Desenvolvimento sênior'] },
  freelancer: { kind: 'freelancer', names: ['Freelancer', 'Freelancer', 'Estúdio próprio'] },
};
/** Eventos de uma profissão só que viraram eventos universais. */
const OLD_EVENTS = {
  ecom_recusado: 'trab_recusado', ecom_100: 'trab_100', ecom_estoque: 'trab_conta', ecom_barras: 'trab_etiqueta', ecom_troca: 'trab_troca', ecom_queda: 'trab_queda', est_cafe: 'trab_cafe', est_impressora: 'trab_impressora',
  ate_cliente: 'trab_gerente', ate_gorjeta: 'auto_gorjeta', aux_planilha: 'trab_planilha', aux_ar: 'trab_ar', des_logo: 'fre_impacto', des_final: 'fre_final', dev_sexta: 'trab_sexta', dev_maquina: 'trab_comigo', promocao: 'trab_elogio',
};

function migrateV1(old, data) {
  const s = structuredClone(old);
  const rename = (id) => OLD_EVENTS[id] ?? id;
  const map = OLD_JOBS[s.job.id];
  if (!map) throw new Error('Profissão antiga desconhecida.');
  const boss = map.kind !== 'freelancer';
  const conditions = { kind: s.job.active ? map.kind : 'desempregado', title: map.names[s.job.level] ?? map.names[0], salaryCents: s.job.salaryCents, scale: map.scale, shift: map.shift, mode: 'presencial', benefits: map.benefits, level: boss ? (map.level ?? 0) + s.job.level : 0, free: true };
  const today = absoluteDay(s.month, s.day);
  s.job = {
    ...buildJob(data, conditions), streak: s.job.streak ?? 0, everFired: !!s.job.everFired, startAbs: Math.min(1, today) - 30,
    monthsHere: s.month - 1, yearMonths: (s.month - 1) % 12, absences: s.stats.absences ?? 0,
  };
  if (s.job.active && boss) Object.assign(s.job, { prod: 60, stability: clamp(s.attrs.reputation, 20, 90), team: clamp(s.npcs.duda.affinity, 20, 90) });
  s.version = 2;
  s.mode = s.month > 1 ? 'vida' : 'desafio';
  s.custom = null;
  s.age = null;
  s.travel = 'onibus';
  s.study = { active: true, period: 2 };
  s.wallets = { va: 0, vr: 0 };
  s.paidOnce = [];
  s.delayedMonth = null;
  s.self = { clients: 45, stock: 2, level: map.kind === 'freelancer' ? Math.min(4, old.job.level) : 0, baseXp: s.xp, earnedCents: 0 };
  s.market = { vacancies: [], number: 24, applications: [], interview: null, helpMonth: 0 };
  s.life = { ...s.stats.counters };
  s.months = [];
  s.startedInDebt = false;
  s.workedNight = false;
  s.stats.startNetCents = s.stats.startMoneyCents;
  s.routine = { night: 'descansar', eat: true, pay: true, ...s.routine, work: 'normal', ask: true };
  if (s.pending.some((p) => p.id === 'promocao') && !s.flags.includes('promovido')) s.flags.push('promovido');
  s.pending = s.pending.map((p) => (p.id ? { ...p, id: rename(p.id) } : p));
  s.scheduled = s.scheduled.map((x) => ({ ...x, event: rename(x.event) }));
  s.eventDays = Object.fromEntries(Object.entries(s.eventDays).map(([id, d]) => [rename(id), d]));
  delete s.gigDone;
  s.objectives = s.mode === 'desafio' ? pickObjectives(s) : [];
  return s;
}

/**
 * Versão 2 para 3: vida social, nomes por partida e progresso da ajuda. Nada do que já existia muda.
 * Toda partida antiga tinha um ex, então ele continua lá. Quem já fez ou pulou o tutorial não o vê de novo.
 */
function migrateV2(old, data) {
  const s = structuredClone(old);
  s.version = 3;
  s.social = { love: s.flags.includes('namoro') ? 'namorando' : 'solteiro', ex: true, together: false };
  s.people = {};
  const played = s.tutorialDone || s.month > 1 || s.day > 1;
  s.tutorial = { status: played ? 'concluido' : 'novo', step: 0 };
  s.help = { ...startHelp(), bank: s.ledger.some((l) => s.bills.some((b) => b.paid && b.name === l.desc)) };
  // Os textos antigos do feed já traziam o nome escrito; só a autoria do jogador precisa de marca
  s.feed = s.feed.map((f) => (f.who === s.name ? { ...f, me: true } : f));
  // Avisos de boletos passam a apontar para o boleto certo
  s.notifications = s.notifications.map((n) => { const b = n.app === 'banco' && s.bills.find((x) => /^Vence (hoje|amanhã): /.test(n.text) && n.text.endsWith(`: ${x.name}`) && !x.paid); return b ? { ...n, bill: b.id } : n; });
  return s;
}

/** Passo novo de quem parou no meio do tutorial: relógio, emoções e convites entraram entre os passos antigos. */
const newStep = (i) => (i <= 1 ? i : i <= 5 ? i + 1 : i <= 13 ? i + 4 : i + 5);

/**
 * Versão 3 para 4: emoções, convites e números da retrospectiva. Nada do que já existia muda, nem o modo da partida:
 * quem estava no Vida Adulta ou no Minha Realidade joga até o dia 30 do mês em que parou.
 */
function migrateV3(old) {
  const s = structuredClone(old);
  s.version = 4;
  s.moods = startMoods();
  s.invites = startInvites();
  s.stats = { ...s.stats, invites: { received: 0, accepted: 0, refused: 0, missed: 0 }, impulseCents: 0, moodDays: {}, money: [], startAffinity: Object.fromEntries(Object.entries(s.npcs).map(([id, n]) => [id, n.affinity])) };
  if (s.tutorial.status === 'andamento') s.tutorial = { ...s.tutorial, step: newStep(s.tutorial.step) };
  return s;
}

/** Versão 4 para 5: gênero do personagem e gente nova nos lugares. Quem já jogava continua com os textos neutros. */
function migrateV4(old, data) {
  const s = structuredClone(old);
  s.version = 5;
  s.gender = 'nd';
  s.met = {};
  for (const n of data.npcs) s.npcs[n.id] ??= { affinity: n.affinity, history: [], lastTalk: 0, lastFavor: -99, lastInvite: -99 };
  return s;
}

/** Como era a personagem fixa da praça até a versão 5. Quem já jogava continua com ela, do jeito que conheceu. */
const OLD_LUNA = { name: 'Luna', treat: 'ela', gender: 'mulher', look: { skin: 3, hair: 4, hairColor: 0, outfit: 5, acc: 1, body: 0, face: 0 } };
/** Versão 5 para 6: o par deixa de ser uma pessoa fixa. */
function migrateV5(old) {
  const s = structuredClone(old);
  s.version = 6;
  s.met = { luna: 0, ...s.met };
  s.people = { ...s.people, luna: { ...OLD_LUNA, ...s.people.luna } };
  const { love } = s.social;
  // Solteiro que já tinha se aproximado dela continua na paquera
  s.social = { ...s.social, with: hasPartner(love) || (love === 'solteiro' && s.npcs.luna.affinity >= 40) ? 'luna' : null };
  return s;
}

/** Que horas eram em cada período até a versão 6. O 3 era o dia que já tinha acabado, esperando uma decisão. */
const OLD_HOURS = [480, 840, 1200, 1430];
/** Versão 6 para 7: o relógio passa a contar minutos. A partida continua na hora em que parou, sem cobrar nada do que já passou. */
function migrateV6(old, data) {
  const s = structuredClone(old);
  s.version = 7;
  s.minute = OLD_HOURS[s.period] ?? OLD_HOURS[0];
  // O turno que começava no período atual ainda dá para pegar: o relógio volta para a hora de sair de casa
  const [first] = hasBoss(s) && !isFlexible(s.job) ? shiftPeriods(s.job) : [];
  const waiting = first === s.period && isWorkday(s, data) && !s.limits.day.trabalhar;
  if (waiting) s.minute = Math.min(s.minute, shiftClock(s.job)[0] - travelMinutes({ ...s, place: 'quarto' }, data, 'quarto', 'escritorio'));
  // Quem já perdeu a hora no período antigo já levou a falta, e não é cobrado de novo
  s.duty = { ...startDuty(), out: first < s.period && !s.limits.day.trabalhar };
  s.period = periodAt(s.minute);
  s.shift = null;
  s.sleep = null;
  s.sleepDebt = 0;
  const { month, day } = s, today = absoluteDay(month, day);
  s.moods.until = Object.fromEntries(Object.entries(s.moods.until).filter(([id]) => DURATION[id]).map(([id, slot]) => [id, Math.min(nowOf(s) + DURATION[id], slot * 480)]));
  const timed = (i) => { const def = data.invites.find((x) => x.id === i.id); const { period, ...rest } = i; const at = def?.times.find((t) => periodAt(t) === period) ?? def?.times.at(-1) ?? 1200; return { ...rest, at: i.on === today && !s.pending.some((p) => p.invite === i.id) ? Math.max(at, Math.min(1380, s.minute + 60)) : at }; };
  s.invites = { ...s.invites, inbox: s.invites.inbox.map(timed), plans: s.invites.plans.map(timed) };
  s.ledger = s.ledger.map(({ period, ...l }) => (period === undefined ? l : { ...l, minute: OLD_HOURS[Math.min(2, period)] }));
  delete s.workedNight;
  // O que ainda cabe no mês: histórias novas a partir de amanhã. As missões chegam na próxima manhã
  s.memory = [];
  s.missions = startMissions();
  s.vida ??= startVida();
  s.stories = s.finished ? startStories() : planStories(s, data);
  return s;
}

/** Versão 7 para 8: a vida depois do dia 30. Nada do que já existia muda, e quem terminou o mês pode continuar de onde parou. */
function migrateV7(old) {
  const s = structuredClone(old);
  s.version = 8;
  s.vida = startVida();
  // Partidas antigas que já tinham passado do primeiro mês seguem com as regras da vida que continua
  if (s.month > 1) s.vida.on = true;
  s.stories.done = s.stories.done.map((x) => ({ month: s.month, ...x }));
  return s;
}

/** Versão 8 para 9: a família. Quem já jogava ganha os parentes de costume, e pode mudar quem existe pelo ZapZap. */
function migrateV8(old, data) {
  const s = structuredClone(old);
  s.version = 9;
  s.social = { ...s.social, family: cleanFamily() };
  // Só a rotina fica: objetivos opcionais e oportunidades do dia saíram do jogo
  s.missions = { ...s.missions, items: s.missions.items.filter((m) => m.kind === 'obrigacao').map((m) => ({ ...m, base: { missed: m.base.missed ?? 0 } })) };
  for (const id of RELATIVES) s.npcs[id] ??= { affinity: data.npcs.find((n) => n.id === id).affinity, history: [], lastTalk: 0, lastFavor: -99, lastInvite: -99 };
  return s;
}

/** MIGRATIONS[n] leva um save da versão n para a n + 1. */
const MIGRATIONS = { 1: migrateV1, 2: migrateV2, 3: migrateV3, 4: migrateV4, 5: migrateV5, 6: migrateV6, 7: migrateV7, 8: migrateV8 };
/** O turno mais longo acaba às 7h do dia seguinte, e ainda tem o caminho de volta. */
const CLOCK_MAX = PASS_OUT + 720;

const isInt = Number.isSafeInteger;
const isObj = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);

/** Confere a estrutura inteira. Devolve a lista de problemas (vazia = válido). */
export function validateState(state, data) {
  const errors = [];
  const isStranger = (id) => data.npcs.some((n) => n.id === id && n.meet);
  const need = (ok, msg) => { if (!ok) errors.push(msg); };
  if (!isObj(state)) return ['O arquivo não contém uma partida.'];
  need(state.version === SAVE_VERSION, 'Versão desconhecida.');
  need(typeof state.name === 'string' && state.name.length > 0 && state.name.length <= 16, 'Nome inválido.');
  need(isInt(state.rng) && state.rng >= 0, 'Seed inválida.');
  need(isInt(state.month) && state.month >= 1 && state.month < 1000, 'Mês inválido.');
  need(isInt(state.day) && state.day >= 1 && state.day <= data.config.days, 'Dia inválido.');
  need(isInt(state.minute) && state.minute >= 0 && state.minute <= CLOCK_MAX && state.period === periodAt(state.minute), 'Horário inválido.');
  need(isInt(state.sleepDebt) && state.sleepDebt >= 0 && isObj(state.duty) && (state.duty.ask === null || isInt(state.duty.ask)) && (state.shift === null || (isObj(state.shift) && state.job?.active && ['from', 'to', 'work'].every((k) => isInt(state.shift[k])) && state.shift.work > 0 && Array.isArray(state.shift.done) && (state.shift.lunch === null || (Array.isArray(state.shift.lunch) && state.shift.lunch.length === 2 && state.shift.lunch.every(isInt))))), 'Rotina inválida.');
  need(isObj(state.attrs) && ATTRIBUTES.every((k) => isInt(state.attrs[k]) && state.attrs[k] >= 0 && state.attrs[k] <= 100), 'Atributos fora dos limites.');
  need(isInt(state.xp) && state.xp >= 0, 'Experiência inválida.');
  need(isInt(state.moneyCents) && state.moneyCents >= 0 && isInt(state.reserveCents) && state.reserveCents >= 0, 'Dinheiro inválido.');
  for (const [field, group] of [['difficulty', 'difficulties'], ['housing', 'housing'], ['personality', 'personalities']]) need(Object.hasOwn(data.config[group], state[field] ?? ''), `Opção inválida: ${field}.`);
const jobs = data.jobs;
  const validJob = (j) => isObj(j) && Object.hasOwn(jobs.kinds, j.kind ?? '') && typeof j.active === 'boolean' && typeof j.title === 'string' && j.title.length <= 40 && isInt(j.salaryCents) && j.salaryCents >= 0
    && isInt(j.level) && j.level >= 0 && j.level <= 9 && Object.hasOwn(jobs.scales, j.scale ?? '') && Object.hasOwn(jobs.shifts, j.shift ?? '') && Object.hasOwn(jobs.modes, j.mode ?? '') && isObj(j.benefits)
    && Object.entries(j.benefits).every(([k, v]) => Object.hasOwn(jobs.benefits, k) && (v === true || (isInt(v) && v >= 0))) && Array.isArray(j.offDays) && isInt(j.offset) && isInt(j.startAbs) && isInt(j.monthsHere)
    && isInt(j.warnings) && isInt(j.env) && Object.keys(JOB_STATS).every((k) => isInt(j[k]) && j[k] >= 0 && j[k] <= 100);
  need(validJob(state.job), 'Emprego inválido.');
  need(MODES.includes(state.mode), 'Modo de jogo inválido.');
  need(isObj(state.study) && typeof state.study.active === 'boolean' && [0, 1, 2].includes(state.study.period), 'Estudos inválidos.');
  need(isObj(state.wallets) && ['va', 'vr'].every((k) => isInt(state.wallets[k]) && state.wallets[k] >= 0), 'Vales inválidos.');
  need(isObj(state.self) && ['clients', 'stock', 'level', 'earnedCents'].every((k) => isInt(state.self[k]) && state.self[k] >= 0) && state.self.level <= 4, 'Negócio inválido.');
  const validVacancy = (v) => isObj(v) && isInt(v.number) && isInt(v.minKnowledge) && isInt(v.minXp) && validJob(v.job);
  need(isObj(state.market) && Array.isArray(state.market.vacancies) && state.market.vacancies.every(validVacancy) && Array.isArray(state.market.applications)
    && state.market.applications.every((a) => isObj(a) && typeof a.id === 'string' && typeof a.status === 'string' && validVacancy(a.vacancy)), 'Vagas inválidas.');
  const talk = state.market?.interview;
  need(talk === null || (isObj(talk) && Array.isArray(talk.questions) && talk.questions.every((q) => data.interviews.some((x) => x.id === q)) && isInt(talk.index) && talk.index >= 0 && talk.index < talk.questions.length && Array.isArray(talk.tones) && state.market.applications.some((a) => a.id === talk.app)), 'Entrevista inválida.');
  need(isObj(state.life) && Array.isArray(state.months) && Array.isArray(state.objectives) && state.objectives.every((o) => Object.hasOwn(OBJECTIVES, o)), 'Histórico inválido.');
  need(isObj(state.look) && Object.entries(LOOKS).every(([k, list]) => (NEW_KEYS.includes(k) && state.look[k] === undefined) || (isInt(state.look[k]) && state.look[k] >= 0 && state.look[k] < list.length)), 'Aparência inválida.');
  const listOf = (arr, test) => Array.isArray(arr) && arr.every(test);
  need(listOf(state.bills, (b) => isObj(b) && typeof b.id === 'string' && typeof b.name === 'string' && isInt(b.cents) && b.cents >= 0 && isInt(b.baseCents) && isInt(b.day) && isInt(b.month)), 'Contas inválidas.');
  need(isObj(state.card) && isInt(state.card.limitCents) && listOf(state.card.charges, (c) => isObj(c) && isInt(c.cents) && c.cents >= 0 && isInt(c.invoice)), 'Cartão inválido.');
  need(listOf(state.debts, (d) => isObj(d) && isInt(d.cents) && d.cents >= 0 && typeof d.dailyRate === 'number'), 'Dívidas inválidas.');
  need(listOf(state.ledger, (l) => isObj(l) && isInt(l.cents) && typeof l.desc === 'string'), 'Extrato inválido.');
  need(listOf(state.items, (i) => data.items.some((x) => x.id === i)), 'Itens inválidos.');
  need(listOf(state.pending, (p) => isObj(p) && ((p.exam && examOn(state, data)) || (['promocao', 'efetivacao'].includes(p.work) && isInt(p.salaryCents)) || (p.invite && state.invites?.plans?.some((x) => x.id === p.invite)) || (p.duty && state.job?.active) || (p.story && state.stories?.active?.some((x) => x.id === p.story)) || (p.meet && isStranger(p.meet) && state.met?.[p.meet] === undefined) || data.events.some((e) => e.id === p.id))), 'Eventos inválidos.');
  const inMonth = (on) => isInt(on) && on > (state.month - 1) * data.config.days - 1 && on <= state.month * data.config.days;
  const validWhen = (x) => isObj(x) && data.invites.some((i) => i.id === x.id) && inMonth(x.on) && isInt(x.at) && x.at >= 0 && x.at < 1440 && typeof x.cheap === 'boolean';
  need(isObj(state.invites) && listOf(state.invites.inbox, validWhen) && isObj(state.invites.seen) && Object.values(state.invites.seen).every(isInt) && isInt(state.invites.last)
    && listOf(state.invites.plans, (p) => validWhen(p) && Array.isArray(p.asked) && (p.guest === null || data.npcs.some((n) => n.id === p.guest))), 'Convites inválidos.');
  const isStory = (id) => data.stories.some((x) => x.id === id);
  need(isObj(state.stories) && listOf(state.stories.plan, (x) => isObj(x) && isStory(x.id) && isInt(x.on)) && listOf(state.stories.active, (x) => { const story = isObj(x) && data.stories.find((y) => y.id === x.id); return !!story && Object.hasOwn(story.stages, x.stage ?? '') && isInt(x.on) && isInt(x.points) && (story.novo ? isStranger(x.who) : x.who === null); })
    && listOf(state.stories.done, (x) => { const story = isObj(x) && data.stories.find((y) => y.id === x.id); return !!story && (x.outcome === 'interrompida' || Object.hasOwn(story.endings, x.outcome ?? '')) && (!story.novo || isStranger(x.who)); }), 'Histórias inválidas.');
  need(listOf(state.memory, (m) => isObj(m) && isInt(m.day) && typeof m.key === 'string' && typeof m.text === 'string' && (m.who === null || data.npcs.some((n) => n.id === m.who))), 'Memória inválida.');
  need(isObj(state.missions) && isObj(state.missions.seen) && listOf(state.missions.items, (m) => isObj(m) && isObj(m.base) && typeof m.ref === 'string' && m.kind === 'obrigacao' && ['aberta', 'feita', 'perdida', 'adiada'].includes(m.state) && (['trabalho', 'aula', 'prova', 'conta', 'convite'].includes(m.type)) && (m.type !== 'convite' || data.invites.some((i) => i.id === m.ref)) && (['trabalho', 'conta', 'modelo'].includes(m.type) || isInt(m.at))), 'Missões inválidas.');
  // Uma emoção nunca pode durar mais do que o jogo daria
  need(isObj(state.moods) && isObj(state.moods.until) && Object.entries(state.moods.until).every(([id, v]) => Object.hasOwn(DURATION, id) && isInt(v) && v >= 0 && v <= nowOf(state) + DURATION[id])
    && listOf(state.moods.seen, (id) => MOOD_IDS.includes(id)), 'Emoções inválidas.');
  need(isObj(state.npcs) && data.npcs.every((n) => isObj(state.npcs[n.id]) && isInt(state.npcs[n.id].affinity) && Array.isArray(state.npcs[n.id].history)), 'Relacionamentos inválidos.');
  need(isObj(state.social) && Object.hasOwn(LOVE, state.social.love ?? '') && typeof state.social.ex === 'boolean' && typeof state.social.together === 'boolean' && Array.isArray(state.social.family) && state.social.family.length === cleanFamily(state.social.family).length
    && (state.social.with === null ? !hasPartner(state.social.love) : typeof state.social.with === 'string' && data.npcs.some((n) => n.id === state.social.with) && canDate(state.social.with) && isObj(state.met) && isKnown(state, state.social.with) && state.social.love !== 'sem_interesse'), 'Vida social inválida.');
  need(Object.hasOwn(GENDERS, state.gender ?? '') && isObj(state.met) && Object.entries(state.met).every(([id, on]) => isStranger(id) && isInt(on)), 'Pessoas conhecidas inválidas.');
  need(isObj(state.people) && Object.entries(state.people).every(([id, p]) => data.npcs.some((n) => n.id === id) && validPerson(p)), 'Personalização inválida.');
  need(isObj(state.tutorial) && ['novo', 'andamento', 'pulado', 'concluido'].includes(state.tutorial.status) && isInt(state.tutorial.step) && state.tutorial.step >= 0, 'Tutorial inválido.');
  need(isObj(state.help) && Array.isArray(state.help.apps) && typeof state.help.bank === 'boolean' && isInt(state.help.last) && isObj(state.help.seen), 'Ajuda inválida.');
  need(isObj(state.chat) && listOf(state.chat.inbox, (c) => isObj(c) && data.chats.some((x) => x.id === c.id)) && Array.isArray(state.chat.done), 'Conversas inválidas.');
  need(isObj(state.stats) && isObj(state.stats.counters) && isObj(state.stats.byCategory) && isObj(state.stats.exams) && Array.isArray(state.stats.decisions) && isObj(state.stats.startAttrs)
    && isObj(state.stats.invites) && ['received', 'accepted', 'refused', 'missed'].every((k) => isInt(state.stats.invites[k])) && isInt(state.stats.impulseCents) && isObj(state.stats.moodDays) && Array.isArray(state.stats.money) && isObj(state.stats.startAffinity), 'Estatísticas inválidas.');
  need(isObj(state.limits) && isObj(state.limits.day) && isObj(state.limits.week) && isObj(state.limits.last), 'Limites inválidos.');
  need(isObj(state.today) && Array.isArray(state.today.notes) && isObj(state.eventDays) && isObj(state.routine), 'Dados do dia inválidos.');
  need(validVida(state.vida, data), 'Vida contínua inválida.');
  for (const f of ['deliveries', 'purchases', 'flags', 'scheduled', 'feed', 'gigs', 'history', 'notifications', 'unlocked', 'salaryMonths', 'paidOnce']) need(Array.isArray(state[f]), `Lista ausente: ${f}.`);
  return errors;
}

/** Confere os ids e os limites do Modo Vida: nada que venha de um arquivo pode apontar para o que não existe. */
function validVida(v, data) {
  const has = (list) => (id) => list.some((x) => x.id === id), npc = has(data.npcs), int = (n) => isInt(n) && n >= 0;
  const all = (list, test) => Array.isArray(list) && list.every(test);
  return isObj(v) && typeof v.on === 'boolean' && isObj(v.seen) && isObj(v.traits) && Object.entries(v.traits).every(([id, n]) => has(data.traits)(id) && int(n) && n <= 1000)
    && isObj(v.fame) && ['social', 'familia', 'cred'].every((k) => int(v.fame[k]) && v.fame[k] <= 100)
    && all(v.later, (x) => isObj(x) && has(data.events)(x.event) && int(x.on) && int(x.made) && int(x.until) && typeof x.from === 'string' && typeof x.choice === 'string' && (x.who === null || npc(x.who)))
    && all(v.rumors, (r) => isObj(r) && all(r.knows, npc) && typeof r.text === 'string' && (r.about === 'eu' || npc(r.about)) && (r.event === null || has(data.events)(r.event)))
    && isObj(v.people) && Object.entries(v.people).every(([id, p]) => npc(id) && isObj(p) && (!p.arc || data.lives.some((a) => a.id === p.arc.id && a.steps[p.arc.step])) && (!p.love || npc(p.love)))
    && all(v.news, (n) => isObj(n) && (n.who === 'eu' || npc(n.who)) && int(n.on)) && all(v.recent, isObj)
    && all(v.subs, has(SUBS)) && isObj(v.invest) && Object.keys(FUNDS).every((id) => int(v.invest[id])) && all(v.loans, (l) => isObj(l) && ['cents', 'months', 'left'].every((k) => int(l[k])) && typeof l.name === 'string' && (l.item === 'acordo' || has(data.items)(l.item) || Object.hasOwn(data.config.housing, l.item)))
    && all(v.dreams, has(data.dreams)) && v.dreams.length <= MAX_DREAMS && all(v.doneDreams, (d) => isObj(d) && has(data.dreams)(d.id) && int(d.on))
    && isObj(v.courses) && Object.entries(v.courses).every(([id, n]) => has(data.courses)(id) && isInt(n) && n >= -1) && int(v.credits) && typeof v.degree === 'boolean'
    && all(v.pets, (p) => isObj(p) && ['cachorro', 'gato'].includes(p.id) && typeof p.name === 'string' && p.name.length <= 20) && all(v.chronicle, (c) => isObj(c) && int(c.on) && typeof c.text === 'string')
    && all(v.places, has(data.trips)) && (v.plan === null || (isObj(v.plan) && ['semana', 'fds'].every((k) => all(v.plan[k], has(data.activities))))) && ['movedMonth', 'loveDays', 'calmDays'].every((k) => int(v[k])) && int(v.dealOn ?? 0) && int(v.peak) && v.peak <= 9;
}

function parse(text, data) {
  let state = JSON.parse(text);
  if ([PREFIX, EXPORT_ID].includes(state?.game)) state = state.state;
  const from = state?.version;
  while (isObj(state) && state.version < SAVE_VERSION && MIGRATIONS[state.version]) {
    try { state = MIGRATIONS[state.version](state, data); } catch { throw new Error('Não consegui converter esta partida antiga.'); }
  }
  const errors = validateState(state, data);
  if (errors.length) throw new Error(errors[0]);
  return { state, from };
}

export class SaveSystem {
  constructor(data, storage) {
    this.data = data;
    this.storage = storage;
  }

  #get(k) { try { return this.storage.getItem(k); } catch { return null; } }
  #set(k, v) { try { this.storage.setItem(k, v); return true; } catch { return false; } }

  /** Grava e guarda a versão anterior como cópia de segurança. */
  save(slot, state) {
    const previous = this.#get(key(slot));
    if (previous) this.#set(backupKey(slot), previous);
    return this.#set(key(slot), JSON.stringify(state));
  }

  /** Lê um slot. Se estiver corrompido, tenta a cópia de segurança. */
  load(slot) {
    const main = this.#get(key(slot));
    const backup = this.#get(backupKey(slot));
    if (!main && !backup) return { ok: false, empty: true };
    for (const [text, recovered] of [[main, false], [backup, true]]) {
      if (!text) continue;
      try {
        const { state, from } = parse(text, this.data);
        const migrated = from < SAVE_VERSION;
        // O arquivo original fica guardado antes de qualquer gravação na versão nova
        if (migrated && !this.#get(migrationKey(slot, from))) this.#set(migrationKey(slot, from), text);
        return { ok: true, state, recovered, migrated };
      } catch { /* tenta a próxima cópia */ }
    }
    return { ok: false, corrupted: true, reason: 'Este save está corrompido e a cópia de segurança também.' };
  }

  remove(slot) { try { this.storage.removeItem(key(slot)); this.storage.removeItem(backupKey(slot)); for (let v = 1; v < SAVE_VERSION; v++) this.storage.removeItem(migrationKey(slot, v)); } catch { /* armazenamento bloqueado */ } }
  exportText(state) { return JSON.stringify({ game: EXPORT_ID, exportedAt: new Date().toISOString(), state }, null, 2); }
  importText(text) {
    if (text.length > SAVE_MAX) return { ok: false, reason: 'Arquivo grande demais para ser um save.' };
    try {
      const { state, from } = parse(text, this.data);
      const reason = importProblem(state, this.data);
      return reason ? { ok: false, reason } : { ok: true, state, migrated: from < SAVE_VERSION };
    }
    catch (e) { return { ok: false, reason: e instanceof SyntaxError ? 'O arquivo não é um JSON válido.' : e.message }; }
  }

  readJson(name, fallback) { try { const v = JSON.parse(this.#get(`${PREFIX}:${name}`)); return isObj(v) ? { ...fallback, ...v } : fallback; } catch { return fallback; } }
  writeJson(name, value) { return this.#set(`${PREFIX}:${name}`, JSON.stringify(value)); }
}
