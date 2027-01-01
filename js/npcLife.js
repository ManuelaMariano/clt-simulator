/**
 * A vida dos outros. Cada pessoa tem trabalho, humor, vida amorosa e um objetivo, e passa por capítulos que combinam com ela.
 * Os capítulos ficam em data/lives.json: um começo, o que muda e para onde pode ir. Nada acontece sem um capítulo que explique.
 * O que acontece vira novidade (`state.vida.news`), que alimenta a rede social, as conversas e os boatos.
 */
import { absoluteDay } from './calendar.js';
import { hashSeed, random, randomInt, weightedPick } from './rng.js';
import { EX, canDate, isFamily, isKnown } from './people.js';
import { addNpcHistory } from './effects.js';

const today = (s) => absoluteDay(s.month, s.day);
/** Quantas vidas mudam ao mesmo tempo, e quanto tempo cada pessoa descansa entre um capítulo e outro. */
const MAX_OPEN = 3, REST = 35, NEWS = 60, SAME_ARC = 210;

/** Quem já tem a vida feita não namora escondido, não muda de cidade nem troca de profissão por capítulo comum. */
const ELDERS = ['mae', 'pai', 'avo', 'tia'];
const JOBS = { mae: 'costureira', pai: 'motorista de ônibus', irma: 'estudante de enfermagem', irmao: 'entregador(a)', avo: 'aposentado(a), em tese', tia: 'manicure e fonte confiável', priminho: 'estudante e influenciador(a) de 40 seguidores', rafa: 'vendedor(a) de loja', bia: 'recepcionista', duda: 'analista na sua firma', kaue: 'estudante', chefe: 'gerente' };
const WORK = ['atendente', 'motorista de aplicativo', 'professor(a) particular', 'técnico(a) de informática', 'cabeleireiro(a)', 'auxiliar administrativo', 'garçom ou garçonete', 'desenhista'];
const GOALS = ['juntar dinheiro', 'mudar de emprego', 'conhecer alguém', 'viajar', 'voltar a estudar', 'dormir oito horas'];
const LIKES = ['música alta', 'filme ruim', 'futebol de domingo', 'planta', 'café forte', 'fofoca leve', 'corrida', 'livro usado', 'jogo de tabuleiro'];
/** Interesse e objetivo de cada um saem da seed: são os mesmos sempre, sem ocupar o save. */
export function profileOf(state, data, id) {
  const n = hashSeed(`${state.seed}:vida:${id}`), life = state.vida.people[id] ?? {};
  return { job: life.job ?? JOBS[id] ?? WORK[n % WORK.length], goal: life.goal ?? GOALS[(n >>> 4) % GOALS.length], likes: [LIKES[(n >>> 8) % LIKES.length], LIKES[((n >>> 8) + 4) % LIKES.length]], love: life.love ?? null, mood: life.mood ?? 'de boa', away: life.away ?? null };
}
const lifeOf = (state, id) => (state.vida.people[id] ??= {});
export const isAway = (state, id) => !!state.vida.people[id]?.away;

/** Registra uma novidade. `post` é o que a pessoa publica; `text`, o que se sabe. */
/** Guarda uma publicação e esquece a mais velha quando o mural enche. */
export const pushNews = (state, post) => { state.vida.news.push(post); while (state.vida.news.length > NEWS) state.vida.news.shift(); };
export function addNews(state, { who, kind, text, post = null, tone = 'bom' }) {
  const on = today(state);
  pushNews(state, { id: `${who}-${on}-${kind}`, who, kind, text, post, tone, on, liked: false, replied: '' });
}
/** A novidade mais recente de alguém nos últimos dias, para puxar assunto. */
export const newsOf = (state, id, days = 21) => state.vida.news.findLast((n) => n.who === id && today(state) - n.on <= days) ?? null;

const cast = (text, other, id) => (text ? text.replace(/\{outro(?=[:}])/g, `{${other ?? 'bia'}`).replace(/\{quem(?=[:}])/g, `{${id}`) : text);
/** "vendedor(a)" na forma certa para uma pessoa, e não para o jogador. */
export const forPerson = (text, id) => text.replace(/([\p{L}]+)\(a\)/gu, (_, w) => `{${id}:g|${w}|${w.endsWith('o') ? `${w.slice(0, -1)}a` : `${w}a`}|${w.endsWith('o') ? `${w.slice(0, -1)}e` : `${w}e`}}`).replace('garçom ou garçonete', `{${id}:g|garçom|garçonete|garçom}`);
/** Este capítulo combina com esta pessoa agora? */
function fits(state, data, arc, id) {
  const life = state.vida.people[id] ?? {}, npc = data.npcs.find((n) => n.id === id), rel = state.npcs[id];
  if (arc.who ? !arc.who.includes(id) : arc.not?.includes(id) || id === EX || (arc.not?.includes('mae') && ELDERS.includes(id))) return false;
  if (arc.voice && !arc.voice.includes(data.talks.voices[id])) return false;
  if (life.away && !arc.away) return false;
  if (arc.away && !life.away) return false;
  if (life.done?.includes(arc.id)) return false;
  // O mesmo capítulo não acontece com duas pessoas em seguida
  if (today(state) - (state.eventDays[`vida:${arc.id}`] ?? -999) < SAME_ARC) return false;
  // Quem está com o jogador não começa namoro com outra pessoa
  if (arc.kind === 'amor' && (state.social.with === id || [...ELDERS, 'chefe'].includes(id))) return false;
  if (arc.love !== undefined && !!life.love !== arc.love) return false;
  if (arc.affinity && (rel.affinity < arc.affinity[0] || rel.affinity > arc.affinity[1])) return false;
  if (arc.needs && !arc.needs.every((k) => life.done?.includes(k))) return false;
  if (arc.pair && !partnerFor(state, data, id)) return false;
  return !!npc && isKnown(state, id);
}
/** Com quem alguém poderia começar a namorar: outra pessoa que você conhece, livre e que não está com você. */
function partnerFor(state, data, id) {
  const list = data.npcs.filter((n) => n.id !== id && !isFamily(n.id) && !['chefe', EX].includes(n.id) && isKnown(state, n.id) && state.social.with !== n.id && !state.vida.people[n.id]?.love && !isAway(state, n.id));
  return list.length ? list[hashSeed(`${state.seed}:casal:${id}:${state.month}`) % list.length].id : null;
}

