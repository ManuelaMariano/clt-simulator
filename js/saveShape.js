/**
 * Tipos esperados em um save importado. Um arquivo pode vir de qualquer lugar, então cada campo é conferido
 * antes de chegar às telas. Vale só para importação: a partida que já está no navegador continua abrindo como antes.
 * Campos ausentes ou desconhecidos não reprovam o arquivo, para aceitar saves de outras versões.
 */
const int = (v) => Number.isSafeInteger(v);
const num = (v) => Number.isFinite(v);
const bool = (v) => typeof v === 'boolean';
const text = (v) => typeof v === 'string' && v.length <= 600;
const id = (v) => typeof v === 'string' && /^[\p{L}\p{N}_:.-]{0,80}$/u.test(v);
const maybe = (shape) => ({ maybe: shape });
const list = (shape, max = 5000) => ({ list: shape, max });
const map = (shape) => ({ map: shape });

const attrs = map(int);
const charge = { cents: int, desc: text, invoice: int };
const job = {
  absences: int, active: bool, benefitsCut: bool, burnout: int, env: int, everFired: bool, growth: int, kind: id, level: int, mode: id, monthsHere: int, number: maybe(int), offDays: list(int, 7), offset: int,
  prod: int, promotedAbs: int, raiseAbs: int, refusedAbs: int, salaryCents: int, satisfaction: int, scale: id, shift: id, stability: int, startAbs: int, streak: int, team: int, title: text,
  vacation: maybe({ from: int, to: int }), vacationYear: int, warnings: int, was61: bool, yearMonths: int,
};
const vacancy = { job, minKnowledge: int, minXp: int, number: int };
const SHAPE = {
  age: maybe(num), autoPay: bool, createdAt: text, day: int, delayedMonth: maybe(int), eventsToday: int, finished: bool, gym: bool, month: int, minute: int, period: int, place: id, portions: int, posted: bool,
  refusedStreak: int, seed: text, sleep: maybe(int), startedInDebt: bool, travel: id, tutorialDone: bool, sleepDebt: int,
  duty: { ask: maybe(int), notice: bool, out: bool }, shift: maybe({ from: int, to: int, work: int, lunch: maybe(list(int, 2)), ate: bool, done: list(id, 20), extra: bool }),
  attrs, job, eventDays: map(int), life: map(int), wallets: map(int), self: map(int), limits: map(map(int)),
  bills: list({ baseCents: int, cents: int, charges: list(charge), day: int, id: text, kind: id, late: bool, month: int, name: text, paid: bool, debitFailedOn: maybe(int) }),
  card: { charges: list(charge), everMaxed: bool, limitCents: int },
  chat: { done: list(id), inbox: list({ day: int, id, month: int }) },
  custom: maybe({ bills: map(int), cardLimitCents: int, debtCents: int, moneyCents: int, relationship: bool, transport: id }),
  debts: list({ cents: int, dailyRate: num, desc: text, id: text, loan: bool }),
  deliveries: list({ item: id, purchase: maybe(text), arrives: int }), purchases: list({ id: text, item: id, totalCents: int, method: id }),
  feed: list({ day: int, likes: int, month: int, text, who: text, me: bool }),
  gender: id, met: map(int), social: { love: id, ex: bool, together: bool, with: maybe(id), family: list(id, 8) },
  flags: list(id), gigs: list(id), items: list(id), unlocked: list(id), objectives: list(id), paidOnce: list(text), salaryMonths: list(int),
  help: { apps: list(id), bank: bool, last: int, seen: map(int) },
  history: list({ attrs, balance: int, day: int }),
  ledger: list({ balance: int, category: id, cents: int, day: int, desc: text, method: id, month: int, minute: int }, 20000),
  market: {
    applications: list({ chance: num, closed: int, id: text, negotiated: bool, on: int, points: num, status: id, until: int, vacancy }), helpMonth: int, number: int, vacancies: list(vacancy, 100),
    interview: maybe({ app: text, index: int, points: num, questions: list(id, 20), reply: text, tones: list(id, 20) }),
  },
  months: list({ ending: id, incomeCents: int, lateBills: int, month: int, netCents: int, salaryCents: int, spentCents: int, title: text, workedDays: int, score: int, rank: id, study: id, average: num, patrimony: int, top: maybe(id), delivery: int, roles: int, met: int, traits: map(int), attrs, best: text, byCategory: map(int), crises: int }, 400),
  invites: { inbox: list({ id, on: int, at: int, cheap: bool, tried: bool, moved: bool }, 20), last: int, plans: list({ id, on: int, at: int, cheap: bool, guest: maybe(id), asked: list(id, 20) }, 20), seen: map(int) },
  memory: list({ day: int, key: id, who: maybe(id), text }, 100),
  missions: { done: int, missed: int, seen: map(int), items: list({ id: text, type: id, ref: text, at: maybe(int), kind: id, state: id, base: map(int) }, 20) },
  stories: { last: int, plan: list({ id, on: int }, 20), active: list({ id, stage: id, on: int, points: int, who: maybe(id) }, 10), done: list({ id, outcome: id, day: int, month: int, who: maybe(id) }, 80) },
  moods: { until: map(int), seen: list(id, 100) },
  notifications: list({ app: id, bill: maybe(text), invite: maybe(id), day: int, text }),
  npcs: map({ affinity: int, history: list({ amount: int, day: int, month: int, text }), lastFavor: int, lastInvite: int, lastTalk: int, lastSorry: int, lastFlirt: int, lastAsk: int, said: list(int, 10) }),
  pending: list({ exam: bool, id, invite: id, meet: id, hello: bool, duty: id, story: id, salaryCents: int, work: id, later: text, who: id }),
  routine: { ask: bool, eat: bool, night: id, pay: bool, work: id, jobs: bool },
  scheduled: list({ event: id, on: int }),
  stats: {
    absences: int, byCategory: map(int), counters: map(int), decisions: list({ choice: text, day: int, impact: num, result: text, title: text }), exams: map(num), incomeCents: int, lateBills: int,
    salaryCents: int, spentAfterSalaryCents: int, spentCents: int, startAttrs: attrs, startMoneyCents: int, startNetCents: int, studySessions: int, workedDays: int,
    invites: map(int), impulseCents: int, moodDays: map(int), startAffinity: map(int), money: list({ day: int, title: text, choice: text, cents: int, gain: int, saved: int }),
  },
  summary: maybe({ attrs, balanceCents: int, day: int, incomeCents: int, month: int, notes: list(text), spentCents: int, slept: int, bed: int, missions: list({ title: text, kind: id, state: id }, 20), people: list({ id, amount: int }, 10), decisions: list({ title: text, choice: text }, 10), traits: list({ id, from: int, to: int }, 40) }),
  vida: {
    on: bool, later: list({ id: text, event: id, from: text, choice: text, who: maybe(id), made: int, on: int, until: int, chance: num, state: id }, 80), seen: map(int), recent: list({ id, cat: id, on: int }, 20), traits: map(int), traitStart: map(int), fame: map(int),
    rumors: list({ id: text, about: id, text, knows: list(id, 30), target: maybe(id), event: maybe(id), bad: bool, area: id, on: int, state: id, asked: bool }, 20),
    people: map({ job: text, goal: text, mood: text, away: text, love: maybe(id), done: list(id, 20), free: int, arc: { id, step: id, on: int, other: maybe(id) } }),
    news: list({ id: text, who: id, kind: id, text, post: maybe(text), tone: id, on: int, liked: bool, replied: text, likes: int, fans: list(id, 5) }, 80), subs: list(id, 10),
    loans: list({ item: id, name: text, cents: int, months: int, left: int, from: int }, 12), invest: map(int), earned: int, yields: map(int), dreams: list(id, 5), doneDreams: list({ id, on: int }, 40), courses: map(int), credits: int, degree: bool,
    pets: list({ id, name: text, since: int }, 5), chronicle: list({ on: int, text, kind: id, big: bool, posted: bool }, 200), movedMonth: int, dealOn: int, peak: int, loveDays: int, loveWho: id, calmDays: int, places: list(id, 20), plan: maybe({ semana: list(id, 6), fds: list(id, 6) }), decor: map(int), talks: map(int),
  },
  today: { base: map(int), attrs, incomeCents: int, moneyCents: int, notes: list(text), spentCents: int },
};

