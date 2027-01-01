/**
 * Quem é quem: parentesco ou relação, idade, o que a pessoa faz, do que gosta, com quem fala e o que vocês já viveram.
 * Tudo sai do que já existe: dados do jogo, seed e partida. Nada aqui ocupa lugar no save.
 */
import { absoluteDay } from './calendar.js';
import { hashSeed } from './rng.js';
import { EX, KIN, PAR, canDate, isFamily, isKnown, personOf, say, whoIs } from './people.js';
import { forPerson, newsOf, profileOf } from './npcLife.js';
import { friendsOf } from './fame.js';

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const MINE = { ela: 'Sua', ele: 'Seu', elu: 'Sua' };
const AGED = { irma: { ela: 'mais nova', ele: 'mais novo', elu: 'mais nova' }, irmao: { ela: 'mais velha', ele: 'mais velho', elu: 'mais velho' } };
const PLACE_TIE = {
  escritorio: 'Do seu trabalho', faculdade: 'Da faculdade', academia: 'Da academia', supermercado: 'Do mercado', shopping: 'Do shopping', barzinho: 'Do barzinho', balada: 'Da balada', ponto: 'Do ponto de ônibus', praca: 'Da praça',
};
const LOVE_TIE = { solteiro: 'Paquera', ficando: 'Vocês estão ficando', namorando: 'Vocês namoram', casado: 'Vocês são casados', complicado: 'É complicado' };
export const kinOf = (person) => (isFamily(person.id) ? KIN[person.id][person.treat] : null);

/** Relação em poucas palavras: "Sua irmã mais nova", "Melhor amigo", "Do seu trabalho". */
export function relationOf(state, data, id) {
  id = whoIs(state, id);
  const p = personOf(state, data, id);
  if (!p) return '';
  if (isFamily(id)) { const kin = kinOf(p), mine = kin === KIN[id].elu && p.treat === 'elu' ? (['pai', 'irmao', 'priminho'].includes(id) ? 'Seu' : 'Sua') : MINE[p.treat]; return [mine, kin, AGED[id]?.[p.treat]].filter(Boolean).join(' '); }
  if (state.social.with === id) return LOVE_TIE[state.social.love] ?? 'Paquera';
  const by = (ele, ela, elu) => ({ ele, ela, elu })[p.treat];
  const fixed = { rafa: by('Melhor amigo', 'Melhor amiga', 'Melhor amizade'), bia: by('Amigo de escola', 'Amiga de escola', 'Amizade de escola'), duda: 'Colega de trabalho', kaue: 'Colega de faculdade', chefe: by('Seu chefe', 'Sua chefe', 'Sua chefia'), [EX]: 'Seu passado' }[id];
  if (fixed) return fixed;
  const tie = PLACE_TIE[p.meet?.place] ?? 'Da cidade';
  return state.npcs[id].affinity >= 70 ? `${by('Amigo', 'Amiga', 'Amizade')} · ${tie.toLowerCase()}` : tie;
}

/** Grupos da agenda, na ordem em que aparecem. */
export const GROUPS = [['familia', 'Família'], ['perto', 'Amigos e amores'], ['trabalho', 'Trabalho e faculdade'], ['cidade', 'Pela cidade']];
export function groupOf(state, person) {
  if (isFamily(person.id)) return 'familia';
  if (state.social.with === person.id || ['rafa', 'bia', EX].includes(person.id)) return 'perto';
  if (['duda', 'chefe', 'kaue'].includes(person.id) || ['escritorio', 'faculdade'].includes(person.meet?.place)) return 'trabalho';
  return state.npcs[person.id].affinity >= 70 ? 'perto' : 'cidade';
}

const CLOSENESS = [[85, 'Conta com você para tudo'], [65, 'Gosta muito de você'], [45, 'Se dá bem com você'], [25, 'Ainda um pouco distante'], [0, 'Vocês não estão bem']];
/** A ficha completa de alguém que você conhece. */
export function contextOf(state, data, id) {
  id = whoIs(state, id);
  const p = personOf(state, data, id), life = profileOf(state, data, id), bio = p.bio ?? null, tell = (t) => say(state, data, t);
  const now = absoluteDay(state.month, state.day), met = state.met?.[id];
  const memory = state.memory.findLast((m) => m.who === id) ?? null, news = state.vida.on ? newsOf(state, id, 60) : null;
  const known = (x) => x !== id && isKnown(state, x);
  const ties = friendsOf(data, id).filter(known).slice(0, 3).map((x) => personOf(state, data, x).name);
  const does = state.vida.people[id]?.job || !bio ? cap(tell(forPerson(life.job, id))) : tell(bio.does);
  const lines = [
    ['Faz da vida', does],
    ['De onde vocês se conhecem', bio ? tell(bio.since) : met === undefined ? '' : met === 0 ? 'Vocês já se conheciam antes deste mês' : `${PLACE_TIE[p.meet?.place] ?? 'Da cidade'}, há ${now - met <= 1 ? 'pouquíssimo tempo' : `${now - met} dias`}`],
    ['Gosta de', bio ? bio.likes : life.likes.join(' e ')], ['Não suporta', bio?.hates ?? ''],
    ['Quer', canDate(id) || isFamily(id) ? cap(life.goal) : ''],
    ['Conversa com', ties.length ? ties.join(', ') : bio ? tell(bio.knows) : ''],
    ['Está namorando', life.love && isKnown(state, life.love) ? personOf(state, data, life.love).name : ''],
    ['Novidade', news ? tell(news.text) : ''],
    ['Entre vocês', memory ? `${cap(tell(memory.text))}.` : ''],
  ].filter(([, text]) => text).map(([title, text]) => ({ title, text }));
  return { id, name: p.name, relation: relationOf(state, data, id), age: bio?.age ?? 20 + (hashSeed(`${state.seed}:idade:${id}`) % 19), about: tell(p.desc), closeness: CLOSENESS.find(([n]) => state.npcs[id].affinity >= n)[1], lines };
}

/** Quem aparece em uma cena, na ordem do texto. Até três, e só quem você já conhece. */
export function peopleIn(state, event) {
  const text = `${event.title} ${event.description}`, out = [];
  const add = (id) => { const who = id === PAR ? state.social.with : id; if (who && state.npcs[who] && isKnown(state, who) && !out.includes(who)) out.push(who); };
  for (const m of text.matchAll(/\{([a-z]+)[:}]/g)) add(m[1]);
  if (!out.length) for (const c of event.choices ?? []) for (const fx of [c.effects, ...(c.outcomes ?? []).map((o) => o.effects)]) Object.keys(fx?.affinity ?? {}).forEach(add);
  return out.slice(0, 3);
}
