/**
 * Conversa cara a cara com quem está no mesmo lugar. O que dá para fazer depende de quem é, da intimidade e do que já aconteceu.
 * As falas ficam em data/talks.json, por voz e por condição, e as últimas ditas não se repetem.
 */
import { absoluteDay } from './calendar.js';
import { random } from './rng.js';
import { addNpcHistory, applyEffects, resolveEffects } from './effects.js';
import { meetsConditions } from './events.js';
import { recall, remember } from './memory.js';
import { canDate, isKnown, personOf } from './people.js';
import { loveChance, npcActions } from './relationships.js';
import { meetBlock } from './meet.js';
import { presentAt } from './presence.js';

const fail = (reason) => ({ ok: false, reason });
const today = (s) => absoluteDay(s.month, s.day);
const KEEP = 5;
const MINUTES = { papo: 15, elogio: 5, ajuda: 20, flerte: 10, ignorar: 0 };
const EFFECTS = { papo: { social: 3, happiness: 3 }, elogio: { happiness: 1 }, ignorar: { energy: 1 } };
/** O que a ajuda de cada um rende. */
const HELP = { trabalho: { job: { prod: 3 }, stress: -4 }, faculdade: { knowledge: 3 }, chefe: { job: { prod: 2, stability: 2 }, xp: 2 }, familia: { stress: -7, hunger: -10 }, outro: { stress: -4, xp: 1 } };
const CLOSE = 60;

const key = (action, id) => `cara_${action}_${id}`;
/** Fala que combina com a situação. A mais específica ganha, e o sorteio evita as últimas ditas. */
export function lineFor(state, data, id, action, { no = false, again = false } = {}) {
  const { voices, lines } = data.talks;
  const rel = state.npcs[id], fresh = !isKnown(state, id), bond = state.social.with === id && state.social.love !== 'solteiro';
  const fits = (l) => l.action === action && !!l.no === no && !!l.again === again && (!l.voice || l.voice === voices[id]) && !l.notvoice?.includes(voices[id]) && (!l.who || l.who === id)
    && (l.new === undefined ? !fresh || no || action !== 'papo' : l.new === fresh) && (!l.bond || bond) && (!l.tier || (rel.affinity >= l.tier[0] && rel.affinity <= l.tier[1]))
    && (!l.places || l.places.includes(state.place)) && (!l.mem || recall(state, { ...l.mem, who: id })) && meetsConditions(state, data, l.when);
  const said = rel.said ?? [];
  const all = lines.map((l, i) => ({ l, i })).filter(({ l }) => fits(l) && !(fresh && (l.mem || l.when)));
  const news = all.filter(({ i }) => !said.includes(i));
  const other = all.filter(({ i }) => i !== said[0]);
  const pool = news.length ? news : other.length ? other : all;
  if (!pool.length) return 'Vocês trocaram um aceno.';
  const weight = ({ l }) => 1 + (l.mem ? 5 : 0) + (l.bond ? 4 : 0) + (l.when ? 3 : 0) + (l.tier ? 1 : 0);
  let n = random(state) * pool.reduce((t, x) => t + weight(x), 0);
  const pick = pool.find((x) => (n -= weight(x)) < 0) ?? pool[0];
  rel.said = [pick.i, ...said].slice(0, KEEP);
  return pick.l.text;
}

/** Quanto a pessoa topa ajudar. Quem já recebeu ajuda sua retribui. */
export const helpChance = (state, id) => Math.min(0.95, 0.35 + state.npcs[id].affinity / 160 + (recall(state, { key: ['emprestou', 'mudanca', 'dividiu', 'cedeu', 'foi', 'indicou'], who: id }) ? 0.25 : 0));

function effectsOf(state, data, id, action) {
  const npc = personOf(state, data, id), known = isKnown(state, id), day = state.limits.day;
  const more = day.cara ?? 0;
  if (action === 'papo') { const n = known ? (state.npcs[id].affinity >= 70 ? 2 : 3) : 3; return resolveEffects(state, data, { ...(more > 3 ? { energy: -2 } : EFFECTS.papo), affinity: { [id]: n } }); }
  if (action === 'elogio') return resolveEffects(state, data, { ...EFFECTS.elogio, affinity: { [id]: id === 'chefe' ? 1 : 3 } });
  if (action === 'ajuda') return resolveEffects(state, data, { ...(HELP[npc.role] ?? HELP.outro), affinity: { [id]: known ? -1 : 1 } });
  if (action === 'ignorar') return resolveEffects(state, data, { ...EFFECTS.ignorar, ...(known ? { affinity: { [id]: -4 } } : {}) });
  return {};
}

