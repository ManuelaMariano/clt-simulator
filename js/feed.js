/**
 * Espia, a rede social do celular. Mostra só o que aconteceu de verdade nesta partida: as novidades dos outros e o que você decidiu contar.
 * Curtir e comentar mexem um pouco na amizade; publicar mexe na sua imagem.
 */
import { pushNews } from './npcLife.js';
import { absoluteDay } from './calendar.js';
import { addNpcHistory } from './effects.js';
import { updateAttributes } from './gameState.js';
import { addFame } from './fame.js';
import { random, randomInt } from './rng.js';
import { isKnown } from './people.js';

const today = (s) => absoluteDay(s.month, s.day);
const fail = (reason) => ({ ok: false, reason });
const FRESH = 12;

/** Comentários possíveis. O tom combina ou não com a novidade. */
export const TONES = [
  { id: 'carinhoso', name: 'Carinhoso', bom: ['"Que orgulho de você!"', 4], ruim: ['"Tô aqui, viu? Me chama."', 5] },
  { id: 'engracado', name: 'Engraçado', bom: ['"Lembra dos pobres quando for famoso(a)."', 3], ruim: ['"Pelo menos rendeu um post."', -1] },
  { id: 'sarcastico', name: 'Sarcástico', bom: ['"Nossa, que surpresa. Ninguém esperava."', -2], ruim: ['"Avisei."', -5] },
];
export const timeline = (state) => state.vida.news.filter((n) => n.post).sort((a, b) => b.on - a.on);
const find = (state, id) => state.vida.news.find((n) => n.id === id && n.who !== 'eu' && n.post);

export function likePost(state, id) {
  const n = find(state, id);
  if (!n) return fail('Essa publicação sumiu. Acontece.');
  if (n.liked) return fail('Você já curtiu.');
  n.liked = true;
  if (today(state) - n.on <= FRESH) addNpcHistory(state, n.who, 1, 'Você curtiu a publicação');
  return { ok: true };
}
export function commentPost(state, id, tone) {
  const n = find(state, id), t = TONES.find((x) => x.id === tone);
  if (!n || !t) return fail('Essa publicação sumiu. Acontece.');
  if (n.replied) return fail('Você já comentou aqui.');
  const [text, amount] = t[n.tone === 'ruim' ? 'ruim' : 'bom'];
  n.replied = text;
  addNpcHistory(state, n.who, amount, 'Seu comentário no Espia');
  if (amount < 0) addFame(state, { social: -1 });
  return { ok: true, text, amount };
}

/** O que você viveu há pouco e ainda não contou. */
export const postable = (state) => state.vida.chronicle.filter((c) => !c.posted && today(state) - c.on <= 14).slice(-6).reverse();
export function postMoment(state, on, text) {
  const item = state.vida.chronicle.find((c) => c.on === on && c.text === text && !c.posted);
  if (!item) return fail('Esse momento já passou.');
  if (state.posted) return fail('Uma publicação por dia. Mantenha o mistério.');
  item.posted = true;
  state.posted = true;
  const fans = Object.keys(state.npcs).filter((id) => isKnown(state, id) && state.npcs[id].affinity >= 50 && id !== 'chefe');
  const likes = randomInt(state, 6, 20) + Math.round(state.vida.fame.social * 0.6) + (item.big ? 25 : 0);
  pushNews(state, { id: `eu-${today(state)}`, who: 'eu', kind: 'meu', text, post: text, tone: 'bom', on: today(state), liked: false, replied: '', likes, fans: fans.filter(() => random(state) < 0.4).slice(0, 3) });
  addFame(state, { social: item.big ? 4 : 2 });
  return { ok: true, text: `${likes} curtidas.`, effects: updateAttributes(state, { social: item.big ? 5 : 2, happiness: 3 }) };
}
