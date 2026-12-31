/**
 * Emoções da partida: quais valem agora, quanto pesam e o que fazem. Cálculo puro sobre o estado, sem tela e sem sorteio.
 * Quase todas saem dos atributos. As que nascem de um acontecimento guardam só até quando duram, em `state.moods.until`.
 * As penalidades de fome, estresse, saúde, tristeza e solidão que o motor já cobrava moram aqui: a janela mostra e o motor
 * aplica a mesma tabela, então nada é cobrado duas vezes. Textos em data/moods.json.
 */
import { absoluteDay, agendaOf, examsOf, hasBoss, isWorkday, weekdayOf } from './calendar.js';
import { DAY_MINUTES } from './time.js';
import { committedThisMonth, openBills } from './economy.js';
import { LIMITS, expectedGrade } from './gameState.js';

/** Um terço de dia. As durações foram pensadas nele. */
const THIRD = DAY_MINUTES / 3;
/** Quantos minutos dura cada emoção que nasce de um acontecimento. */
export const DURATION = Object.fromEntries(Object.entries({ ressaca_moral: 2, salario_conta: 2, orgulhoso: 6, descansado: 2, ressaca: 2, pos_role: 3, frustrado: 3, bateria_social: 3, arrependido: 4, empolgado: 4, economizou: 4, apaixonado: 6, realizado: 6, coracao_partido: 6 }).map(([id, n]) => [id, n * THIRD]));
/** Uma emoção que começa apaga a que diz o contrário. */
const CANCELS = { apaixonado: ['coracao_partido'], coracao_partido: ['apaixonado'], pos_role: ['frustrado'], bateria_social: ['pos_role'], arrependido: ['economizou'], economizou: ['arrependido'], ressaca: ['descansado'] };
/** Conquistas que dão orgulho de verdade. As outras são piada ou aviso. */
const PROUD = new Set(['guerreiro_clt', 'adulto_funcional', 'academico', 'reserva', 'chef', 'rato_academia', 'nerd', 'promovido', 'recomeco', 'contratado', 'pj', 'inimigo61', 'chefia', 'melhor_amigo', 'filho_ano', 'sonho', 'patrimonio']);

/** Minuto corrido da partida. É a régua das durações. */
export const nowOf = (s) => absoluteDay(s.month, s.day) * DAY_MINUTES + s.minute;
export const timeLeft = (s, id) => Math.max(0, (s.moods.until[id] ?? 0) - nowOf(s));
const lasting = (s, id) => (timeLeft(s, id) > 0 ? 1 : 0);

export function startMood(s, id) {
  if (!DURATION[id]) throw new Error(`Emoção sem duração: ${id}`);
  for (const other of CANCELS[id] ?? []) delete s.moods.until[other];
  s.moods.until[id] = nowOf(s) + DURATION[id];
}
export function clearExpired(s) { for (const id of Object.keys(s.moods.until)) if (!timeLeft(s, id)) delete s.moods.until[id]; }

// ---------- Regras: cada uma devolve a intensidade, de 0 (não vale) a 3
/** Vida social abaixo disto já faz falta. Abaixo de LIMITS.lonely, dói a cada período. */
const ALONE = 35;
const high = (v, ...cuts) => cuts.filter((c) => v >= c).length;
const low = (v, ...cuts) => cuts.filter((c) => v <= c).length;
const lateBills = (s) => s.bills.filter((b) => !b.paid && b.late).length;
/** Dívidas da vida. O capital de quem abriu um negócio já começa assim e não assusta ninguém. */
const debtCents = (s) => s.debts.filter((d) => d.id !== 'capital-inicial').reduce((t, d) => t + d.cents, 0);

