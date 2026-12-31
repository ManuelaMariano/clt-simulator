/**
 * Gente nova: quem fica em cada lugar, como puxar papo e quando alguém puxa papo com você.
 * O jeito de cada pessoa vem de `meet`, em data/npcs.json. Nome, gênero e visual saem da seed (js/people.js).
 * Quem você conhece entra em `state.met` e passa a valer como qualquer contato do ZapZap.
 */
import { absoluteDay } from './calendar.js';
import { random } from './rng.js';
import { presentAt } from './presence.js';
import { addNpcHistory } from './effects.js';
import { choosePar, isKnown, personOf } from './people.js';

const ENERGY = 5;
/** Dias entre um encontro espontâneo e outro, e a chance depois de uma atividade. */
const HELLO_GAP = 3;
const HELLO_CHANCE = 0.2;
/** Chance de a conversa engatar, da melhor abordagem para a mais arriscada. */
const ODDS = [9, 7, 5];

const today = (s) => absoluteDay(s.month, s.day);
/** Desconhecidos que estão neste lugar agora. */
export const strangersAt = (state, data, place) => presentAt(state, data, place).filter((id) => !isKnown(state, id)).map((id) => personOf(state, data, id));

/** Por que não dá para puxar papo agora. Vazio quando dá. */
export function meetBlock(state, data, id) {
  if (!strangersAt(state, data, state.place).some((n) => n.id === id)) return 'Essa pessoa não está aqui agora.';
  if (state.limits.day.conhecer) return 'Você já se apresentou para alguém hoje. Amanhã tem mais.';
  if (state.attrs.energy < ENERGY) return 'Sem energia nem para dizer oi.';
  return '';
}

/** Depois de uma atividade, às vezes é a outra pessoa que começa. */
export function rollHello(state, data, place) {
  if (state.pending.length || state.limits.day.conhecer || state.eventsToday >= data.config.difficulties[state.difficulty].maxEvents) return;
  if (today(state) - (state.eventDays.conhecer ?? -99) < HELLO_GAP * (state.vida.on ? 4 : 1)) return;
  const here = strangersAt(state, data, place);
  if (!here.length || random(state) >= HELLO_CHANCE) return;
  queueMeet(state, here[Math.floor(random(state) * here.length)].id, true);
  state.eventsToday += 1;
}

export function queueMeet(state, id, hello = false) {
  state.pending.push({ meet: id, hello });
  state.limits.day.conhecer = 1;
  state.eventDays.conhecer = today(state);
}

/** O encontro na forma de um evento, com as aberturas em ordem que muda de pessoa para pessoa. */
export function meetEvent(state, data, head) {
  const { meet } = data.npcs.find((n) => n.id === head.meet);
  const good = (affinity, result) => ({ effects: { met: head.meet, affinity: { [head.meet]: affinity }, happiness: 5, social: 5, energy: -2 }, result: `${result} {${head.meet}} passou o contato: já está no seu ZapZap.` });
  const base = { id: `conhecer_${head.meet}`, category: 'amizades', tone: 'positive' };
  if (head.hello) return { ...base, title: 'Alguém puxou papo com você', description: `${meet.scene} Desta vez, quem falou primeiro não foi você.`,
    choices: [{ text: 'Entrar na conversa', ...good(17, meet.openers[1].yes) }, { text: 'Sorrir e seguir seu caminho', effects: { energy: 1 }, result: 'Um sorriso educado e pronto. Quem sabe outro dia.' }] };
  // Quem já trocou duas palavras antes quebra o gelo mais fácil
  const ice = Math.max(0, Math.min(6, Math.floor((state.npcs[head.meet].affinity - 15) / 2)));
  const shift = (state.day + head.meet.length) % 3;
  const openers = meet.openers.map((o, i) => ({ text: o.text, risk: true, outcomes: [{ weight: ODDS[i] + ice, ...good([24, 18, 14][i], o.yes) }, { weight: 10 - ODDS[i], effects: { happiness: -2, energy: -2 }, result: `${meet.no} Dá para tentar de novo amanhã.` }] }));
  return { ...base, title: 'Puxar papo', description: meet.scene, choices: [...openers.slice(shift), ...openers.slice(0, shift), { text: 'Fingir que ia fazer outra coisa', effects: {}, result: 'Você olhou o celular com muita seriedade e saiu andando.' }] };
}

/** O aplicativo de encontros apresenta alguém que você ainda não conhecia, e a paquera começa. */
export function matchSomeone(state, data) {
  const list = data.npcs.filter((n) => n.meet && !isKnown(state, n.id));
  if (!list.length) return;
  const { id } = list[Math.floor(random(state) * list.length)];
  settleMeet(state, id);
  addNpcHistory(state, id, 25, 'Deram match no aplicativo');
  choosePar(state, data, id);
}

/** Guarda quem você acabou de conhecer. */
export function settleMeet(state, id) {
  state.met[id] = today(state);
  state.stats.startAffinity[id] = 0;
  addNpcHistory(state, id, 0, 'Vocês se conheceram');
}