/** Aplica um passo do capítulo: muda a vida da pessoa e conta a novidade. Devolve o evento que ele chama, se houver. */
function step(state, data, id, arc, at) {
  const life = lifeOf(state, id), node = arc.steps[at];
  const { set = {} } = node, other = life.arc?.other ?? null;
  for (const [k, v] of Object.entries(set)) {
    if (k === 'love') { if (v && other) { life.love = other; lifeOf(state, other).love = id; } else if (!v && life.love) { const ex = life.love; life.love = null; if (state.vida.people[ex]) state.vida.people[ex].love = null; } } else if (v === null) delete life[k]; else life[k] = v;
  }
  if (node.affinity) addNpcHistory(state, id, node.affinity, 'A vida seguiu');
  if (node.text) addNews(state, { who: id, kind: arc.id, text: cast(node.text, other, id), post: cast(node.post, other, id), tone: node.tone ?? 'bom' });
  const next = node.go ? weightedPick(state, node.go) : null;
  if (!next) { life.done = [...(life.done ?? []), arc.id].slice(-12); life.free = today(state) + REST; delete life.arc; } else life.arc = { id: arc.id, step: next.to, on: today(state) + randomInt(state, ...next.after), other };
  return node.event ? { event: node.event, who: id } : null;
}

/** Uma noite na vida de todo mundo. Devolve os eventos que os capítulos pedem. */
export function liveOneDay(state, data) {
  const now = today(state), events = [];
  const people = data.npcs.map((n) => n.id).filter((id) => isKnown(state, id));
  let open = 0;
  for (const id of people) {
    const arc = state.vida.people[id]?.arc;
    if (!arc) continue;
    const def = data.lives.find((a) => a.id === arc.id);
    if (!def?.steps[arc.step]) { delete state.vida.people[id].arc; continue; }
    open += 1;
    if (arc.on > now) continue;
    const res = step(state, data, id, def, arc.step);
    if (res) events.push(res);
  }
  if (open >= MAX_OPEN || random(state) > 0.22) return events;
  const ready = people.filter((id) => !state.vida.people[id]?.arc && (state.vida.people[id]?.free ?? 0) <= now);
  const pairs = ready.flatMap((id) => data.lives.filter((arc) => fits(state, data, arc, id)).map((arc) => ({ id, arc })));
  const pick = weightedPick(state, pairs, (p) => p.arc.weight ?? 1);
  if (!pick) return events;
  const life = lifeOf(state, pick.id);
  state.eventDays[`vida:${pick.arc.id}`] = now;
  life.arc = { id: pick.arc.id, step: 'inicio', on: now, other: pick.arc.pair ? partnerFor(state, data, pick.id) : life.love ?? null };
  const res = step(state, data, pick.id, pick.arc, 'inicio');
  if (res) events.push(res);
  return events;
}

// ---------- Conversar sobre a novidade
/** A novidade que vocês ainda não comentaram, das últimas três semanas. */
export const freshNews = (state, id) => { const n = state.vida.on && !isAway(state, id) ? newsOf(state, id) : null; return n && state.vida.talks[id] !== n.on ? n : null; };
/** A conversa depende da notícia, da intimidade e de haver romance. Todas são eventos comuns, em data/events.json. */
export function newsEvent(state, data, id, news) {
  if (state.npcs[id].affinity < 35) return 'vd_novidade_fria';
  const turn = (...ids) => ids.reduce((a, b) => ((state.vida.seen[b] ?? 0) < (state.vida.seen[a] ?? 0) ? b : a));
  if (news.tone === 'ruim') return turn('vd_novidade_ruim', 'vd_novidade_ruim2');
  return state.social.with !== id && canDate(id) && ['solteiro', 'complicado'].includes(state.social.love) && !state.vida.people[id]?.love ? 'vd_novidade_clima' : turn('vd_novidade_boa', 'vd_novidade_boa2', 'vd_novidade_boa3');
}
/** Põe a notícia dentro do texto da conversa. */
export function tellNews(state, event, who) {
  const news = who && event.description?.includes('{novidade}') ? newsOf(state, who, 60) : null;
  return news ? { ...event, description: event.description.replace('{novidade}', news.text) } : event;
}