function billWorry(s) {
  const today = absoluteDay(s.month, s.day);
  const near = openBills(s).filter((b) => absoluteDay(b.month, b.day) - today <= 2).reduce((t, b) => t + b.cents, 0);
  return near > s.moneyCents || debtCents(s) > s.moneyCents + s.reserveCents ? 1 : 0;
}
/** Compromissos de hoje e amanhã que ainda pedem alguma coisa de você. */
export function commitments(s, data) {
  const list = [s.day, s.day + 1].filter((d) => d <= data.config.days).flatMap((d) => agendaOf(s, data, d).filter((a) => !a.paid && ['trabalho', 'conta', 'prova', 'convite'].includes(a.type) && !(d === s.day && a.type === 'trabalho' && s.limits.day.trabalhar)));
  return list.length;
}
/** Algo sério pesando: nenhum ânimo profissional ou de estudo resiste a isto. */
function strained(s) {
  const a = s.attrs;
  return a.hunger > LIMITS.hungry || a.stress >= 55 || a.health < LIMITS.healthLow || a.happiness <= LIMITS.sad || !!lasting(s, 'coracao_partido');
}
/** Alguém querido que está longe, ou com quem você não fala há três semanas. */
export const missed = (s) => Object.keys(s.npcs).find((id) => id !== 'chefe' && id !== 'theo' && s.npcs[id].lastTalk > 0 && ((s.vida.people[id]?.away && s.npcs[id].affinity >= 50) || (s.npcs[id].affinity >= 65 && absoluteDay(s.month, s.day) - s.npcs[id].lastTalk > 20))) ?? null;
const peak = (v) => 1 + high(v, 88, 96);

const RULES = {
  esgotado: (s) => (s.attrs.energy < LIMITS.energyOut ? 3 : 0),
  sobrecarga: (s, data) => (s.attrs.stress > LIMITS.stressed && s.attrs.energy <= 35 && commitments(s, data) >= 2 ? 3 : 0),
  fome: (s) => high(s.attrs.hunger, 61, LIMITS.hungry + 1, 86),
  estressado: (s) => high(s.attrs.stress, 55, LIMITS.stressed + 1, 86),
  doente: (s) => (s.attrs.health < LIMITS.healthLow ? 2 + low(s.attrs.health, 19) : 0),
  desesperado: (s) => { const n = lateBills(s); return n ? (n >= 3 ? 3 : 2) : 0; },
  na_bad: (s) => low(s.attrs.happiness, LIMITS.sad, LIMITS.verySad - 1, 9),
  coracao_partido: (s) => lasting(s, 'coracao_partido') && 2,
  solitario: (s) => low(s.attrs.social, ALONE - 1, LIMITS.lonely - 1, 9),
  cansado: (s) => (s.attrs.energy >= LIMITS.energyOut ? low(s.attrs.energy, LIMITS.energyLow, 20) : 0),
  preocupado: (s) => (lateBills(s) ? 0 : billWorry(s)),
  ressaca: (s) => lasting(s, 'ressaca'),
  arrependido: (s) => lasting(s, 'arrependido'),
  frustrado: (s) => lasting(s, 'frustrado'),
  bateria_social: (s) => (s.attrs.social >= ALONE ? lasting(s, 'bateria_social') : 0),
  apaixonado: (s) => lasting(s, 'apaixonado') && 2,
  realizado: (s) => lasting(s, 'realizado') && 2,
  empolgado: (s) => (s.attrs.happiness > LIMITS.sad ? lasting(s, 'empolgado') : 0),
  pos_role: (s) => (s.attrs.happiness > LIMITS.sad ? lasting(s, 'pos_role') : 0),
  economizou: (s) => (lateBills(s) ? 0 : lasting(s, 'economizou')),
  descansado: (s) => (s.attrs.energy >= 40 ? lasting(s, 'descansado') : 0),
  motivado: (s) => (s.attrs.happiness >= 75 && s.attrs.energy >= 75 && !strained(s) ? peak(Math.min(s.attrs.happiness, s.attrs.energy)) : 0),
  focado: (s) => (s.attrs.energy > 80 && s.attrs.stress < 25 && !strained(s) && !lasting(s, 'ressaca') ? peak(s.attrs.energy) : 0),
  tranquilo: (s) => (!lateBills(s) && !s.debts.length && s.reserveCents >= 30000 && s.moneyCents + s.reserveCents >= committedThisMonth(s) ? 1 + high(s.reserveCents, 60000, 120000) : 0),
  alto_astral: (s) => (s.attrs.happiness >= 85 && !lasting(s, 'coracao_partido') ? peak(s.attrs.happiness) : 0),
  em_paz: (s) => (s.attrs.stress <= 15 && !lateBills(s) && !billWorry(s) ? 1 + low(s.attrs.stress, 8, 2) : 0),
  // As de baixo são do Modo Vida: no primeiro mês, o relógio e o bolso já dão trabalho suficiente
  irritado: (s) => (s.vida.on && s.attrs.stress >= 60 && (s.attrs.hunger > 55 || s.sleepDebt >= 180) ? 1 + high(s.attrs.stress, 75) : 0),
  ansioso: (s, data) => {
    if (!s.vida.on) return 0;
    const exam = s.study.active && examsOf(s, data).some(([d, e]) => Number(d) >= s.day && Number(d) - s.day <= 1 && s.stats.exams[e.id] === undefined);
    return exam || s.market.applications.some((a) => ['entrevista', 'proposta'].includes(a.status)) ? 1 : 0;
  },
  domingo_noite: (s, data) => (s.vida.on && weekdayOf(s.month, s.day) === 6 && s.minute >= 1080 && s.day < 30 && hasBoss(s) && isWorkday(s, data, s.day + 1) ? 1 : 0),
  sextou: (s, data) => (s.vida.on && weekdayOf(s.month, s.day) === 4 && s.minute >= 1080 && s.minute < DAY_MINUTES + 300 && !s.shift && (s.day === 30 || !isWorkday(s, data, s.day + 1)) && s.attrs.happiness > LIMITS.sad ? 1 : 0),
  fatura_fechada: (s) => (s.vida.on && s.bills.some((b) => b.kind === 'fatura' && !b.paid && !b.late) ? 1 : 0),
  ressaca_moral: (s) => lasting(s, 'ressaca_moral'),
  salario_conta: (s) => lasting(s, 'salario_conta'),
  orgulhoso: (s) => lasting(s, 'orgulhoso') && 2,
  saudade: (s) => (s.vida.on && missed(s) ? 1 : 0),
  confuso: (s, data) => {
    if (!s.study.active) return 0;
    const next = examsOf(s, data).find(([d, e]) => Number(d) >= s.day && Number(d) - s.day <= 3 && s.stats.exams[e.id] === undefined);
    return next && expectedGrade(s, next[1].id) < 6 ? 1 : 0;
  },
};
export const MOOD_IDS = [...Object.keys(RULES), 'de_boa'];
/** Emoções que resumem outras: o ícone maior aparece no lugar dos menores. */
const COVERS = { sobrecarga: ['estressado', 'cansado'], bateria_social: ['pos_role'] };

