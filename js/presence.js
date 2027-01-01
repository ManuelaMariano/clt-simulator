/**
 * Quem está onde agora. Cada pessoa tem uma rotina própria, e ela não ocupa lugar no save: é uma conta pura
 * da seed, do dia e da hora, então ninguém aparece em dois lugares e reabrir a partida mostra as mesmas pessoas.
 */
import { CLASS_START, absoluteDay, hasBoss, isWorkday, shiftClock, weekdayOf, hasClasses } from './calendar.js';
import { DAY_MINUTES } from './time.js';
import { hashSeed } from './rng.js';
import { isKnown } from './people.js';

const H = 60;
/** Faixas de quem trabalha ou frequenta cada lugar. `odds` é a chance de a pessoa aparecer naquele dia. */
const HAUNT = {
  escritorio: { slots: [[8, 19]], odds: 1 }, faculdade: { slots: [[8, 13], [13, 18], [17, 22]], odds: 0.85 }, academia: { slots: [[6, 11], [11, 17], [16, 23]], odds: 0.85 },
  supermercado: { slots: [[7, 15], [13, 22]], odds: 0.9 }, shopping: { slots: [[10, 16], [14, 22]], odds: 0.85 }, barzinho: { slots: [[17, 26]], odds: 0.9 },
  balada: { slots: [[22, 29]], odds: 0.95 }, ponto: { slots: [[5, 11], [10, 17], [16, 24]], odds: 0.85 }, praca: { slots: [[6, 12], [9, 17], [14, 22]], odds: 0.85 },
};
const roll = (s, text) => (hashSeed(`${s.seed}:${text}`) % 1000) / 1000;

/** Onde uma pessoa está em um minuto do dia. Devolve o id do lugar, ou null quando ela está na própria vida. */
export function whereIs(state, data, id, minute = state.minute) {
  const day = absoluteDay(state.month, state.day), dow = weekdayOf(state.month, state.day);
  const between = (a, b) => minute >= a * H && minute < b * H;
  const working = hasBoss(state) && isWorkday(state, data);
  if (state.vida.people[id]?.away) return null;
  switch (id) {
    // Colega e chefe seguem o seu turno: é o lugar onde vocês se encontram
    case 'duda': case 'chefe': {
      const clock = shiftClock(state.job) ?? [9 * H, 18 * H];
      if (working && minute >= clock[0] - 20 && minute < clock[1] - (id === 'chefe' ? 60 : 0)) return 'escritorio';
      return id === 'duda' && dow === 4 && between(20, 24) && roll(state, `duda:${day}`) < 0.5 ? 'barzinho' : null;
    }
    case 'mae': return state.housing === 'pais' && (between(6, 9) || between(11, 14) || between(18, 21)) ? 'cozinha' : null;
    // A família: em casa, quando você mora com ela, e pela cidade nos dias de cada um
    case 'pai': return dow === 6 && between(8, 10) ? 'supermercado' : state.housing === 'pais' && (between(5, 7) || between(19, 22)) ? 'sala' : dow === 5 && between(17, 19) ? 'barzinho' : null;
    case 'irma': return dow === 5 && between(14, 17) ? 'shopping' : dow === 6 && between(15, 18) ? 'praca' : state.housing === 'pais' && (between(7, 9) || between(20, 23)) ? 'sala' : null;
    case 'irmao': return dow < 5 && between(17, 19) && roll(state, `irmao:${day}`) < 0.5 ? 'academia' : dow === 6 && between(16, 19) ? 'praca' : state.housing === 'pais' && (between(12, 14) || between(20, 24)) ? 'cozinha' : null;
    case 'avo': return (dow === 2 || dow === 4) && between(8, 11) ? 'praca' : state.housing === 'pais' && dow === 6 && between(11, 17) ? 'cozinha' : null;
    case 'tia': return dow === 5 && between(8, 11) ? 'supermercado' : state.housing === 'pais' && dow === 6 && between(12, 16) ? 'sala' : null;
    case 'priminho': return dow === 5 && between(17, 20) ? 'shopping' : dow === 6 && between(10, 14) ? 'praca' : null;
    case 'rafa':
      if (dow >= 4 && dow <= 5 && between(20, 26)) return 'barzinho';
      if (dow === 6 && between(9, 12)) return 'praca';
      return state.housing === 'dividir' && (between(7, 9) || between(19, 24)) ? 'sala' : dow < 4 && between(20, 23) && roll(state, `rafa:${day}`) < 0.4 ? 'barzinho' : null;
    case 'bia':
      if (dow === 5 && between(22, 28)) return 'balada';
      if (dow >= 5 && between(14, 19)) return 'shopping';
      return dow >= 3 && dow <= 4 && between(19, 24) ? 'barzinho' : dow < 3 && between(12, 14) ? 'shopping' : null;
    case 'kaue': { if (!hasClasses(state) || dow >= 5) return dow === 5 && between(15, 18) ? 'praca' : null; const at = CLASS_START[state.study.period]; return minute >= at - 60 && minute < at + 150 ? 'faculdade' : null; }
    default:
  }
  const npc = data.npcs.find((n) => n.id === id);
  // Quem você namora ou fica passa em casa à noite em alguns dias, e o resto do tempo tem a própria rotina
  if (state.social.with === id && state.social.love !== 'solteiro' && (state.social.love === 'casado' || roll(state, `${id}:visita:${day}`) < 0.4) && (between(19, 24) || (state.social.love === 'casado' && between(6, 8)))) return 'sala';
  if (!npc?.meet) return null;
  const { place } = npc.meet;
  const { slots, odds } = HAUNT[place];
  const mates = data.npcs.filter((n) => n.meet?.place === place).map((n) => n.id);
  // Um sempre aparece: nenhum lugar aberto fica deserto o dia inteiro
  const star = mates[(hashSeed(`${state.seed}:${place}`) + day) % mates.length] === id;
  if (!star && roll(state, `${id}:${day}`) >= odds * 0.75) return null;
  const mine = slots[(hashSeed(`${state.seed}:${id}`) + (star ? 0 : day)) % slots.length];
  if (between(...mine) || between(mine[0] - 24, mine[1] - 24)) return place;
  // Quem abre e fecha o lugar também cobre os buracos de horário
  return star && slots.some(([a, b]) => between(a, b)) ? place : null;
}

/** Ids de quem está em um lugar agora, entre quem existe nesta partida. */
export function presentAt(state, data, place, minute = state.minute) {
  return data.npcs.filter((n) => (n.meet || isKnown(state, n.id)) && !(n.id === 'theo') && whereIs(state, data, n.id, minute) === place).map((n) => n.id);
}

/** Próximo horário de hoje em que dá para achar a pessoa, para o contato dela no celular. */
export function nextSeen(state, data, id) {
  for (let m = state.minute; m < DAY_MINUTES + 120; m += 30) { const place = whereIs(state, data, id, m); if (place) return { place, at: m }; }
  return null;
}
