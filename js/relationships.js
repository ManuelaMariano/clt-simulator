/** Interações com os personagens. O texto muda com a afinidade e com o que já aconteceu. */
import { absoluteDay } from './calendar.js';
import { random } from './rng.js';
import { updateAttributes } from './gameState.js';
import { addNpcHistory, applyEffects, resolveEffects } from './effects.js';
import { canPay, formatMoney } from './economy.js';
import { EX, isKnown, personOf } from './people.js';

const TALKS_PER_DAY = 3;
const INVITE_COST = 4000;
const INVITE_AFFINITY = 40;
const INVITE_GAP = 4;
const INVITE_ENERGY = 10;
const dayNow = (s) => absoluteDay(s.month, s.day);

export function mood(affinity) {
  if (affinity >= 85) return 'Inseparáveis';
  if (affinity >= 65) return 'Próximos';
  if (affinity >= 40) return 'De boa';
  if (affinity >= 20) return 'Distantes';
  return 'Climão';
}

export function npcLine(state, npc) {
  const flag = Object.keys(npc.lines.flags).find((f) => state.flags.includes(f));
  const rel = state.npcs[npc.id];
  // Assuntos marcantes aparecem em dias alternados para a conversa não repetir
  if (flag && (rel.history.length + state.day) % 2 === 0) return npc.lines.flags[flag];
  return rel.affinity >= 70 ? npc.lines.high : rel.affinity >= 35 ? npc.lines.mid : npc.lines.low;
}

/** Efeitos de um rolê aceito, com personalidade e modificadores. A prévia e a cobrança usam esta mesma conta. */
const inviteEffects = (state, data, npcId) => resolveEffects(state, data, { moneyCents: -INVITE_COST, happiness: 20, social: 9, energy: -10, stress: -10, affinity: { [npcId]: 10 }, counters: { roles: 1 }, invite: 'mine' }, ['social']);
const inviteChance = (affinity) => Math.min(1, 0.35 + affinity / 150);
/** O que o convite custa e a chance de ouvir um sim, antes de chamar. Recusa não custa dinheiro nem tempo. */
export function invitePreview(state, data, npcId) {
  const effects = inviteEffects(state, data, npcId);
  return { effects, cents: -effects.moneyCents, periods: 1, chance: inviteChance(state.npcs[npcId].affinity) };
}

const dias = (n) => `${n} dia${n > 1 ? 's' : ''}`;

/** Por que o convite está bloqueado e o que fazer para liberar. Vazio quando dá. */
function inviteBlock(state, data, npc) {
  const { affinity, lastInvite } = state.npcs[npc.id];
  const wait = INVITE_GAP - (dayNow(state) - lastInvite);
  if (npc.id === 'chefe') return 'Você não quer isso.';
  if (affinity < INVITE_AFFINITY) return `Falta intimidade: ${affinity} de ${INVITE_AFFINITY}. Bata um papo por dia${affinity < 35 ? ' ou peça desculpas' : ''} para aumentar.`;
  if (wait > 0) return `Você já convidou há pouco. Tente de novo em ${dias(wait)}.`;
  if (state.period < 1) return 'Só à tarde ou à noite. Faça algo que gaste a manhã e volte aqui.';
  if (state.period > 2) return 'O dia já acabou. Tente amanhã, à tarde ou à noite.';
  if (state.attrs.energy < INVITE_ENERGY) return `Energia ${state.attrs.energy} de ${INVITE_ENERGY}. Durma ou tire um cochilo antes.`;
  const cost = -inviteEffects(state, data, npc.id).moneyCents;
  if (!canPay(state, cost)) return `O rolê custa ${formatMoney(cost)}, e nem o saldo nem o limite cobrem. Junte esse valor ou libere limite pagando a fatura.`;
  return '';
}

