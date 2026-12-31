/** Interações com os personagens. O texto muda com a afinidade e com o que já aconteceu. */
import { absoluteDay } from './calendar.js';
import { DAY_MINUTES, hhmm } from './time.js';
import { conflictsOf } from './routine.js';
import { random } from './rng.js';
import { updateAttributes } from './gameState.js';
import { addNpcHistory, applyEffects, resolveEffects } from './effects.js';
import { canPay, formatMoney } from './economy.js';
import { freshNews } from './npcLife.js';
import { EX, canDate, choosePar, hasPartner, isKnown, personOf } from './people.js';

const TALKS_PER_DAY = 3;
const INVITE_COST = 4000;
const INVITE_AFFINITY = 40;
const INVITE_GAP = 4;
const INVITE_ENERGY = 10;
const INVITE_MINUTES = 120;
/** Rolê combinado na hora só cabe do meio-dia até dar tempo de voltar. */
const INVITE_FROM = 660;
const TALK_MINUTES = 10;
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
  return { effects, cents: -effects.moneyCents, minutes: INVITE_MINUTES, chance: inviteChance(state.npcs[npcId].affinity) };
}

const dias = (n) => `${n} dia${n > 1 ? 's' : ''}`;

/** Por que o convite está bloqueado e o que fazer para liberar. Vazio quando dá. */
function inviteBlock(state, data, npc) {
  const { affinity, lastInvite } = state.npcs[npc.id];
  const wait = INVITE_GAP - (dayNow(state) - lastInvite);
  if (npc.id === 'chefe') return 'Você não quer isso.';
  if (affinity < INVITE_AFFINITY) return `Falta intimidade: ${affinity} de ${INVITE_AFFINITY}. Bata um papo por dia${affinity < 35 ? ' ou peça desculpas' : ''} para aumentar.`;
  if (wait > 0) return `Você já convidou há pouco. Tente de novo em ${dias(wait)}.`;
  if (state.shift) return 'Você está no expediente. Chame depois.';
  if (state.minute < INVITE_FROM) return `Muito cedo para um rolê. Chame a partir das ${hhmm(INVITE_FROM)}.`;
  if (state.minute + INVITE_MINUTES > DAY_MINUTES + 30) return 'Já é tarde. Tente amanhã, à tarde ou à noite.';
  const clash = conflictsOf(state, data, state.minute, state.minute + INVITE_MINUTES).find((c) => !c.light);
  if (clash) return `Não dá tempo: ${clash.title.toLowerCase()} às ${hhmm(clash.from)}.`;
  if (state.attrs.energy < INVITE_ENERGY) return `Energia ${state.attrs.energy} de ${INVITE_ENERGY}. Durma ou tire um cochilo antes.`;
  const cost = -inviteEffects(state, data, npc.id).moneyCents;
  if (!canPay(state, cost)) return `O rolê custa ${formatMoney(cost)}, e nem o saldo nem o limite cobrem. Junte esse valor ou libere limite pagando a fatura.`;
  return '';
}

const FLIRT_AFFINITY = 30, STAY_AFFINITY = 45, DATE_AFFINITY = 65;
const ASK_GAP = 3;
const LOVE_CHANCE = { flirt: (a) => 0.45 + a / 150, ficar: (a) => 0.35 + a / 130, namorar: (a) => 0.25 + a / 130 };
export const loveChance = (state, id, action) => (LOVE_CHANCE[action] ? Math.min(0.95, LOVE_CHANCE[action](state.npcs[id].affinity)) : null);

/** O que vocês são. Só vale para quem pode virar par. */
export function bondOf(state, id) {
  if (!canDate(id)) return '';
  if (state.social.with !== id) return 'Amizade';
  return { solteiro: 'Paquera', ficando: 'Ficando', namorando: 'Namorando', casado: 'Casamento', complicado: 'É complicado' }[state.social.love] ?? 'Amizade';
}

/** Paquerar, ficar, namorar ou voltar à amizade. A decisão é sempre do jogador, e a outra pessoa também pode dizer não. */
function loveActions(state, id, check) {
  const { love, with: par } = state.social;
  if (!canDate(id) || love === 'sem_interesse') return [];
  const { affinity, lastFlirt = -99, lastAsk = -99 } = state.npcs[id];
  const today = dayNow(state);
  const near = (min) => (affinity < min ? `Falta intimidade: ${affinity} de ${min}.` : '');
  const wait = today - lastAsk < ASK_GAP ? `Vocês falaram disso há pouco. Tente em ${dias(ASK_GAP - (today - lastAsk))}.` : '';
  if (par && par !== id && love !== 'solteiro') return [check('flirt', 'Paquerar', `Você está com {${par}}. Para mudar isso, abra o contato e toque em "Ser só amizade".`)];
  const list = [];
  if (par !== id) return [check('flirt', 'Paquerar', near(FLIRT_AFFINITY) || (lastFlirt === today ? 'Uma cantada por dia já é bastante.' : ''))];
  if (love === 'solteiro') list.push(check('flirt', 'Paquerar', lastFlirt === today ? 'Uma cantada por dia já é bastante.' : ''), check('ficar', 'Chamar para ficar', near(STAY_AFFINITY) || wait));
  if (['solteiro', 'ficando', 'complicado'].includes(love)) list.push(check('namorar', 'Pedir em namoro', near(DATE_AFFINITY) || wait));
  return [...list, check('amizade', 'Ser só amizade', '')];
}