const TONES = ['', 'amarelo', 'laranja', 'vermelho'];
export const TONE_NAMES = { verde: 'Positivo', azul: 'Neutro', amarelo: 'Atenção', laranja: 'Preocupante', vermelho: 'Crítico', rosa: 'Coração' };
const RANK = { vermelho: 0, laranja: 1, amarelo: 3, verde: 5, azul: 6 };
function rankOf(m) { return m.tone === 'rosa' ? (m.kind === 'debuff' ? 2 : 4) : RANK[m.tone] + (m.tone === 'verde' && DURATION[m.id] ? -0.5 : 0); }

/** Tudo o que o personagem sente agora, do mais urgente ao mais leve. */
export function moodsOf(s, data) {
  const on = new Map();
  for (const [id, rule] of Object.entries(RULES)) { const level = rule(s, data); if (level) on.set(id, level); }
  for (const [id, hidden] of Object.entries(COVERS)) if (on.has(id)) for (const h of hidden) on.delete(h);
  if (!on.size) on.set('de_boa', 1);
  return data.moods.filter((d) => on.has(d.id)).map((d) => {
    const level = on.get(d.id);
    const tone = d.category === 'amor' ? 'rosa' : d.kind === 'buff' ? 'verde' : d.kind === 'neutro' ? 'azul' : TONES[level];
    return { ...d, level, tone, left: DURATION[d.id] ? timeLeft(s, d.id) : null };
  }).sort((a, b) => rankOf(a) - rankOf(b) || b.level - a.level);
}

