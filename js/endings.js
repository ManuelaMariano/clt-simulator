/** Finais e retrospectiva do mês. */
import { netWorth } from './economy.js';
import { scoreOf } from './objectives.js';
import { isKnown } from './people.js';
import { bondOf } from './relationships.js';

export const ENDINGS = {
  mae: ['Voltei pra casa da minha mãe', 'O quarto continua igual, com o mesmo pôster e a mesma colcha. Ela fez bolo.'],
  serasa: ['Serasa me conhece pelo nome', 'Eles ligam todo dia. Já sabem do seu cachorro, do seu signo e da sua situação.'],
  endividado: ['Endividado(a) profissional', 'Você terminou o mês. O mês seguinte já começou devendo.'],
  equilibrio: ['Equilíbrio perfeito', 'Contas pagas, cabeça em paz e até uma vida social. Cientistas querem estudar você.'],
  ceo: ['Futuro(a) CEO', 'Reputação lá no alto e currículo tinindo. Só não esquece dos amigos quando tiver crachá dourado.'],
  rico: ['Rico(a) e infeliz', 'A conta está linda. Você, nem tanto. Dinheiro não ri das suas piadas.'],
  roles: ['Lenda dos rolês', 'Metade da cidade te conhece. A outra metade te deve uma foto.'],
  adulto: ['Adulto(a) responsável', 'Tudo pago em dia. Você separou até o lixo reciclável. Quem é você?'],
  memorias: ['Patrimônio negativo, memórias positivas', 'O extrato chora, mas o rolo da câmera sorri. Você deve dinheiro para o banco e histórias para ninguém.'],
  consumista: ['Colecionador(a) de promoções', 'Você economizou muito em coisas de que não precisava. O armário agradece. O saldo, não.'],
  eremita: ['Eremita com saldo', 'Dinheiro na conta, silêncio no celular. Você venceu o capitalismo e perdeu o grupo do churrasco.'],
  romance: ['Amor em tempos de boleto', 'As contas chegaram juntas. Vocês também. No fim, dividir a pizza saiu mais barato.'],
  firma: ['A firma é a minha família', 'Você sabe a senha do Wi-Fi, o nome do porteiro e o barulho da impressora. Da sua sala, você lembra pouco.'],
  paz: ['Liso(a) e em paz', 'Sobrou quase nada na conta e sobrou calma em você. Tem gente que paga caro por isso.'],
  sobrevivente: ['Sobrevivente do capitalismo', 'Não foi bonito, não foi fácil, mas foi. E mês que vem tem mais.'],
};

/** A primeira condição cumprida vale. Vai do que aperta mais para o que é só jeito de viver. */
export function endingOf(state) {
  const { attrs: a, stats } = state;
  const net = netWorth(state);
  const base = Math.max(state.stats.salaryCents, 140000);
  const unpaid = state.bills.filter((b) => !b.paid);
  const homeless = state.housing !== 'pais' && unpaid.some((b) => b.kind === 'aluguel');
  const roles = stats.counters.roles ?? 0;
  const { accepted = 0, refused = 0, missed = 0 } = stats.invites ?? {};
  if (net < 0 && !homeless && a.happiness >= 80 && roles >= 8) return 'memorias';
  if (net < -base * 0.6 || homeless) return 'mae';
  if (unpaid.length >= 2 || stats.lateBills >= 4) return 'serasa';
  if (net < base * 0.1 && (stats.impulseCents ?? 0) >= 50000) return 'consumista';
  if (net < 0) return 'endividado';
  if (net >= base * 0.4 && a.social < 30 && refused + missed > accepted) return 'eremita';
  if ((stats.counters.romance ?? 0) >= 4 && state.npcs[state.social.with]?.affinity >= 85) return 'romance';
  const grades = Object.values(stats.exams);
  const passing = !state.study.active || (grades.length > 0 && grades.reduce((x, y) => x + y, 0) / grades.length >= 6);
  if (passing && !stats.lateBills && !unpaid.length && a.energy >= 45 && a.happiness >= 65 && a.health >= 65 && a.social >= 40 && a.stress <= 40) return 'equilibrio';
  if (a.reputation >= 80 && ((state.life.promotions ?? 0) >= 1 || state.job.level >= 5 || a.knowledge >= 70)) return 'ceo';
  if (net >= base * 0.4 && a.happiness < 45) return 'rico';
  if (roles >= 8) return 'roles';
  if ((stats.counters.extraHours ?? 0) + (stats.counters.offWork ?? 0) >= 5) return 'firma';
  if (net < 30000 && a.stress <= 30 && a.happiness >= 60 && !unpaid.length) return 'paz';
  if (!stats.lateBills && !unpaid.length) return 'adulto';
  return 'sobrevivente';
}