export function npcActions(state, data, npc) {
  const rel = state.npcs[npc.id];
  const today = dayNow(state);
  if (!isKnown(state, npc.id)) return [];
  const over = npc.id === EX && state.flags.includes('superou');
  const check = (id, label, reason) => ({ id, label, ok: !reason, reason: reason || '' });
  const talks = state.limits.day.conversas ?? 0;
  return [
    check('talk', 'Bater um papo', over ? 'Página virada.' : rel.lastTalk === today ? 'Vocês já conversaram hoje. Amanhã tem mais.' : talks >= TALKS_PER_DAY ? `Você já conversou com ${TALKS_PER_DAY} pessoas hoje. A bateria social volta amanhã.` : ''),
    check('invite', 'Chamar para sair', over ? 'Melhor não.' : inviteBlock(state, data, npc)),
    check('favor', npc.lines.favor.text, over ? 'Você está melhor assim.' : rel.affinity < 75 ? `Exige muita amizade: ${rel.affinity} de 75.` : today - rel.lastFavor < 30 ? `Um favor por mês. Libera em ${dias(30 - (today - rel.lastFavor))}.` : ''),
    ...(rel.affinity < 35 && !over ? [check('sorry', 'Pedir desculpas', today - (rel.lastSorry ?? -99) < 4 ? `Dê um tempo. Tente em ${dias(4 - (today - rel.lastSorry))}.` : '')] : []),
  ];
}

/** Devolve { ok, text, effects, periods }. Quem consome tempo é o motor do jogo. */
export function interact(state, data, npcId, actionId) {
  const npc = personOf(state, data, npcId);
  if (!npc) return { ok: false, reason: 'Personagem desconhecido.' };
  const action = npcActions(state, data, npc).find((a) => a.id === actionId);
  if (!action?.ok) return { ok: false, reason: action?.reason ?? 'Ação inválida.' };
  const rel = state.npcs[npcId];
  const today = dayNow(state);
  if (actionId === 'talk') {
    const text = npcLine(state, npc);
    rel.lastTalk = today;
    state.limits.day.conversas = (state.limits.day.conversas ?? 0) + 1;
    addNpcHistory(state, npcId, rel.affinity >= 70 ? 1 : 3, 'Conversaram pelo ZapZap');
    return { ok: true, text, periods: 0, effects: updateAttributes(state, { social: 2, happiness: 2 }) };
  }
  if (actionId === 'sorry') {
    rel.lastSorry = today;
    const worked = random(state) < 0.65;
    addNpcHistory(state, npcId, worked ? 18 : 2, worked ? 'Fizeram as pazes' : 'Um pedido de desculpas meio torto');
    if (npcId === 'rafa' && worked) state.flags = state.flags.filter((f) => f !== 'brigaRafa');
    return { ok: true, periods: 0, text: worked ? `{${npcId}} aceitou suas desculpas.` : `{${npcId}} ainda precisa de um tempo.`, effects: updateAttributes(state, { stress: worked ? -6 : 2 }) };
  }
  if (actionId === 'favor') {
    rel.lastFavor = today;
    const fx = resolveEffects(state, data, npc.lines.favor.effects);
    const res = applyEffects(state, data, fx, { desc: `Favor: {${npcId}}` });
    addNpcHistory(state, npcId, -8, 'Fez um favor para você');
    return { ok: true, periods: 0, text: npc.lines.favor.answer, effects: { ...res.applied, moneyCents: res.moneyCents } };
  }
  rel.lastInvite = today;
  if (random(state) > inviteChance(rel.affinity)) {
    addNpcHistory(state, npcId, -1, 'Não pôde sair com você');
    return { ok: true, periods: 0, text: `{${npcId}}: "Hoje não rola, mas marca de novo!"`, effects: updateAttributes(state, { happiness: -2 }) };
  }
  const fx = inviteEffects(state, data, npcId);
  const res = applyEffects(state, data, fx, { desc: `Rolê com {${npcId}}`, category: 'lazer' });
  if (!res.ok) return res;
  state.limits.day.lazer = 1;
  return { ok: true, periods: 1, text: `Você e {${npcId}} saíram, riram e dividiram a conta.`, effects: { ...res.applied, moneyCents: res.moneyCents } };
}