/** Anota as emoções já vividas, para o álbum. */
export function noteMoods(s, data) { for (const m of moodsOf(s, data)) if (!s.moods.seen.includes(m.id)) s.moods.seen.push(m.id); }

// ---------- O que cada emoção faz
/** De quantos em quantos minutos acordado as penalidades são cobradas. */
export const STRAIN_STEP = 120;
/** A cada duas horas acordado. É o desgaste de sempre do jogo, com nome e ícone, e só mora aqui. */
const STRAIN = [
  { mood: 'fome', when: (a) => a.hunger > LIMITS.hungry, fx: { energy: -2, health: -1, happiness: -1 } },
  { mood: 'estressado', when: (a) => a.stress > LIMITS.stressed, fx: { happiness: -2 } },
  { mood: 'solitario', when: (a) => a.social < LIMITS.lonely, fx: { happiness: -1 } },
  { mood: 'doente', when: (a) => a.health < LIMITS.healthLow, fx: { energy: -2 } },
  { mood: 'na_bad', when: (a) => a.happiness < LIMITS.verySad, fx: { stress: 1 } },
];
/** Ao dormir: quanto a noite deixa de recuperar. */
const SLEEP = [{ mood: 'fome', when: (a) => a.hunger > 75, energy: -10 }, { mood: 'estressado', when: (a) => a.stress > 80, energy: -8 }];
/** Ao virar o dia. Leve de propósito, e com teto na soma. */
const NIGHT = {
  desesperado: (s) => ({ stress: Math.min(9, lateBills(s) * 3) }),
  solitario: (s) => (s.attrs.social >= LIMITS.lonely ? { happiness: -4 } : {}),
  tranquilo: () => ({ stress: -1 }), pos_role: () => ({ stress: -1 }), economizou: () => ({ stress: -1 }),
  apaixonado: () => ({ happiness: 2 }), realizado: () => ({ happiness: 1 }), empolgado: () => ({ happiness: 1 }),
  orgulhoso: () => ({ happiness: 1 }), ansioso: () => ({ stress: 1 }), domingo_noite: () => ({ stress: 1 }), ressaca_moral: () => ({ happiness: -1 }),
  coracao_partido: () => ({ happiness: -2 }), arrependido: () => ({ happiness: -1 }), frustrado: () => ({ happiness: -1 }),
};
const NIGHT_CAP = 2;

const add = (out, fx) => { for (const [k, v] of Object.entries(fx)) out[k] = (out[k] ?? 0) + v; return out; };
/** Desgaste de duas horas acordado, somando tudo o que pesa agora. */
export const strainEffects = (s) => STRAIN.filter((r) => r.when(s.attrs)).reduce((out, r) => add(out, r.fx), {});
export const sleepLoss = (s) => SLEEP.filter((r) => r.when(s.attrs)).reduce((t, r) => t + r.energy, 0);
/** Penas à parte do teto: contas atrasadas e solidão. */
const HEAVY = ['desesperado', 'solitario'];
/** Efeitos da virada do dia. Bônus e tristezas somados nunca passam do teto; contas atrasadas e solidão são à parte. */
export function nightEffects(s, data) {
  const soft = {};
  for (const [id, fx] of Object.entries(NIGHT)) if (!HEAVY.includes(id) && RULES[id](s, data)) add(soft, fx(s));
  for (const k of Object.keys(soft)) soft[k] = Math.min(NIGHT_CAP, Math.max(-NIGHT_CAP, soft[k]));
  for (const id of HEAVY) if (RULES[id](s, data)) add(soft, NIGHT[id](s));
  return soft;
}