function love(state, data, id, action) {
  const rel = state.npcs[id];
  const done = (effects, text, desc) => {
    const res = applyEffects(state, data, resolveEffects(state, data, effects), { desc });
    return { ok: true, minutes: 0, text, effects: res.applied };
  };
  if (action === 'amizade') {
    const { love: was } = state.social;
    if (was === 'solteiro') { choosePar(state, data, null); addNpcHistory(state, id, 0, 'Ficou só na amizade'); return { ok: true, minutes: 0, text: `Você e {${id}} seguem na amizade. Sem climão.`, effects: {} }; }
    return done({ love: 'solteiro', affinity: { [id]: was === 'ficando' ? -5 : -15 }, stress: was === 'complicado' ? -8 : 4 }, was === 'ficando' ? `{${id}}: "De boa. A gente sempre riu mais como amizade mesmo."` : `Foi uma conversa longa. {${id}} pediu um tempo, e vocês combinaram de continuar amigos.`, 'Viraram só amizade');
  }
  const yes = random(state) < loveChance(state, id, action);
  if (action === 'flirt') {
    rel.lastFlirt = dayNow(state);
    if (!yes) return done({ affinity: { [id]: -3 }, happiness: -2 }, `{${id}} respondeu com uma figurinha de joinha. Doeu.`, 'Uma cantada que não colou');
    choosePar(state, data, id);
    return done({ affinity: { [id]: 6 }, happiness: 5 }, `{${id}}: "Para, que eu acredito." Não era para parar.`, 'Rolou um clima');
  }
  rel.lastAsk = dayNow(state);
  if (action === 'ficar') {
    if (!yes) return done({ affinity: { [id]: -4 }, happiness: -4 }, `{${id}}: "Hoje não. Mas gostei que você perguntou."`, 'Ainda não ficaram');
    return done({ love: 'ficando', affinity: { [id]: 8 }, happiness: 12, social: 3, counters: { romance: 1 } }, `Aconteceu! Você e {${id}} estão ficando. Ninguém definiu nada, e está ótimo.`, 'Começaram a ficar');
  }
  if (!yes) return done({ affinity: { [id]: -6 }, happiness: -7 }, `{${id}}: "Eu gosto de você. Só não quero correr."`, 'Um pedido de namoro sem resposta');
  return done({ flags: ['namoro'], affinity: { [id]: 12 }, happiness: 20, social: 4, stress: -6, counters: { romance: 1 } }, `{${id}} disse sim antes de você terminar a frase. É namoro!`, 'Começaram a namorar');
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
    ...(freshNews(state, npc.id) && !over ? [check('novidade', 'Perguntar da novidade', '')] : []),
    check('invite', 'Chamar para sair', over ? 'Melhor não.' : inviteBlock(state, data, npc)),
    check('favor', npc.lines.favor.text, over ? 'Você está melhor assim.' : rel.affinity < 75 ? `Exige muita amizade: ${rel.affinity} de 75.` : today - rel.lastFavor < 30 ? `Um favor por mês. Libera em ${dias(30 - (today - rel.lastFavor))}.` : ''),
    ...(rel.affinity < 35 && !over ? [check('sorry', 'Pedir desculpas', today - (rel.lastSorry ?? -99) < 4 ? `Dê um tempo. Tente em ${dias(4 - (today - rel.lastSorry))}.` : '')] : []),
    ...loveActions(state, npc.id, check),
  ];
}

/** Devolve { ok, text, effects, minutes }. Quem consome tempo é o motor do jogo. */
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
    return { ok: true, text, minutes: TALK_MINUTES, effects: updateAttributes(state, { social: 2, happiness: 2 }) };
  }
  if (actionId === 'sorry') {
    rel.lastSorry = today;
    const worked = random(state) < 0.65;
    addNpcHistory(state, npcId, worked ? 18 : 2, worked ? 'Fizeram as pazes' : 'Um pedido de desculpas meio torto');
    if (npcId === 'rafa' && worked) state.flags = state.flags.filter((f) => f !== 'brigaRafa');
    return { ok: true, minutes: 0, text: worked ? `{${npcId}} aceitou suas desculpas.` : `{${npcId}} ainda precisa de um tempo.`, effects: updateAttributes(state, { stress: worked ? -6 : 2 }) };
  }
  if (actionId === 'favor') {
    rel.lastFavor = today;
    const fx = resolveEffects(state, data, npc.lines.favor.effects);
    const res = applyEffects(state, data, fx, { desc: `Favor: {${npcId}}` });
    addNpcHistory(state, npcId, -8, 'Fez um favor para você');
    return { ok: true, minutes: 0, text: npc.lines.favor.answer, effects: { ...res.applied, moneyCents: res.moneyCents } };
  }
  if (['flirt', 'ficar', 'namorar', 'amizade'].includes(actionId)) return love(state, data, npcId, actionId);
  rel.lastInvite = today;
  if (random(state) > inviteChance(rel.affinity)) {
    addNpcHistory(state, npcId, -1, 'Não pôde sair com você');
    return { ok: true, minutes: 0, text: `{${npcId}}: "Hoje não rola, mas marca de novo!"`, effects: updateAttributes(state, { happiness: -2 }) };
  }
  const fx = inviteEffects(state, data, npcId);
  const res = applyEffects(state, data, fx, { desc: `Rolê com {${npcId}}`, category: 'lazer' });
  if (!res.ok) return res;
  state.limits.day.lazer = 1;
  return { ok: true, minutes: INVITE_MINUTES, text: `Você e {${npcId}} saíram, riram e dividiram a conta.`, effects: { ...res.applied, moneyCents: res.moneyCents } };
}
