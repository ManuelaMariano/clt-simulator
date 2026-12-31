/**
 * As quatro semanas da partida. Cada fase muda o tom dos acontecimentos e libera coisas novas.
 * Só pesa o sorteio: nada aqui obriga um evento a acontecer.
 */
import { absoluteDay } from './calendar.js';

export const PHASES = [
  { id: 'adaptacao', name: 'Adaptação', from: 1, to: 7, text: 'Aprenda a sua rotina e conheça gente.', weights: { negative: 0.7, positive: 1.1 } },
  { id: 'oportunidades', name: 'Oportunidades', from: 8, to: 14, text: 'Aparecem convites, propostas e escolhas.', weights: { positive: 1.4 } },
  { id: 'consequencias', name: 'Consequências', from: 15, to: 21, text: 'O que você decidiu começa a voltar.', weights: { negative: 1.15, echo: 2 } },
  { id: 'final', name: 'Reta final', from: 22, to: 30, text: 'Últimos dias para fechar o mês do seu jeito.', weights: { negative: 1.2, echo: 2.5 } },
];
export const phaseOf = (day) => PHASES.find((p) => day <= p.to) ?? PHASES.at(-1);
/** Peso da fase para um evento: o tom dele e se nasceu de algo que você fez. */
export function phaseWeight(state, event) {
  // As quatro semanas são do primeiro mês. Depois, o que você fez continua pesando, sem fase
  if (state.vida.on) return event.conditions.memory ? 6 : 1;
  const { weights } = phaseOf(state.day);
  return (weights[event.tone] ?? 1) * (event.conditions.memory ? 6 * (weights.echo ?? 1) : 1);
}

/** O que falta para liberar uma atividade ou uma ação. Vazio quando já está liberada. */
export function lockedBy(state, unlock) {
  if (!unlock) return '';
  if (unlock.day && absoluteDay(state.month, state.day) < unlock.day) return `Libera no dia ${unlock.day}.`;
  if (unlock.count) { const [key, n, what] = unlock.count; const have = state.life[key] ?? 0; if (have < n) return `Libera depois de ${what} (${have} de ${n}).`; }
  if (unlock.knowledge && state.attrs.knowledge < unlock.knowledge) return `Pede ${unlock.knowledge} de conhecimento. Você tem ${state.attrs.knowledge}.`;
  if (unlock.met && Object.keys(state.met).length < unlock.met) return `Libera quando você conhecer ${unlock.met} pessoas novas (${Object.keys(state.met).length} de ${unlock.met}).`;
  return '';
}
/** O que abre exatamente neste dia, para o resumo da manhã. */
export const opensOn = (data, day) => data.activities.filter((a) => a.unlock?.day === day);
