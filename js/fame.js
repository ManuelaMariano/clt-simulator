/**
 * Reputação por área e circulação de informação. Trabalho usa a reputação de sempre; social, família e credibilidade ficam em `state.vida.fame`.
 * Um boato só anda entre pessoas que se conhecem (LINKS), uma conversa por dia. Ninguém sabe de nada sem alguém ter contado.
 */
import { absoluteDay, hasBoss } from './calendar.js';

import { random } from './rng.js';
import { addNpcHistory } from './effects.js';
import { isKnown } from './people.js';
import { has } from './traits.js';

export const AREAS = { trabalho: 'Trabalho', social: 'Vida social', familia: 'Família', cred: 'Credibilidade' };
export const startFame = () => ({ social: 50, familia: 60, cred: 50 });
export const fameOf = (state, area) => (area === 'trabalho' ? state.attrs.reputation : state.vida.fame[area]);
export function addFame(state, changes) {
  for (const [k, n] of Object.entries(changes)) if (k in state.vida.fame) state.vida.fame[k] = Math.min(100, Math.max(0, Math.round(state.vida.fame[k] + n)));
}
export const fameText = (n) => (n >= 80 ? 'Falam bem de você sem você pedir' : n >= 60 ? 'Bem visto(a)' : n >= 40 ? 'Sem opinião formada' : n >= 20 ? 'Andam comentando' : 'Seu nome virou verbo');

/** Quem conversa com quem. Gente nova da cidade fala com quem frequenta o mesmo lugar e com Bia, que fala com todos. */
const LINKS = { mae: ['bia', 'tia', 'pai', 'avo'], pai: ['mae', 'irma', 'irmao'], irma: ['mae', 'irmao', 'priminho', 'bia'], irmao: ['irma', 'priminho', 'rafa'], avo: ['mae', 'tia'], tia: ['mae', 'avo', 'priminho', 'pai'], priminho: ['irma', 'irmao', 'tia'], rafa: ['bia', 'duda', 'kaue'], bia: ['rafa', 'duda', 'kaue', 'mae'], duda: ['rafa', 'bia', 'chefe'], kaue: ['rafa', 'bia'], chefe: ['duda'], theo: ['bia'] };
const TALKATIVE = { fofoqueira: 0.55, piadista: 0.3, animada: 0.3, seca: 0.08, timida: 0.05, mae: 0.3, pai: 0.1, irmaos: 0.3, avo: 0.35, tia: 0.6, primo: 0.45, chefe: 0.15 };
export function friendsOf(data, id) {
  if (LINKS[id]) return LINKS[id];
  const place = data.npcs.find((n) => n.id === id)?.meet?.place;
  return ['bia', ...data.npcs.filter((n) => n.id !== id && n.meet && n.meet.place === place).map((n) => n.id)];
}

const KEEP = 12, LIFE = 25;
const today = (s) => absoluteDay(s.month, s.day);
/**
 * Começa um boato. `first` é quem soube, `target` é quem não podia saber, `event` é o que acontece se chegar lá.
 * `bad` diz se atrapalha a sua imagem, `about` é sobre quem.
 */
export function startRumor(state, { id, about = 'eu', first, target = null, event = null, bad = true, area = 'social', text }) {
  if (state.vida.rumors.some((r) => r.id === id && r.state === 'andando')) return;
  state.vida.rumors.push({ id, about, text, knows: [first], target, event, bad, area, on: today(state), state: 'andando' });
  if (state.vida.rumors.length > KEEP) state.vida.rumors.shift();
}
/** Um dia de conversa. Devolve os eventos que os boatos causaram. */
export function spreadRumors(state, data) {
  const events = [];
  const speed = has(state, 'reservado', 2) ? 0.7 : has(state, 'fofoqueiro', 2) ? 1.3 : 1;
  for (const r of state.vida.rumors) {
    if (r.state !== 'andando') continue;
    if (today(state) - r.on > LIFE) { r.state = 'esquecido'; continue; }
    for (const id of [...r.knows]) {
      const voice = data.talks.voices[id];
      const pool = friendsOf(data, id).filter((x) => !r.knows.includes(x) && x !== r.about && isKnown(state, x) && !state.vida.people[x]?.away && (x !== 'chefe' || hasBoss(state)));
      if (!pool.length || random(state) >= (TALKATIVE[voice] ?? 0.15) * speed) continue;
      const next = pool[Math.floor(random(state) * pool.length)];
      r.knows.push(next);
      if (r.about === 'eu') {
        if (r.bad) { addNpcHistory(state, next, -2, 'Ouviu falar de você'); addFame(state, { [r.area]: -2, cred: -1 }); } else { addNpcHistory(state, next, 1, 'Ouviu falar bem de você'); addFame(state, { [r.area]: 2 }); }
      }
      // Quem gosta de você e ouviu algo ruim vem perguntar
      if (r.about === 'eu' && r.bad && !r.asked && state.npcs[next].affinity >= 50 && random(state) < 0.5) { r.asked = true; events.push({ event: 'vd_boato_verdade', who: next }); }
      if (next === r.target) { r.state = 'chegou'; if (r.event) events.push({ event: r.event, who: r.about === 'eu' ? next : r.about }); break; }
    }
  }
  return events;
}
/** O que você sabe que estão falando: só o que alguém próximo te contaria. */
export function heardRumors(state) {
  return state.vida.rumors.filter((r) => r.state === 'andando' && r.knows.some((id) => (state.npcs[id]?.affinity ?? 0) >= 55));
}
/** Explicar, desmentir ou pedir desculpa a quem já ouviu. Funciona melhor com quem confia em você. */
export function answerRumor(state, id, way) {
  const r = heardRumors(state).find((x) => x.id === id);
  if (!r) return { ok: false, reason: 'Esse assunto já passou.' };
  if (state.limits.day.boato) return { ok: false, reason: 'Uma conversa dessas por dia.' };
  state.limits.day.boato = 1;
  const odds = { explicar: 0.45 + state.vida.fame.cred / 200, desmentir: 0.25 + state.vida.fame.cred / 160, desculpas: 0.85 }[way];
  if (odds === undefined) return { ok: false, reason: 'Resposta inválida.' };
  const good = random(state) < odds;
  if (good) { r.state = 'resolvido'; for (const x of r.knows) if (state.npcs[x]) addNpcHistory(state, x, way === 'desculpas' ? 3 : 2, 'Conversa sobre o boato'); addFame(state, { cred: way === 'desmentir' ? 1 : 3, [r.area]: 2 }); } else addFame(state, { cred: -3 });
  return { ok: true, good, text: good ? { explicar: 'Você contou o seu lado. Fez sentido, e o assunto murchou.', desmentir: 'Você negou com calma. Acreditaram.', desculpas: 'Você assumiu e pediu desculpa. Doeu menos do que parecia.' }[way] : 'A conversa não convenceu. Agora comentam a explicação também.' };
}
