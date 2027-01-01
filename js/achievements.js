/** Condições das conquistas. Textos e raridades ficam em data/achievements.json. */
import { availableLimit, netWorth } from './economy.js';
import { hasBoss } from './calendar.js';
import { isFamily } from './people.js';
import { scoreOf } from './objectives.js';

const c = (s, k) => s.stats.counters[k] ?? 0;
const ended = (s) => s.finished;
const life = (s, k) => s.life[k] ?? 0;
/** Despesa fixa mensal: é a régua da reserva dos sonhos. */
const monthlyBills = (s) => s.bills.filter((b) => b.month === s.month && b.kind !== 'fatura').reduce((t, b) => t + b.baseCents, 0);

export const RULES = {
  salario_passeio: (s) => s.stats.salaryCents > 0 && s.stats.spentAfterSalaryCents >= s.stats.salaryCents * 0.8,
  hoje_mereco: (s) => c(s, 'delivery') >= 5,
  guerreiro_clt: (s) => s.job.streak >= 10,
  banco_ama: (s) => s.card.everMaxed || availableLimit(s) === 0,
  fitness_janeiro: (s) => ended(s) && s.gym && c(s, 'gym') === 1,
  lenda_onibus: (s) => c(s, 'missedBus') >= 2,
  so_se_vive: (s) => (s.stats.byCategory.lazer ?? 0) > 50000,
  adulto_funcional: (s) => ended(s) && s.stats.lateBills === 0 && s.bills.every((b) => b.paid),
  centavos: (s) => ended(s) && s.moneyCents >= 0 && s.moneyCents <= 100,
  fantasma: (s) => (s.stats.counters.maxRefused ?? 0) >= 5,
  academico: (s) => ['p1', 'pi', 'p2'].every((e) => (s.stats.exams[e] ?? 0) >= 6),
  mae_avisou: (s) => c(s, 'regrets') >= 1,
  milagre: (s) => ended(s) && s.moneyCents > 0 && netWorth(s) > 0 && s.bills.every((b) => b.paid),
  primeiro_dia: (s) => s.month > 1 || s.day > 1,
  meio_mes: (s) => s.month > 1 || s.day >= 15,
  fim_mes: ended,
  reserva: (s) => s.reserveCents >= 50000,
  chef: (s) => c(s, 'cooked') >= 15,
  rato_academia: (s) => c(s, 'gym') >= 8,
  nerd: (s) => s.attrs.knowledge >= 90,
  promovido: (s) => s.flags.includes('promovido'),
  namoro: (s) => (s.flags.includes('namoro') && !s.social.together) || s.flags.includes('oficializou'),
  superei: (s) => s.flags.includes('superou') || s.flags.includes('viradaPagina'),
  melhor_amigo: (s) => Object.entries(s.npcs).some(([id, n]) => !isFamily(id) && n.affinity >= 90),
  filho_ano: (s) => s.npcs.mae.affinity >= 90,
  influencer: (s) => c(s, 'posts') >= 10,
  balada3: (s) => c(s, 'clubs') >= 3,
  zen: (s) => s.history.at(-1)?.attrs.stress <= 8,
  casa_nova: (s) => s.items.length >= 5,
  parcelou: (s) => c(s, 'tenTimes') >= 1,
  demitido: (s) => s.job.everFired,
  recomeco: (s) => s.flags.includes('recolocado'),
  caos: (s) => ended(s) && s.difficulty === 'caotico',
  // Os ids antigos continuam os mesmos, para ninguém perder conquista. A meta é que passou a caber em 30 dias
  segundo_mes: (s) => s.history.length >= 7 && s.history.slice(-7).every((d) => d.attrs.happiness >= 70 && d.attrs.health >= 70 && d.attrs.energy >= 40 && d.attrs.stress <= 35 && d.attrs.social >= 40),
  caramelo: (s) => s.flags.includes('caramelo'),
  cansado_liso: (s) => ended(s) && hasBoss(s) && s.moneyCents < 5000,
  patrimonio: (s) => ended(s) && hasBoss(s) && !s.stats.absences && !life(s, 'hired') && s.stats.workedDays >= 15,
  noturno: (s) => life(s, 'nightWork') >= 1,
  salario_emocional: (s) => life(s, 'unpaidDuty') >= 1,
  rh_conhece: (s) => life(s, 'warnings') >= 3,
  sextou: (s) => life(s, 'saturdays') >= 3,
  pj: (s) => s.self.earnedCents >= 500000,
  herdeiro: (s) => s.startedInDebt === true,
  sonho: (s) => monthlyBills(s) > 0 && s.reserveCents >= monthlyBills(s),
  cafe: (s) => life(s, 'coffee') >= 1,
  inimigo61: (s) => life(s, 'left61') >= 1,
  familia_firma: (s) => life(s, 'extraHours') >= 5,
  nao_para: (s) => life(s, 'offWork') >= 1,
  contratado: (s) => life(s, 'hired') >= 1,
  chefia: (s) => ended(s) && hasBoss(s) && life(s, 'promotions') >= 1 && s.job.prod >= 80,
  nota_s: (s) => ended(s) && scoreOf(s).rank === 'S',
  pix_ferias: (s) => new Set(s.ledger.filter((l) => l.month === s.month && l.cents < 0).map((l) => l.day)).size >= 22,
  presenca: (s) => s.stats.invites.accepted >= 8,
  extrato: (s) => s.stats.impulseCents >= 30000,
  economizei: (s) => ended(s) && s.stats.invites.refused + s.stats.invites.missed >= 7 && s.moneyCents + s.reserveCents >= 100000 && s.attrs.social < 40,
  memorias: (s) => ended(s) && netWorth(s) < 0 && s.attrs.happiness >= 80,
  romantico: (s) => c(s, 'romance') >= 4,
  func_falido: (s) => ended(s) && hasBoss(s) && s.job.prod >= 75 && !s.stats.absences && s.moneyCents + s.reserveCents < 15000,
  historia: (s) => c(s, 'roles') >= 12,
  primeiro_oi: (s) => Object.values(s.met).filter(Boolean).length >= 1,
  rodinha: (s) => Object.values(s.met).filter(Boolean).length >= 5,
  sentiu_tudo: (s) => s.moods.seen.length >= 16,
};

/** Desbloqueia o que foi cumprido agora e devolve só as novidades desta partida. */
export function checkAchievements(state) {
  const fresh = Object.keys(RULES).filter((id) => !state.unlocked.includes(id) && RULES[id](state));
  state.unlocked.push(...fresh);
  return fresh;
}
