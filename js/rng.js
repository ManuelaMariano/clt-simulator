/** Gerador pseudoaleatório (mulberry32). O estado fica no save: mesma seed + mesmas decisões = mesma partida. */
export function hashSeed(text) {
  let h = 2166136261;
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

/** Sorteia um número entre 0 e 1 e avança o estado guardado em `holder.rng`. */
export function random(holder) {
  holder.rng = (holder.rng + 0x6d2b79f5) >>> 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const randomInt = (holder, min, max) => min + Math.floor(random(holder) * (max - min + 1));

/** Escolhe um item de acordo com o peso de cada um. */
export function weightedPick(holder, items, weightOf = (i) => i.weight) {
  const total = items.reduce((sum, i) => sum + weightOf(i), 0);
  if (total <= 0) return null;
  let roll = random(holder) * total;
  for (const item of items) {
    roll -= weightOf(item);
    if (roll < 0) return item;
  }
  return items.at(-1);
}