/** Vitória: terminar o mês com tudo pago e sem dever mais do que tem. */
export const isVictory = (state) => state.bills.every((b) => b.paid) && netWorth(state) >= 0;

/** Linha do histórico mensal. */
export const monthRecord = (state, title) => ({ month: state.month, incomeCents: state.stats.incomeCents, spentCents: state.stats.spentCents, netCents: netWorth(state), salaryCents: state.job.active ? state.job.salaryCents : 0, title, workedDays: state.stats.workedDays, lateBills: state.stats.lateBills, ending: endingOf(state), score: scoreOf(state).total, rank: scoreOf(state).rank });

/** Soma os meses de cada ano para o histórico de partidas antigas, que passavam do dia 30. */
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

/** Título que acompanha a nota: a nota diz quanto, o título diz como. */
const TITLES = { S: 'Lenda viva da CLT', A: 'Gente grande de verdade', B: 'Quase lá, com café', C: 'Sobrevivente com desconto', D: 'Aprendiz de boleto' };

/** Quanto uma decisão valeu. Um ponto de bem-estar equivale a R$ 2,50; gasto evitado conta pela metade. */
const worthOf = (m) => m.gain * 250 + m.cents + m.saved * 0.5;
export function moneyMoments(list = []) {
  if (!list.length) return { best: null, worst: null };
  const sorted = [...list].sort((x, y) => worthOf(y) - worthOf(x));
  const [best] = sorted, worst = sorted.at(-1);
  return { best: worthOf(best) > 0 ? best : null, worst: worst !== best && worthOf(worst) < 0 ? worst : null };
}

export function retrospective(state) {
  const s = state.stats;
  const id = endingOf(state);
  const bills = state.bills.filter((b) => b.month === state.month);
  const score = scoreOf(state);
  const [mood = null] = Object.entries(s.moodDays).sort((x, y) => y[1] - x[1])[0] ?? [];
  return {
    id, title: ENDINGS[id][0], text: ENDINGS[id][1], victory: isVictory(state),
    incomeCents: s.incomeCents, spentCents: s.spentCents, leftCents: state.moneyCents + state.reserveCents, netCents: netWorth(state),
    debtCents: state.debts.reduce((t, d) => t + d.cents, 0) + state.bills.filter((b) => !b.paid).reduce((t, b) => t + b.cents, 0) + state.card.charges.reduce((t, c) => t + c.cents, 0),
    billsPaid: bills.filter((b) => b.paid).length, billsTotal: bills.length, lateBills: s.lateBills,
    leisureCents: s.byCategory.lazer ?? 0, impulseCents: s.impulseCents, invites: { ...s.invites },
    bonds: Object.entries(state.npcs).filter(([n]) => isKnown(state, n)).map(([n, r]) => ({ id: n, from: s.startAffinity[n] ?? r.affinity, to: r.affinity })).filter((b) => b.to !== b.from).sort((x, y) => (y.to - y.from) - (x.to - x.from)),
    mood, moodDays: s.moodDays[mood] ?? 0, par: state.social.with, bond: state.social.with ? bondOf(state, state.social.with) : '', newPeople: Object.values(state.met).filter(Boolean).length, moodsSeen: state.moods.seen.length, money: moneyMoments(s.money),
    score, rankTitle: TITLES[score.rank],
    categories: Object.entries(s.byCategory).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]),
    roles: s.counters.roles ?? 0, workedDays: s.workedDays, studyHours: s.studySessions * 3, absences: s.absences, exams: { ...s.exams },
    attrs: state.attrs, startAttrs: s.startAttrs, history: state.history,
    decisions: [...s.decisions].sort((x, y) => y.impact - x.impact).slice(0, 4), unlocked: state.unlocked,
  };
}
