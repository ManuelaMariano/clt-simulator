/** Interações com os personagens. O texto muda com a afinidade e com o que já aconteceu. */
import { absoluteDay, hasBoss } from './calendar.js';
import { random } from './rng.js';
import { updateAttributes } from './gameState.js';
import { addNpcHistory, applyEffects, resolveEffects } from './effects.js';
import { canPay } from './economy.js';

const TALKS_PER_DAY = 3;
const INVITE_COST = 4000;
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

export function npcActions(state, data, npc) {
  const rel = state.npcs[npc.id];
  const today = dayNow(state);
  const noBoss = npc.id === 'chefe' && !hasBoss(state);
  const blocked = noBoss || (npc.id === 'theo' && state.flags.includes('superou'));
  const check = (id, label, reason) => ({ id, label, ok: !reason, reason: reason || '' });
  const talks = state.limits.day.conversas ?? 0;
  return [
    check('talk', 'Bater um papo', noBoss ? 'Você não tem chefe agora. Aproveite.' : blocked ? 'Página virada.' : rel.lastTalk === today ? 'Vocês já conversaram hoje.' : talks >= TALKS_PER_DAY ? 'Sua bateria social de hoje acabou.' : ''),
    check('invite', 'Chamar para sair (R$ 40, 1 período)', blocked ? 'Melhor não.' : npc.id === 'chefe' ? 'Você não quer isso.' : rel.affinity < 40 ? 'Vocês precisam ser mais próximos (40).' : today - rel.lastInvite < 4 ? 'Espere alguns dias.' : state.period < 1 || state.period > 2 ? 'À tarde ou à noite.' : state.attrs.energy < 10 ? 'Sem energia.' : !canPay(state, INVITE_COST) ? 'Sem saldo nem limite.' : ''),
    check('favor', npc.lines.favor.text, blocked ? 'Você está melhor assim.' : rel.affinity < 75 ? 'Exige muita amizade (75).' : today - rel.lastFavor < 30 ? 'Um favor por mês.' : ''),
    ...(rel.affinity < 35 && !blocked ? [check('sorry', 'Pedir desculpas', today - (rel.lastSorry ?? -99) < 4 ? 'Dê um tempo.' : '')] : []),
  ];
}

/** Devolve { ok, text, effects, periods }. Quem consome tempo é o motor do jogo. */
export function interact(state, data, npcId, actionId) {
  const npc = data.npcs.find((n) => n.id === npcId);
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
    return { ok: true, periods: 0, text: worked ? `${npc.name} aceitou suas desculpas.` : `${npc.name} ainda precisa de um tempo.`, effects: updateAttributes(state, { stress: worked ? -6 : 2 }) };
  }
  if (actionId === 'favor') {
    rel.lastFavor = today;
    const fx = resolveEffects(state, data, npc.lines.favor.effects);
    const res = applyEffects(state, data, fx, { desc: `Favor: ${npc.name}` });
    addNpcHistory(state, npcId, -8, 'Fez um favor para você');
    return { ok: true, periods: 0, text: npc.lines.favor.answer, effects: { ...res.applied, moneyCents: res.moneyCents } };
  }
  rel.lastInvite = today;
  if (random(state) > 0.35 + rel.affinity / 150) {
    addNpcHistory(state, npcId, -1, 'Não pôde sair com você');
    return { ok: true, periods: 0, text: `${npc.name}: "Hoje não rola, mas marca de novo!"`, effects: updateAttributes(state, { happiness: -2 }) };
  }
  const fx = resolveEffects(state, data, { moneyCents: -INVITE_COST, happiness: 20, social: 9, energy: -10, stress: -10, affinity: { [npcId]: 10 }, counters: { roles: 1 }, invite: 'yes' }, ['social']);
  const res = applyEffects(state, data, fx, { desc: `Rolê com ${npc.name}`, category: 'lazer' });
  if (!res.ok) return res;
  state.limits.day.lazer = 1;
  return { ok: true, periods: 1, text: `Você e ${npc.name} saíram, riram e dividiram a conta.`, effects: { ...res.applied, moneyCents: res.moneyCents } };
}