const EFFORT = ['trabalho', 'propria', 'extra', 'estudo', 'treino'];
/** Ajustes em atividades. `up` mexe só no que sobe, `down` só no que desce. */
const TUNES = [
  { mood: 'focado', tags: ['estudo'], key: 'knowledge', up: 1.1, text: '+10% de conhecimento ao estudar' },
  { mood: 'ressaca', tags: ['estudo'], key: 'knowledge', up: 0.85, text: '-15% de conhecimento ao estudar' },
  { mood: 'alto_astral', tags: ['social'], key: 'social', up: 1.1, text: '+10% de vida social nos encontros' },
  { mood: 'bateria_social', tags: ['social'], key: 'social', up: 0.8, text: '-20% de vida social nos encontros' },
  { mood: 'irritado', tags: ['social'], key: 'social', up: 0.85, text: '-15% de vida social nos encontros' },
  { mood: 'sextou', tags: ['social'], key: 'social', up: 1.15, text: '+15% de vida social nos encontros' },
  { mood: 'descansado', tags: EFFORT, key: 'energy', down: 0.9, text: '10% menos energia em trabalho, estudo e treino' },
  { mood: 'em_paz', key: 'stress', up: 0.9, text: '10% menos estresse em situações tensas' },
];
/** Aplica as emoções a um efeito. Roda dentro de resolveEffects, então a prévia e o resultado usam a mesma conta. */
export function tuneEffects(s, data, out, tags) {
  for (const t of TUNES) {
    const v = out[t.key];
    const factor = v > 0 ? t.up : v < 0 ? t.down : 0;
    if (factor && (!t.tags || t.tags.some((x) => tags.includes(x))) && RULES[t.mood](s, data)) out[t.key] = Math.round(v * factor);
  }
  if ((tags.includes('trabalho') || tags.includes('propria')) && RULES.motivado(s, data)) {
    if (out.xp > 0) out.xp += 1;
    if (tags.includes('trabalho')) out.job = { ...out.job, prod: (out.job?.prod ?? 0) + 1 };
  }
  return out;
}

/** O que uma emoção está fazendo agora, separado por momento, para a janela de detalhes. */
export function moodEffects(s, data, id) {
  const ids = [id, ...(COVERS[id] ?? [])];
  const sleep = SLEEP.filter((r) => ids.includes(r.mood) && r.when(s.attrs)).reduce((t, r) => t + r.energy, 0);
  return {
    strain: STRAIN.filter((r) => ids.includes(r.mood) && r.when(s.attrs)).reduce((out, r) => add(out, r.fx), {}),
    night: { ...NIGHT[id]?.(s), ...(sleep ? { energy: sleep } : {}) },
    notes: [...TUNES.filter((t) => t.mood === id).map((t) => t.text), ...(id === 'motivado' ? ['+1 de produtividade e +1 de experiência ao trabalhar'] : [])],
  };
}

/** Frase da vez. Muda ao longo do dia e não gasta o sorteio da partida. */
export const phraseOf = (s, mood) => mood.phrases[(absoluteDay(s.month, s.day) * 3 + s.period + mood.id.length) % mood.phrases.length];

// ---------- Acontecimentos que mexem com o coração e com o orgulho
/** Lê um efeito que acabou de ser aplicado e começa as emoções que ele provoca. */
export function feelEffects(s, fx, before) {
  for (const id of [fx.mood ?? []].flat()) startMood(s, id);
  const { love } = s.social;
  const couple = ['namorando', 'casado', 'ficando', 'complicado'].includes(before.love);
  const gain = fx.affinity?.[before.with] ?? 0;
  if (fx.love === 'solteiro' && couple) startMood(s, 'coracao_partido');
  else if (love !== 'sem_interesse' && gain <= -10 && (couple || before.affinity >= 45)) startMood(s, 'coracao_partido');
  else if (love !== 'sem_interesse' && gain >= 7 && (couple || love !== before.love || s.npcs[before.with]?.affinity >= 45)) startMood(s, 'apaixonado');
  if (fx.counters?.roles) startMood(s, lasting(s, 'pos_role') || lasting(s, 'bateria_social') ? 'bateria_social' : 'pos_role');
}
export function feelProud(s, unlocked) { if (unlocked.some((id) => PROUD.has(id))) startMood(s, 'realizado'); }

/** Rosto e sinal do personagem. O corpo manda primeiro; sem nada grave, o coração aparece. */
export function faceOf(s, data, base) {
  if (!['feliz', 'normal'].includes(base)) return base;
  if (lasting(s, 'coracao_partido')) return 'triste';
  if (RULES.confuso(s, data)) return 'confuso';
  if (lasting(s, 'apaixonado')) return 'apaixonado';
  return RULES.motivado(s, data) ? 'motivado' : base;
}
