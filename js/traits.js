/**
 * Personalidade que nasce dos hábitos. Cada traço tem uma pontuação de 0 a 1000 em `state.vida.traits`.
 * O dia soma um pouco, as escolhas somam mais, e o que você para de fazer vai sumindo. Nenhuma decisão sozinha define ninguém.
 */
const MAX = 1000, FADE = 5;
/** A partir de quanto o traço aparece, e quando fica forte e muito forte. */
export const LEVELS = [300, 550, 800];
export const LEVEL_NAMES = ['', 'de leve', 'com frequência', 'é a sua marca'];
export const levelOf = (state, id) => LEVELS.filter((min) => (state.vida.traits[id] ?? 0) >= min).length;
export const has = (state, id, level = 1) => levelOf(state, id) >= level;
export const snapshotTraits = (state) => Object.fromEntries(Object.keys(state.vida.traits).map((id) => [id, levelOf(state, id)]).filter(([, n]) => n));

/** Traço que não existe em `state` nunca entra: o resto do motor só conhece os de RULES. */
export function addTrait(state, data, id, points) {
  const def = data.traits.find((t) => t.id === id);
  if (!def || !points) return;
  const list = state.vida.traits;
  list[id] = Math.min(MAX, Math.max(0, Math.round((list[id] ?? 0) + points)));
  if (def.against && points > 0 && list[def.against]) list[def.against] = Math.max(0, list[def.against] - Math.round(points * 0.6));
}

const did = (s, ...ids) => ids.some((id) => s.limits.day[id]);
const minutes = (s, tag) => s.limits.day[`min_${tag}`] ?? 0;
/** O que o dia de hoje diz sobre você. `day` traz o que não está mais no estado: gasto, hora de dormir e escolhas. */
const HABITS = {
  consumista: (s, d) => (d.loose >= 12000 ? 48 : d.loose >= 6000 ? 24 : 0),
  economico: (s, d) => (d.loose <= 1500 ? 8 : -6) + (d.saved ? 20 : 0),
  fofoqueiro: (s, d) => d.talks * 5 + (d.gossip ? 25 : 0),
  reservado: (s, d) => (d.talks === 0 && d.out ? 8 : 0),
  extrovertido: (s, d) => d.talks * 6 + (d.met ? 20 : 0) + (d.roles ? 12 : 0),
  workaholic: (s) => (s.limits.day.extra ? 26 : 0) + (did(s, 'trabalhar') && did(s, 'freelance', 'hora_extra') ? 14 : 0),
  preguicoso: (s, d) => (minutes(s, 'descanso') >= 120 ? 14 : 0) + (d.absent ? 35 : 0),
  ambicioso: (s) => (minutes(s, 'estudo') >= 60 && did(s, 'trabalhar') ? 12 : 0) + (did(s, 'curso') ? 10 : 0),
  emocionado: () => 0,
  romantico: (s, d) => (d.romance ? 26 : 0),
  ciumento: () => 0,
  responsavel: (s, d) => (d.paid ? 16 : 0) + (d.late ? -40 : 3),
  impulsivo: (s, d) => (d.impulse ? 40 : 0) + (d.risk ? 12 : 0),
  inimigo_do_fim: (s, d) => (d.bed >= 1500 && d.roles ? 45 : 0),
  cafeina: (s) => (did(s, 'cafe') ? 18 : 0),
  revoltado: (s, d) => (d.absent ? 14 : 0),
  caseiro: (s, d) => (!d.out ? 18 : 0) + (did(s, 'serie', 'filme', 'videogame', 'ler') ? 7 : 0),
  festeiro: (s, d) => (d.roles ? 30 : 0) + (did(s, 'balada', 'karaoke') ? 16 : 0),
  otimista: (s) => (s.attrs.happiness >= 70 && s.attrs.stress <= 40 ? 9 : 0),
  pessimista: (s) => (s.attrs.happiness <= 35 ? 12 : 0) + (s.attrs.stress >= 70 ? 6 : 0),
  procrastinador: (s, d) => (d.missed ? 14 : 0) + (did(s, 'rolar') ? 9 : 0),
};
/** Fim do dia: soma os hábitos e desgasta o resto. Devolve os traços que mudaram de nível, para a tela contar. */
export function habitsOfDay(state, data, day) {
  const before = snapshotTraits(state), out = [];
  for (const { id } of data.traits) {
    // Quanto mais forte o traço, menos um dia comum acrescenta: só vira marca registrada o que você repete muito
    const gain = HABITS[id](state, day), now = state.vida.traits[id] ?? 0;
    addTrait(state, data, id, (gain > 0 ? gain * (1 - now / 1250) : gain) - FADE);
  }
  const after = snapshotTraits(state);
  for (const { id } of data.traits) { const a = before[id] ?? 0, b = after[id] ?? 0; if (a !== b) out.push({ id, from: a, to: b }); }
  return out;
}

const near = (n, f) => Math.round(n * f);
/**
 * Como a personalidade muda um efeito. É pequeno de propósito: ela dá sabor, não vitória. Prévia e resultado passam por aqui.
 * Nada disso vale para um traço que ainda está "de leve".
 */
export function tuneTraits(state, fx, tags) {
  const { traits } = state.vida;
  if (!Object.keys(traits).length) return fx;
  const is = (id) => (traits[id] ?? 0) >= LEVELS[1], tag = (t) => tags.includes(t);
  const mul = (key, f, up) => { if (fx[key] && (up === undefined || (fx[key] > 0) === up)) fx[key] = near(fx[key], f); };
  if (is('consumista') && tag('compra')) mul('happiness', 1.2, true);
  if (is('extrovertido') && tag('social')) mul('social', 1.12, true);
  if (is('festeiro') && tag('social')) mul('social', 1.1, true);
  if (is('inimigo_do_fim') && tag('social')) { mul('happiness', 1.15, true); mul('energy', 1.15, false); }
  if (is('caseiro') && tag('casa')) mul('happiness', 1.15, true);
  if (is('workaholic') && (tag('trabalho') || tag('extra'))) { mul('xp', 1.15, true); mul('stress', 1.12, true); }
  if (is('preguicoso')) { if (tag('descanso')) mul('energy', 1.15, true); if (tag('trabalho')) mul('xp', 0.9, true); }
  if (is('ambicioso')) mul('xp', 1.08, true);
  if (is('otimista')) mul('happiness', 0.88, false);
  if (is('pessimista')) { mul('stress', 0.9, true); mul('happiness', 0.92, true); }
  if (is('cafeina') && tag('cafe')) mul('energy', 1.3, true);
  if (is('emocionado') && fx.affinity) fx.affinity = Object.fromEntries(Object.entries(fx.affinity).map(([k, v]) => [k, near(v, 1.2)]));
  return fx;
}
/** Diferença na chance de paquera e de boato, usada por quem calcula cada uma. */
export const loveBonus = (state) => (has(state, 'romantico', 2) ? 0.06 : 0);
/** Traços à mostra, do mais forte ao mais leve. */
export const shownTraits = (state, data) => data.traits.map((t) => ({ ...t, level: levelOf(state, t.id), score: state.vida.traits[t.id] ?? 0 })).filter((t) => t.level).sort((a, b) => b.score - a.score);
