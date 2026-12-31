/** Objetivos do mês, pontuação e classificação. */
import { hashSeed, random } from './rng.js';
import { hasBoss } from './calendar.js';
import { netWorth } from './economy.js';
import { clamp } from './gameState.js';

const c = (s, k) => s.stats.counters[k] ?? 0;
export const OBJECTIVES = {
  reserva: { text: 'Terminar com R$ 300 na reserva', done: (s) => s.reserveCents >= 30000 },
  feliz: { text: 'Terminar com 65 de felicidade', done: (s) => s.attrs.happiness >= 65 },
  saude: { text: 'Terminar com 75 de saúde', done: (s) => s.attrs.health >= 75 },
  calmo: { text: 'Terminar com até 35 de estresse', done: (s) => s.attrs.stress <= 35 },
  pontual: { text: 'Não atrasar nenhuma conta', done: (s) => s.stats.lateBills === 0 },
  roles: { text: 'Ir a três rolês', done: (s) => c(s, 'roles') >= 3 },
  estudos: { text: 'Estudar oito vezes', done: (s) => s.stats.studySessions >= 8 },
  provas: { text: 'Passar em duas avaliações', when: (s) => s.study.active, done: (s) => Object.values(s.stats.exams).filter((g) => g >= 6).length >= 2 },
  assiduo: { text: 'Não faltar ao trabalho', when: hasBoss, done: (s) => s.stats.absences === 0 },
  produtivo: { text: 'Terminar com 75 de produtividade', when: hasBoss, done: (s) => s.job.active && s.job.prod >= 75 },
  clientes: { text: 'Chegar a 60 de clientela', when: (s) => s.job.active && !hasBoss(s), done: (s) => s.self.clients >= 60 },
  emprego: { text: 'Conseguir um emprego', when: (s) => !s.job.active, done: (s) => c(s, 'hired') >= 1 },
  entrevista: { text: 'Fazer uma entrevista', when: (s) => !s.job.active, done: (s) => c(s, 'interviews') >= 1 },
  chef: { text: 'Cozinhar doze vezes', done: (s) => c(s, 'cooked') >= 12 },
};

/** Três objetivos sorteados pela seed, sem mexer no sorteio principal da partida. */
export function pickObjectives(state) {
  const holder = { rng: hashSeed(`${state.seed}:objetivos${state.month > 1 ? `:${state.month}` : ''}`) };
  const pool = Object.keys(OBJECTIVES).filter((id) => OBJECTIVES[id].when?.(state) ?? true);
  const list = [];
  if (!state.job.active) list.push(...pool.splice(pool.indexOf('emprego'), 1));
  while (list.length < 3) list.push(...pool.splice(Math.floor(random(holder) * pool.length), 1));
  return list;
}

/** Mínimos no dia 30 para a nota S. */
export const S_LIFE = { happiness: 50, social: 35 };
const RANKS = [[900, 'S'], [780, 'A'], [620, 'B'], [430, 'C'], [0, 'D']];

/** Até 150 pontos: desempenho para quem tem chefe, clientela para quem não tem, movimento para quem procura. */
function careerPoints(s) {
  if (hasBoss(s)) return Math.round(clamp((s.job.prod + s.job.stability) / 1.2 - s.job.warnings * 15 - s.stats.absences * 10, 0, 150));
  if (s.job.active) return Math.round(clamp(s.self.clients * 1.6 + s.self.level * 15, 0, 150));
  return clamp((s.stats.counters.interviews ?? 0) * 35, 0, 90);
}

/** Média do mês entre o dia final e todos os outros: um fim de semana bom não apaga três semanas ruins. */
function wellbeing(state) {
  const of = (a) => (a.happiness * 1.5 + a.social * 1.5 + a.health + a.energy * 0.5 + (100 - a.stress)) / 5.5;
  const days = state.history.map((h) => h.attrs).filter(Boolean);
  const month = days.length ? days.reduce((t, a) => t + of(a), 0) / days.length : of(state.attrs);
  return (month * 0.6 + of(state.attrs) * 0.4) / 100;
}

/** De 0 a 1000: dinheiro 200, bem-estar 250 (felicidade e vida social pesam mais), contas 150, carreira 150 e objetivos 250, ajustados pela dificuldade. */
export function scoreOf(state) {
  const { stats } = state;
  const gain = netWorth(state) - (stats.startNetCents ?? stats.startMoneyCents);
  const unpaid = state.bills.filter((b) => !b.paid).length;
  const done = state.objectives.filter((id) => OBJECTIVES[id]?.done(state));
  const parts = {
    dinheiro: Math.round(clamp(60 + (gain / Math.max(stats.salaryCents, 150000)) * 210, 0, 200)),
    'bem-estar': Math.round(wellbeing(state) * 250),
    contas: clamp(150 - stats.lateBills * 40 - unpaid * 50, 0, 150),
    carreira: careerPoints(state),
    objetivos: Math.round((done.length / Math.max(1, state.objectives.length)) * 250),
  };
  const factor = { facil: 0.9, normal: 1, dificil: 1.08, caotico: 1.12 }[state.difficulty];
  const total = Math.min(1000, Math.round(Object.values(parts).reduce((x, y) => x + y, 0) * factor));
  // A nota máxima pede uma vida, não só um saldo: quem termina só ou infeliz para no A
  const lived = state.attrs.social >= S_LIFE.social && state.attrs.happiness >= S_LIFE.happiness;
  const rank = RANKS.find(([min]) => total >= min)[1];
  return { total, rank: rank === 'S' && !lived ? 'A' : rank, heldBack: rank === 'S' && !lived, parts, done };
}
