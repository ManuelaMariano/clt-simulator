/** Comparação entre meses e o balanço de um ano. Tudo sai de `state.months`, que guarda só o que aconteceu. */
import { MONTHS, monthOfYear, yearOf } from './calendar.js';
import { LEVEL_NAMES } from './traits.js';

export const monthName = (month) => `${MONTHS[monthOfYear(month) - 1]}${month > 12 ? `, ano ${yearOf(month)}` : ''}`;
const sum = (list, k) => list.reduce((t, m) => t + (m[k] ?? 0), 0);

/** O último mês fechado contra o anterior. `null` enquanto não houver dois. */
export function compareMonths(state) {
  const [before, now] = state.months.slice(-2);
  if (!now) return null;
  const row = (id, name, unit, up = true) => ({ id, name, unit, up, from: before[id] ?? 0, to: now[id] ?? 0, diff: (now[id] ?? 0) - (before[id] ?? 0) });
  return { from: before.month, to: now.month, rows: [row('patrimony', 'Patrimônio', 'cents'), row('incomeCents', 'Recebido', 'cents'), row('spentCents', 'Gasto', 'cents', false), row('score', 'Pontos', 'n'), row('delivery', 'Pedidos de delivery', 'n', false), row('roles', 'Rolês', 'n'), row('crises', 'Crises', 'n', false)] };
}
/** Traços que apareceram, cresceram ou sumiram entre dois retratos. */
export function traitChanges(data, before = {}, after = {}) {
  return data.traits.map((t) => ({ id: t.id, name: t.name, from: before[t.id] ?? 0, to: after[t.id] ?? 0 })).filter((t) => t.from !== t.to)
    .map((t) => ({ ...t, text: t.to > t.from ? `${t.name}: ${LEVEL_NAMES[t.to]}` : t.to ? `${t.name}: diminuiu` : `${t.name}: ficou para trás` }));
}

/** Todo décimo segundo mês fecha um ano. Devolve o balanço dele, ou null. */
export function yearBook(state, year = yearOf(state.month)) {
  const list = state.months.filter((m) => yearOf(m.month) === year);
  if (!list.length) return null;
  const by = {}, tops = {};
  for (const m of list) { for (const [k, v] of Object.entries(m.byCategory ?? {})) by[k] = (by[k] ?? 0) + v; if (m.top) tops[m.top] = (tops[m.top] ?? 0) + 1; }
  const best = [...list].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0], worst = [...list].sort((a, b) => (a.score ?? 0) - (b.score ?? 0))[0];
  const start = (year - 1) * 360, moments = state.vida.chronicle.filter((c) => c.big && c.on > start && c.on <= start + 360);
  const step = Math.max(1, moments.length / 8);
  return {
    year, months: list.length, whole: list.length === 12, incomeCents: sum(list, 'incomeCents'), spentCents: sum(list, 'spentCents'), patrimonyFrom: list[0].patrimony ?? list[0].netCents, patrimonyTo: list.at(-1).patrimony ?? list.at(-1).netCents,
    workedDays: sum(list, 'workedDays'), roles: sum(list, 'roles'), delivery: sum(list, 'delivery'), met: sum(list, 'met'), crises: sum(list, 'crises'), lateBills: sum(list, 'lateBills'), salaryFrom: list[0].salaryCents, salaryTo: list.at(-1).salaryCents,
    best, worst, top: Object.entries(tops).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null, categories: Object.entries(by).sort((a, b) => b[1] - a[1]), series: list.map((m) => ({ month: m.month, cents: m.patrimony ?? m.netCents })),
    moments: Array.from({ length: Math.min(8, moments.length) }, (_, i) => moments[Math.floor(i * step)]), dreams: state.vida.doneDreams.filter((d) => d.on > start && d.on <= start + 360).map((d) => d.id), traitsFrom: list[0].traits ?? {}, traitsTo: list.at(-1).traits ?? {},
  };
}
