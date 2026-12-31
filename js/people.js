/**
 * Pessoas da partida: quem existe, como se chama, como se fala dela e com que cara aparece.
 * Os ids internos nunca mudam. As escolhas do jogador ficam em `state.people` e `state.social`,
 * e todo texto do jogo cita pessoas por marcadores: {rafa}, {rafa:o}, {rafa:do}, {rafa:ele}, {rafa:g|ele|ela|elu}.
 */
import { hasBoss } from './calendar.js';
import { LOOKS, optionsFor, randomLook } from './look.js';
import { hashSeed, random } from './rng.js';

export const LOVE = {
  solteiro: 'Solteiro(a)', namorando: 'Namorando', ficando: 'Ficando', casado: 'Casado(a)', complicado: 'Relacionamento complicado', sem_interesse: 'Sem interesse em relacionamentos',
};
export const GENDERS = { mulher: 'Mulher', homem: 'Homem', nb: 'Pessoa não binária', nd: 'Prefiro não dizer' };
export const TREATS = { ela: 'Ela / dela', ele: 'Ele / dele', elu: 'Elu / delu' };
/** Quem é a parceria atual (ou a paquera) e quem é o ex. */
export const PARTNER = 'luna';
export const EX = 'theo';
/** Quem já existe na sua vida no dia 1. As outras pessoas de data/npcs.json só entram quando você as conhece. */
const CAST = ['mae', 'rafa', 'bia', 'duda', 'kaue', 'luna', 'theo', 'chefe'];
export const FRIENDS = ['rafa', 'bia', 'duda', 'kaue'];
/** Afinidade de partida da parceria, conforme o relacionamento. */
export const LOVE_AFFINITY = { solteiro: 30, ficando: 55, namorando: 75, casado: 80, complicado: 45, sem_interesse: 40 };
const COUPLE = ['namorando', 'casado'];
export const hasPartner = (love) => ['namorando', 'ficando', 'casado', 'complicado'].includes(love);
export const AFFINITY_RANGE = [0, 85];
export const NAME_MAX = 16;
const LOOK_MAX = Object.fromEntries(Object.entries(LOOKS).map(([k, list]) => [k, list.length - 1]));
/** Partes do visual que não existiam nas primeiras versões: a falta delas vale 0. */
const NEWER = ['body', 'face'];
const NAMES = {
  mulher: ['Marina', 'Jéssica', 'Tainá', 'Camila', 'Letícia', 'Bruna', 'Ingrid', 'Aline', 'Yasmin', 'Rosana', 'Priscila', 'Iara', 'Vitória', 'Joana', 'Simone', 'Nayara'],
  homem: ['Diego', 'Caio', 'Thiago', 'Murilo', 'Wesley', 'João', 'Renan', 'Igor', 'Jonas', 'Everton', 'Otávio', 'Davi', 'Marcos', 'Ruan', 'Cléber', 'Luan'],
  nb: ['Ariel', 'Noah', 'Sol', 'Cris', 'Alê', 'Gael', 'Rô', 'Dani'],
};
const TREAT_OF = { mulher: 'ela', homem: 'ele', nb: 'elu' };

/** Nome digitado vira texto simples: sem quebras, sem caracteres invisíveis, sem sobras de espaço e com até 16 letras. */
export function cleanName(text, fallback = '') {
  const clean = String(text ?? '').normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/gu, ' ').replace(/\s+/g, ' ').trim();
  return [...clean].slice(0, NAME_MAX).join('').trim() || fallback;
}

/** Guarda só o que foi escolhido e é válido. O resto continua vindo dos dados do jogo. */
export function cleanPerson(custom, base) {
  const out = {};
  const name = cleanName(custom?.name);
  if (name && name !== base.name) out.name = name;
  if (Object.hasOwn(TREATS, custom?.treat ?? '') && custom.treat !== base.treat) out.treat = custom.treat;
  if (Object.hasOwn(GENDERS, custom?.gender ?? '') && custom.gender !== base.gender) out.gender = custom.gender;
  if (custom?.look) {
    const look = { ...base.look };
    for (const k of NEWER) look[k] ??= 0;
    for (const [k, max] of Object.entries(LOOK_MAX)) if (Number.isInteger(custom.look[k]) && custom.look[k] >= 0 && custom.look[k] <= max) look[k] = custom.look[k];
    if (Object.keys(LOOK_MAX).some((k) => look[k] !== (base.look[k] ?? 0))) out.look = look;
  }
  return out;
}

export function validPerson(p) {
  return p !== null && typeof p === 'object' && !Array.isArray(p) && (p.name === undefined || (typeof p.name === 'string' && p.name.length > 0 && p.name === cleanName(p.name)))
    && (p.treat === undefined || Object.hasOwn(TREATS, p.treat)) && (p.gender === undefined || Object.hasOwn(GENDERS, p.gender))
    && (p.look === undefined || (typeof p.look === 'object' && p.look !== null && Object.entries(LOOK_MAX).every(([k, max]) => (NEWER.includes(k) && p.look[k] === undefined) || Number.isInteger(p.look[k]) && p.look[k] >= 0 && p.look[k] <= max)));
}