/** Ações com uma pessoa presente, com efeito e motivo quando não dá. */
export function faceActions(state, data, id) {
  if (!presentAt(state, data, state.place).includes(id)) return [];
  const known = isKnown(state, id), day = state.limits.day, { affinity } = state.npcs[id];
  const item = (action, label, reason = '', more = {}) => ({ id: action, label, ok: !reason, reason, minutes: MINUTES[action] ?? 0, preview: effectsOf(state, data, id, action), ...more });
  const once = (action, text) => (day[key(action, id)] ? text : '');
  const tired = state.attrs.energy < 5 ? 'Sem energia nem para dizer oi.' : '';
  const list = [];
  if (!known) list.push(item('conhecer', 'Se apresentar', meetBlock(state, data, id), { minutes: 0, preview: null, hint: 'Se der certo, vocês trocam contato e a pessoa entra no ZapZap.' }));
  list.push(item('papo', 'Puxar assunto', tired || once('papo', 'Vocês já conversaram hoje.')));
  list.push(item('elogio', 'Elogiar', once('elogio', 'Um elogio por dia. O segundo parece plano.')));
  list.push(item('ajuda', 'Pedir ajuda', once('ajuda', 'Você já pediu ajuda hoje.') || (!known && affinity < 18 ? 'Converse um pouco antes de pedir algo.' : ''), { hint: `Chance ${helpChance(state, id) >= 0.7 ? 'boa' : helpChance(state, id) >= 0.5 ? 'média' : 'baixa'} de ouvir um sim.` }));
  if (known) {
    const app = npcActions(state, data, personOf(state, data, id));
    for (const a of app.filter((x) => ['novidade', 'invite', 'flirt', 'ficar', 'namorar', 'favor', 'sorry'].includes(x.id))) list.push({ ...a, via: 'contato', minutes: a.id === 'invite' ? 120 : 0, preview: null });
  } else if (canDate(id) && ['solteiro', 'complicado'].includes(state.social.love)) list.push(item('flerte', 'Flertar', tired || once('flerte', 'Uma cantada por dia já é bastante.') || (affinity < 20 ? 'Vocês nem conversaram ainda.' : ''), { preview: null, hint: 'Pode aproximar ou criar um climão.' }));
  if (id !== 'mae') list.push(item('ignorar', 'Ignorar', once('ignorar', 'Você já ignorou uma vez hoje.')));
  return list;
}

/** Faz a ação. Apresentar-se e o que já existe no celular seguem pelas regras de sempre; quem gasta o tempo é o motor. */
export function faceToFace(state, data, id, action) {
  const item = faceActions(state, data, id).find((a) => a.id === action && !a.via);
  if (!item) return fail('Essa pessoa não está aqui agora.');
  if (!item.ok) return fail(item.reason);
  const { day } = state.limits;
  const again = action === 'elogio' && state.npcs[id].history.slice(0, 3).some((h) => h.text === 'Um elogio seu' && today(state) - absoluteDay(h.month, h.day) <= 2);
  day[key(action, id)] = 1;
  const done = (fx, text, desc) => { const res = applyEffects(state, data, fx, { desc }); return { ok: true, minutes: item.minutes, text, effects: res.applied }; };
  if (action === 'papo') {
    day.cara = (day.cara ?? 0) + 1; day.conversas = (day.conversas ?? 0) + 1;
    if (isKnown(state, id)) state.npcs[id].lastTalk = today(state);
    return done(item.preview, lineFor(state, data, id, 'papo'), 'Conversaram pessoalmente');
  }
  if (action === 'elogio') return done(again ? {} : item.preview, lineFor(state, data, id, 'elogio', { again }), 'Um elogio seu');
  if (action === 'ajuda') {
    if (random(state) >= helpChance(state, id)) return done({ affinity: { [id]: -1 } }, lineFor(state, data, id, 'ajuda', { no: true }), 'Não pôde ajudar');
    remember(state, { key: 'ajudado', who: id, text: `{${id}} ajudou você` });
    return done(item.preview, lineFor(state, data, id, 'ajuda'), 'Ajudou você');
  }
  if (action === 'flerte') {
    const yes = random(state) < loveChance(state, id, 'flirt') + 0.05;
    return done(yes ? { affinity: { [id]: 6 }, happiness: 5 } : { affinity: { [id]: -3 }, happiness: -3 }, lineFor(state, data, id, 'flerte', { no: !yes }), yes ? 'Rolou um clima' : 'Uma cantada que não colou');
  }
  const near = isKnown(state, id) && state.npcs[id].affinity >= CLOSE;
  const text = lineFor(state, data, id, 'ignorar');
  if (isKnown(state, id)) { addNpcHistory(state, id, 0, 'Você passou reto'); if (near) remember(state, { key: 'ignorou_pessoa', who: id, text: 'você passou reto' }); }
  return done(item.preview, text, 'Você ignorou');
}
