/**
 * Pessoas da partida: quem existe, como se chama, como se fala dela e com que cara aparece.
 * Os ids internos nunca mudam. As escolhas do jogador ficam em `state.people` e `state.social`,
 * e todo texto do jogo cita pessoas por marcadores: {rafa}, {rafa:o}, {rafa:do}, {rafa:ele}, {rafa:g|ele|ela|elu}.
 */
import { hasBoss } from './calendar.js';
import { LOOKS, NEW_KEYS as NEWER, classicLook, fitLook, optionsFor } from './look.js';
import { hashSeed, random } from './rng.js';

export const LOVE = {
  solteiro: 'Solteiro(a)', namorando: 'Namorando', ficando: 'Ficando', casado: 'Casado(a)', complicado: 'Relacionamento complicado', sem_interesse: 'Sem interesse em relacionamentos',
};
export const GENDERS = { mulher: 'Mulher', homem: 'Homem', nb: 'Pessoa não binária', nd: 'Prefiro não dizer' };
export const TREATS = { ela: 'Ela / dela', ele: 'Ele / dele', elu: 'Elu / delu' };
/**
 * O par não é uma pessoa fixa: `state.social.with` guarda quem o jogador escolheu, ou null.
 * Com o jogador solteiro, é a paquera; nos outros casos, é com quem ele fica, namora ou casou.
 * Nos dados, essa pessoa se chama `par`: {par}, "from": "par", "affinity": { "par": 5 }.
 */
export const PAR = 'par';
export const whoIs = (state, id) => (id === PAR ? state.social.with ?? null : id);
/** Troca {par} pelo id de agora, para textos que ficam guardados depois que o par muda. */
export const pinPar = (state, text) => (typeof text === 'string' && state.social.with ? text.replace(/\{par(?=[:}])/g, `{${state.social.with}`) : text);
/** Família, chefe e ex ficam de fora. Com o resto, quem decide é o jogador. */
export const canDate = (id) => !isFamily(id) && !['chefe', EX].includes(id);
export const EX = 'theo';
/** Parentes, com o nome do parentesco por tratamento. A mãe sempre existe. Os outros, quem decide é o jogador. */
export const KIN = {
  mae: { ela: 'mãe', ele: 'pai', elu: 'mãe' }, pai: { ela: 'mãe', ele: 'pai', elu: 'pai' }, irma: { ela: 'irmã', ele: 'irmão', elu: 'irmã' }, irmao: { ela: 'irmã', ele: 'irmão', elu: 'irmão' },
  avo: { ela: 'avó', ele: 'avô', elu: 'avó' }, tia: { ela: 'tia', ele: 'tio', elu: 'tia' }, priminho: { ela: 'prima', ele: 'primo', elu: 'primo' },
};
export const isFamily = (id) => Object.hasOwn(KIN, id);
/** Parentes que podem existir ou não na partida. */
export const RELATIVES = Object.keys(KIN).filter((id) => id !== 'mae');
/** Família de quem não escolheu nada. */
export const START_FAMILY = ['pai', 'irma', 'avo'];
export const cleanFamily = (list) => RELATIVES.filter((id) => (Array.isArray(list) ? list : START_FAMILY).includes(id));
/** Quem já existe na sua vida no dia 1. As outras pessoas de data/npcs.json só entram quando você as conhece. */
const CAST = ['mae', 'rafa', 'bia', 'duda', 'kaue', 'theo', 'chefe'];
export const FRIENDS = ['rafa', 'bia', 'duda', 'kaue'];
/** Afinidade de quem já começa a partida com você. */
const LOVE_AFFINITY = { ficando: 55, namorando: 75, casado: 80, complicado: 45 };
const COUPLE = ['namorando', 'casado'];
export const hasPartner = (love) => ['namorando', 'ficando', 'casado', 'complicado'].includes(love);
export const AFFINITY_RANGE = [0, 85];
export const NAME_MAX = 16;
const LOOK_MAX = Object.fromEntries(Object.entries(LOOKS).map(([k, list]) => [k, list.length - 1]));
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
export function startSocial(data, wish = {}, seed = '') {
  const love = Object.hasOwn(LOVE, wish.love ?? '') ? wish.love : 'solteiro';
  const people = {};
  for (const npc of data.npcs) { const p = cleanPerson(wish.people?.[npc.id], npc); if (Object.keys(p).length) people[npc.id] = p; }
  const pickAffinity = (v, fallback) => (Number.isInteger(v) ? Math.min(AFFINITY_RANGE[1], Math.max(AFFINITY_RANGE[0], v)) : fallback);
  const social = { love, ex: wish.ex === true, together: COUPLE.includes(love), with: null, family: cleanFamily(wish.family) };
  const affinity = {}, met = {};
  if (hasPartner(love)) {
    // Quem já começa com alguém: uma pessoa da cidade, diferente a cada partida. O dia 0 marca que vocês já se conheciam
    const all = Object.entries(strangers({ seed }, data));
    const fits = all.filter(([, p]) => p.gender === wish.partner);
    const list = fits.length ? fits : all;
    const [id, person] = list[hashSeed(`${seed}:par`) % list.length];
    if (!fits.length && Object.hasOwn(TREAT_OF, wish.partner ?? '')) people[id] = { ...cleanPerson({ gender: wish.partner, treat: TREAT_OF[wish.partner], name: NAMES[wish.partner][hashSeed(seed) % NAMES[wish.partner].length], look: fitLook(person.look, wish.partner) }, person), ...people[id] };
    social.with = id; met[id] = 0;
    affinity[id] = pickAffinity(wish.affinity?.[PAR], LOVE_AFFINITY[love]);
  }
  if (social.ex) affinity[EX] = pickAffinity(wish.affinity?.[EX], data.npcs.find((n) => n.id === EX).affinity);
  return { social, people, affinity, met, flags: COUPLE.includes(love) ? ['namoro'] : [] };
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
    const look = classicLook(gender, dice);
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
  id = whoIs(state, id);
  const base = originalOf(state, data, id);
  if (!base) return null;
  const by = (id === state.social?.with && data.config.couple[state.social.love]) || {};
  const mine = state.people?.[id] ?? {};
  return { ...base, ...by, ...mine, lines: { ...base.lines, ...by.lines }, look: { ...base.look, ...mine.look } };
}

