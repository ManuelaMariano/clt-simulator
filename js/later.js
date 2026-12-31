/**
 * Efeito borboleta: o que uma decisão deixou marcado para depois. Cada item guarda a decisão, quem estava nela, quando pode voltar,
 * o que precisa ser verdade para voltar e como terminou. Nada aqui muda um número: quem muda é o evento que volta.
 */
import { absoluteDay } from './calendar.js';
import { random, randomInt } from './rng.js';

/** Quanto tempo um acontecimento espera a condição certa antes de deixar para lá. */
const PATIENCE = 45, KEEP = 60;
const today = (s) => absoluteDay(s.month, s.day);

/** Marca o que uma escolha pode trazer. `after` é o intervalo em dias; `chance`, a de acontecer; `when`, o que precisa valer no dia. */
export function plant(state, choice, { from, who = null, text }) {
  for (const seed of [choice.later ?? []].flat()) {
    const now = today(state), on = now + randomInt(state, ...seed.after);
    state.vida.later.push({ id: `${seed.event}:${now}`, event: seed.event, from, choice: text, who, made: now, on, until: on + (seed.patience ?? PATIENCE), chance: seed.chance ?? 1, state: 'esperando' });
  }
  trim(state);
}
function trim(state) {
  const { later } = state.vida;
  while (later.length > KEEP) { const old = later.findIndex((x) => x.state !== 'esperando'); later.splice(Math.max(0, old), 1); }
}

/** Um acontecimento por manhã: o mais antigo que já pode voltar. Devolve o item, ou null. */
export function ripen(state, data, fits) {
  const now = today(state);
  for (const item of state.vida.later) {
    if (item.state !== 'esperando' || item.on > now) continue;
    const event = data.events.find((e) => e.id === item.event);
    if (!event || now > item.until) { item.state = 'passou'; continue; }
    if (item.chance < 1) { const hit = random(state) < item.chance; item.chance = 1; if (!hit) { item.state = 'evitada'; continue; } }
    if (!fits(event)) continue;
    item.state = 'aconteceu';
    return item;
  }
  return null;
}

/** "ontem", "há 12 dias", "há 3 meses" */
export function agoText(days) {
  if (days <= 0) return 'hoje';
  if (days === 1) return 'ontem';
  if (days < 30) return `há ${days} dias`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? 'há um mês' : `há ${months} meses`;
  return months < 24 ? 'há um ano' : `há ${Math.floor(months / 12)} anos`;
}
export const becauseOf = (state, item) => `${agoText(today(state) - item.made).replace(/^h/, 'H')}, em ${item.from.startsWith('"') ? item.from : `"${item.from}"`}, você escolheu: ${item.choice}.`;
export const waiting = (state) => state.vida.later.filter((x) => x.state === 'esperando');