const isObj = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
const FORBIDDEN = ['__proto__', 'constructor', 'prototype'];

/** Caminho do primeiro campo com tipo errado, ou ''. */
function wrong(value, shape, path) {
  if (typeof shape === 'function') return shape(value) ? '' : path;
  if (shape.maybe) return value === null ? '' : wrong(value, shape.maybe, path);
  if (shape.list) {
    if (!Array.isArray(value) || value.length > shape.max) return path;
    for (const v of value) { const bad = wrong(v, shape.list, path); if (bad) return bad; }
    return '';
  }
  if (!isObj(value)) return path;
  for (const k of FORBIDDEN) if (Object.hasOwn(value, k)) return path;
  const entries = shape.map ? Object.keys(value).map((k) => [k, shape.map]) : Object.entries(shape);
  for (const [k, inner] of entries) {
    if (!Object.hasOwn(value, k)) continue;
    const bad = wrong(value[k], inner, path ? `${path}.${k}` : k);
    if (bad) return bad;
  }
  return '';
}

/** Confere um save importado. Devolve o motivo da recusa, ou ''. */
export function importProblem(state, data) {
  const field = wrong(state, SHAPE, '');
  if (field) return `O arquivo tem um dado inválido: ${field.slice(0, 60)}.`;
  if (!data.activities.some((a) => [a.place].flat().includes(state.place))) return 'O arquivo tem um lugar desconhecido.';
  if (state.scheduled.some((x) => !data.events.some((e) => e.id === x.event))) return 'O arquivo tem um evento desconhecido.';
  if (state.deliveries.some((d) => !data.items.some((i) => i.id === d.item)) || state.purchases.some((d) => !data.items.some((i) => i.id === d.item))) return 'O arquivo tem um item desconhecido.';
  return '';
}