/** Quem existe na vida desta partida. O ex só entra se houver ex; o chefe, se houver chefe. */
export const isKnown = (state, id) => (id === PAR ? !!state.social.with : id === EX ? state.social.ex : id === 'chefe' ? hasBoss(state) : RELATIVES.includes(id) ? !!state.social.family?.includes(id) : CAST.includes(id) || state.met?.[id] !== undefined);
export const contactsOf = (state, data) => data.npcs.filter((n) => isKnown(state, n.id)).map((n) => personOf(state, data, n.id));
export const namesOf = (state, data) => Object.fromEntries([...data.npcs.map((n) => n.id), ...(state.social.with ? [PAR] : [])].map((id) => [id, personOf(state, data, id).name]));

const TOKEN = /\{([a-z]+)(?::([A-Za-z]+)((?:\|[^|{}]*){3})?)?\}/g;
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** Troca os marcadores pelos nomes da partida. Uma passada só: um nome digitado nunca vira marcador. */
export function say(state, data, text) {
  if (typeof text !== 'string' || !text.includes('{')) return text;
  return text.replace(TOKEN, (whole, id, form, options) => {
    const p = personOf(state, data, id);
    if (!p) return id === PAR ? 'alguém' : whole;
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
export function settleLove(state, data, love) {
  if (love && Object.hasOwn(LOVE, love)) {
    state.social.love = love;
    if (!COUPLE.includes(love)) { state.flags = state.flags.filter((f) => f !== 'namoro'); state.social.together = false; }
    if (!hasPartner(love)) choosePar(state, data, null);
  } else if (state.social.with && state.flags.includes('namoro') && !COUPLE.includes(state.social.love)) state.social.love = 'namorando';
}

/** Troca a pessoa do seu coração e retira o que a anterior tinha marcado com você. */
export function choosePar(state, data, id) {
  if (state.social.with === id) return;
  state.social.with = id;
  const mine = (list, one) => data[list].find((x) => x.id === one)?.from === PAR;
  const about = (one) => data.events.find((e) => e.id === one)?.conditions.par;
  state.invites.inbox = state.invites.inbox.filter((i) => !mine('invites', i.id));
  state.invites.plans = state.invites.plans.filter((p) => !mine('invites', p.id));
  state.chat.inbox = state.chat.inbox.filter((c) => !mine('chats', c.id));
  state.scheduled = state.scheduled.filter((x) => !about(x.event));
  // O primeiro da fila é o que está sendo resolvido agora
  state.pending = state.pending.filter((p, i) => !i || !(p.invite ? mine('invites', p.invite) : about(p.id)));
}

/** Muda quem faz parte da família. Quem sai leva junto as mensagens e os planos que tinha com você; a afinidade fica guardada. */
export function settleFamily(state, data, list) {
  const next = cleanFamily(list), gone = state.social.family.filter((id) => !next.includes(id));
  state.social.family = next;
  if (!gone.length) return;
  const cites = (thing) => { const text = JSON.stringify(thing ?? ''); return gone.some((id) => text.includes(`{${id}`) || text.includes(`"${id}"`)); };
  const of = (table, id) => cites(data[table].find((x) => x.id === id));
  state.invites.inbox = state.invites.inbox.filter((i) => !of('invites', i.id));
  state.invites.plans = state.invites.plans.filter((p) => !of('invites', p.id) && !gone.includes(p.guest));
  state.chat.inbox = state.chat.inbox.filter((c) => !of('chats', c.id));
  state.scheduled = state.scheduled.filter((x) => !of('events', x.event) && !gone.includes(x.who));
  state.pending = state.pending.filter((p) => !(p.invite ? of('invites', p.invite) : p.story ? of('stories', p.story) : p.id ? of('events', p.id) : false) && !gone.includes(p.who));
  state.stories.plan = state.stories.plan.filter((x) => !of('stories', x.id));
  state.stories.active = state.stories.active.filter((x) => !of('stories', x.id));
  for (const id of gone) delete state.vida.people[id];
}
