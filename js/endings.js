/** Finais e retrospectiva do mês. */
import { netWorth } from './economy.js';
import { scoreOf } from './objectives.js';

export const ENDINGS = {
  mae: ['Voltei pra casa da minha mãe', 'O quarto continua igual, com o mesmo pôster e a mesma colcha. Ela fez bolo.'],
  serasa: ['Serasa me conhece pelo nome', 'Eles ligam todo dia. Já sabem do seu cachorro, do seu signo e da sua situação.'],
  endividado: ['Endividado(a) profissional', 'Você terminou o mês. O mês seguinte já começou devendo.'],
  equilibrio: ['Equilíbrio perfeito', 'Contas pagas, cabeça em paz e até uma vida social. Cientistas querem estudar você.'],
  ceo: ['Futuro(a) CEO', 'Reputação lá no alto e currículo tinindo. Só não esquece dos amigos quando tiver crachá dourado.'],
  rico: ['Rico(a) e infeliz', 'A conta está linda. Você, nem tanto. Dinheiro não ri das suas piadas.'],
  roles: ['Lenda dos rolês', 'Metade da cidade te conhece. A outra metade te deve uma foto.'],
  adulto: ['Adulto(a) responsável', 'Tudo pago em dia. Você separou até o lixo reciclável. Quem é você?'],
  sobrevivente: ['Sobrevivente do capitalismo', 'Não foi bonito, não foi fácil, mas foi. E mês que vem tem mais.'],
};

export function endingOf(state) {
  const { attrs: a, stats } = state;
  const net = netWorth(state);
  const base = Math.max(state.stats.salaryCents, 140000);
  const unpaid = state.bills.filter((b) => !b.paid);
  if (net < -base * 0.6 || (state.housing !== 'pais' && unpaid.some((b) => b.kind === 'aluguel'))) return 'mae';
  if (unpaid.length >= 2 || stats.lateBills >= 4) return 'serasa';
  if (net < 0) return 'endividado';
  const grades = Object.values(stats.exams);
  const passing = !state.study.active || (grades.length > 0 && grades.reduce((x, y) => x + y, 0) / grades.length >= 6);
  if (passing && !stats.lateBills && !unpaid.length && a.energy >= 45 && a.happiness >= 65 && a.health >= 65 && a.stress <= 40) return 'equilibrio';
  if (a.reputation >= 80 && ((state.life.promotions ?? 0) >= 1 || state.job.level >= 5 || a.knowledge >= 70)) return 'ceo';
  if (net >= base * 0.4 && a.happiness < 45) return 'rico';
  if ((stats.counters.roles ?? 0) >= 8) return 'roles';
  if (!stats.lateBills && !unpaid.length) return 'adulto';
  return 'sobrevivente';
}

/** Vitória: terminar o mês com tudo pago e sem dever mais do que tem. */
export const isVictory = (state) => state.bills.every((b) => b.paid) && netWorth(state) >= 0;

/** Linha do histórico mensal. */
export const monthRecord = (state, title) => ({ month: state.month, incomeCents: state.stats.incomeCents, spentCents: state.stats.spentCents, netCents: netWorth(state), salaryCents: state.job.active ? state.job.salaryCents : 0, title, workedDays: state.stats.workedDays, lateBills: state.stats.lateBills, ending: endingOf(state) });

/** Soma os meses de cada ano para as estatísticas anuais. */
export function yearlyStats(months) {
  const years = new Map();
  for (const m of months) {
    const year = Math.floor((m.month - 1) / 12) + 1;
    const y = years.get(year) ?? { year, months: 0, incomeCents: 0, spentCents: 0, workedDays: 0, lateBills: 0, netCents: 0, firstSalaryCents: m.salaryCents };
    y.months += 1; y.incomeCents += m.incomeCents; y.spentCents += m.spentCents; y.workedDays += m.workedDays; y.lateBills += m.lateBills; y.netCents = m.netCents; y.salaryCents = m.salaryCents;
    years.set(year, y);
  }
  return [...years.values()];
}

export function retrospective(state) {
  const s = state.stats;
  const id = endingOf(state);
  return {
    id, title: ENDINGS[id][0], text: ENDINGS[id][1], victory: isVictory(state),
    incomeCents: s.incomeCents, spentCents: s.spentCents, leftCents: state.moneyCents + state.reserveCents, netCents: netWorth(state),
    score: state.mode === 'desafio' ? scoreOf(state) : null,
    categories: Object.entries(s.byCategory).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]),
    roles: s.counters.roles ?? 0, workedDays: s.workedDays, studyHours: s.studySessions * 3, absences: s.absences, exams: { ...s.exams },
    attrs: state.attrs, startAttrs: s.startAttrs, history: state.history,
    decisions: [...s.decisions].sort((x, y) => y.impact - x.impact).slice(0, 4), unlocked: state.unlocked,
  };
}