/** Vida social de uma partida nova. Sem escolhas, ninguém ganha um ex nem um romance de presente. */
export function startSocial(data, wish = {}) {
  const love = Object.hasOwn(LOVE, wish.love ?? '') ? wish.love : 'solteiro';
  const people = {};
  for (const npc of data.npcs) { const p = cleanPerson(wish.people?.[npc.id], npc); if (Object.keys(p).length) people[npc.id] = p; }
  const pickAffinity = (v, fallback) => (Number.isInteger(v) ? Math.min(AFFINITY_RANGE[1], Math.max(AFFINITY_RANGE[0], v)) : fallback);
  const social = { love, ex: wish.ex === true, together: COUPLE.includes(love) };
  const affinity = { [PARTNER]: hasPartner(love) ? pickAffinity(wish.affinity?.[PARTNER], LOVE_AFFINITY[love]) : LOVE_AFFINITY[love] };
  if (social.ex) affinity[EX] = pickAffinity(wish.affinity?.[EX], data.npcs.find((n) => n.id === EX).affinity);
  return { social, people, affinity, flags: COUPLE.includes(love) ? ['namoro'] : [] };
}

let rolled = { seed: null };
/**
 * Nome, gênero e visual de quem você ainda vai conhecer. Saem da seed: cada partida tem uma cidade diferente,
 * a mesma partida mostra sempre as mesmas pessoas, e nada disso ocupa lugar no save.
 */
function strangers(state, data) {
  if (rolled.seed === state.seed && rolled.data === data) return rolled.map;
  const holder = { rng: hashSeed(`${state.seed}:gente`) };
  const dice = (n) => Math.floor(random(holder) * n);
  const bag = Object.fromEntries(Object.entries(NAMES).map(([g, list]) => [g, [...list]]));
  const map = {};
  for (const { id, meet } of data.npcs.filter((n) => n.meet)) {
    const k = dice(20);
    const gender = k < 9 ? 'mulher' : k < 18 ? 'homem' : 'nb';
    const look = randomLook(gender, dice);
    const wear = meet.wear.filter((w) => optionsFor(gender, 'outfit').includes(w));
    map[id] = { name: bag[gender].splice(dice(bag[gender].length), 1)[0], gender, treat: TREAT_OF[gender], look: { ...look, hairColor: dice(6), outfit: wear[dice(wear.length)] ?? look.outfit } };
  }
  rolled = { seed: state.seed, data, map };
  return map;
}
/** Como a pessoa é antes de qualquer mudança do jogador. */
export function originalOf(state, data, id) {
  const base = data.npcs.find((n) => n.id === id);
  return base?.meet ? { ...base, ...strangers(state, data)[id] } : base ?? null;
}

/** A pessoa como ela é nesta partida: dados do jogo + situação amorosa + escolhas do jogador. */
export function personOf(state, data, id) {
  const base = originalOf(state, data, id);
  if (!base) return null;
  const by = base.by?.[state.social?.love] ?? {};
  const mine = state.people?.[id] ?? {};
  return { ...base, ...by, ...mine, lines: { ...base.lines, ...by.lines }, look: { ...base.look, ...mine.look } };
}

/** Quem existe na vida desta partida. O ex só entra se houver ex; o chefe, se houver chefe. */
export const isKnown = (state, id) => (id === EX ? state.social.ex : id === 'chefe' ? hasBoss(state) : CAST.includes(id) || state.met?.[id] !== undefined);
export const contactsOf = (state, data) => data.npcs.filter((n) => isKnown(state, n.id)).map((n) => personOf(state, data, n.id));
export const namesOf = (state, data) => Object.fromEntries(data.npcs.map((n) => [n.id, personOf(state, data, n.id).name]));

const TOKEN = /\{([a-z]+)(?::([A-Za-z]+)((?:\|[^|{}]*){3})?)?\}/g;
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** Troca os marcadores pelos nomes da partida. Uma passada só: um nome digitado nunca vira marcador. */
export function say(state, data, text) {
  if (typeof text !== 'string' || !text.includes('{')) return text;
  return text.replace(TOKEN, (whole, id, form, options) => {
    const p = personOf(state, data, id);
    if (!p) return whole;
    const pick = (ele, ela, elu) => ({ ele, ela, elu })[p.treat];
    switch (form) {
      case undefined: return p.name;
      case 'o': return pick(`o ${p.name}`, `a ${p.name}`, p.name);
      case 'O': return pick(`O ${p.name}`, `A ${p.name}`, p.name);
      case 'do': return pick(`do ${p.name}`, `da ${p.name}`, `de ${p.name}`);
      case 'ele': return p.treat;
      case 'Ele': return cap(p.treat);
      case 'g': return options ? pick(...options.slice(1).split('|')) : whole;
      default: return whole;
    }
  });
}

/** Muda o relacionamento quando a história pede. É o motor que chama. */
export function settleLove(state, love) {
  if (love && Object.hasOwn(LOVE, love)) { state.social.love = love; if (!COUPLE.includes(love)) state.flags = state.flags.filter((f) => f !== 'namoro'); return; }
  if (state.flags.includes('namoro') && !COUPLE.includes(state.social.love)) state.social.love = 'namorando';
}
