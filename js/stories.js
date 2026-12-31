/**
 * Histórias do mês: começo, meio e fim espalhados pelos dias, com escolhas que decidem o que vem depois.
 * O texto e as regras ficam em data/stories.json. Aqui se decide quais entram na partida, quando cada capítulo aparece
 * e qual caminho ele toma. A situação atual vive em `state.stories`, e nada disso mexe no sorteio principal.
 */
import { absoluteDay, isWorkday } from './calendar.js';
import { EVENING, NOON } from './time.js';
import { hashSeed, random } from './rng.js';
import { meetsConditions, missesSomeone } from './events.js';
import { isKnown } from './people.js';

export const startStories = () => ({ plan: [], active: [], done: [], last: 0 });
export const storyOf = (data, id) => data.stories.find((x) => x.id === id);

/** O que precisa continuar verdade durante a história inteira. O resto só vale para começar. */
const LASTING = ['hasBoss', 'self', 'student', 'unemployed', 'par', 'remote'];
const only = (c, keep) => Object.fromEntries(Object.entries(c).filter(([k]) => keep.includes(k)));
const START_ONLY = ['minDay', 'npc', 'noItem'];
const without = (c, drop) => Object.fromEntries(Object.entries(c).filter(([k]) => !drop.includes(k)));

const MAX_PLAN = 5, MIN_PLAN = 4, SAME_KIND = 2, MAX_OPEN = 3, LIFE_PLAN = 3;

/** Capítulos que ainda faltam, no caminho mais longo. Serve para a história caber no mês. */
export function chaptersLeft(story, stageId) {
  const stage = story.stages[stageId];
  const next = [...stage.choices.filter((c) => c.go).map((c) => c.go), ...(stage.route ?? []).map((r) => r.to)];
  return (stage.route ? 0 : 1) + (next.length ? Math.max(...next.map((id) => chaptersLeft(story, id))) : 0);
}

/** Sorteia de quatro a cinco histórias que combinam com quem começa a partida, sem encher o mês de um assunto só. */
export function planStories(state, data) {
  const life = state.vida.on;
  const dice = { rng: hashSeed(`${state.seed}:historias${life ? `:${state.month}` : ''}`) };
  const now = absoluteDay(state.month, state.day);
  const last = state.month * data.config.days;
  const picked = [];
  const kinds = {};
  // No Modo Vida, uma história já vivida só volta depois de um ano, com outras pessoas ou em outra fase
  const fresh = (x) => !life || (!state.stories.active.some((a) => a.id === x.id) && !state.stories.done.some((d) => d.id === x.id && state.month - (d.month ?? 1) < 14));
  const pool = data.stories.filter((x) => fresh(x) && meetsConditions(state, data, without(x.conditions, START_ONLY)));
  const total = life ? LIFE_PLAN - (state.stories.active.length > 1 ? 1 : 0) : MIN_PLAN + (random(dice) < 0.5 ? MAX_PLAN - MIN_PLAN : 0);
  while (picked.length < total && pool.length) {
    const sum = pool.reduce((t, x) => t + x.weight, 0);
    let roll = random(dice) * sum;
    const at = Math.max(0, pool.findIndex((x) => (roll -= x.weight) < 0));
    const [story] = pool.splice(at, 1);
    if ((kinds[story.category] ?? 0) >= SAME_KIND) continue;
    const [from, to] = story.window;
    const on = Math.max(now + (now > 1 ? 1 : 0), (state.month - 1) * data.config.days + from + Math.floor(random(dice) * (to - from + 1)));
    if (!life && on + chaptersLeft(story, 'inicio') > last) continue;
    kinds[story.category] = (kinds[story.category] ?? 0) + 1;
    picked.push({ id: story.id, on });
  }
  return { ...startStories(), plan: picked.sort((a, b) => a.on - b.on) };
}

/** Uma pessoa que você ainda não conhece, de preferência do lugar da história. */
function someoneNew(state, data, story) {
  const busy = state.stories.active.map((x) => x.who);
  const list = data.npcs.filter((n) => n.meet && !isKnown(state, n.id) && !busy.includes(n.id));
  const near = list.filter((n) => n.meet.place === story.novo);
  const from = near.length ? near : list;
  return from.length ? from[hashSeed(`${state.seed}:${story.id}${state.month > 1 ? `:${state.month}` : ''}`) % from.length].id : null;
}

/** Começo do dia: abre as histórias marcadas e encerra as que a vida interrompeu. Devolve o que foi interrompido. */
export function openStories(state, data) {
  const now = absoluteDay(state.month, state.day);
  const { stories } = state;
  const cut = [];
  stories.active = stories.active.filter((item) => {
    const story = storyOf(data, item.id);
    const love = story.conditions.love && story.conditions.par ? {} : only(story.conditions, ['love']);
    if (meetsConditions(state, data, { ...only(story.conditions, LASTING.filter((k) => k !== 'remote')), ...love })) return true;
    stories.done.push({ id: item.id, outcome: 'interrompida', day: state.day, month: state.month, who: item.who });
    cut.push(story.id);
    state.pending = state.pending.filter((p) => p.story !== story.id);
    return false;
  });
  for (const plan of [...stories.plan].filter((p) => p.on <= now)) {
    const story = storyOf(data, plan.id);
    const late = state.vida.on ? plan.on >= state.month * data.config.days : plan.on + chaptersLeft(story, 'inicio') + 1 >= state.month * data.config.days;
    const who = story.novo ? someoneNew(state, data, story) : null;
    const ready = stories.active.length < MAX_OPEN && !missesSomeone(state, data, story) && meetsConditions(state, data, story.conditions) && (!story.novo || who);
    if (!ready && !late) { plan.on += 2; continue; }
    stories.plan = stories.plan.filter((p) => p !== plan);
    if (ready) stories.active.push({ id: story.id, stage: 'inicio', on: now, points: 0, who });
  }
  return cut;
}

const AT = { manha: 0, tarde: NOON, noite: EVENING };
/** O capítulo que chegou a hora de contar, ou null. Um por vez, e nunca dois da mesma história no dia. */
export function dueStory(state, data) {
  if (state.finished || state.stories.last === absoluteDay(state.month, state.day) * 10 + 2) return null;
  const now = absoluteDay(state.month, state.day);
  return state.stories.active.find((item) => {
    if (item.on > now) return false;
    const { at } = storyOf(data, item.id).stages[item.stage];
    if (at !== 'trabalho') return state.minute >= AT[at];
    // Capítulo de trabalho espera um dia de expediente, mas não para sempre
    return state.shift || state.limits.day.trabalhar ? state.minute < 1440 : !isWorkday(state, data) && now - item.on >= 3 && state.minute >= NOON;
  }) ?? null;
}
export function noteShown(state) {
  const base = absoluteDay(state.month, state.day) * 10;
  state.stories.last = state.stories.last > base ? base + 2 : base + 1;
}

/** Troca {novo} por quem entrou nesta história. */
const cast = (who, value) => {
  if (!who) return value;
  if (typeof value === 'string') return value.replace(/\{novo(?=[:}])/g, `{${who}`);
  if (Array.isArray(value)) return value.map((v) => cast(who, v));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k === 'novo' ? who : k, v === 'novo' ? who : cast(who, v)]));
  return value;
};
export const castOf = cast;

/** O capítulo de agora na forma de um evento. As escolhas de antes decidem por qual porta ele entra. */
export function storyEvent(state, data, head) {
  const item = state.stories.active.find((x) => x.id === head.story);
  const story = storyOf(data, item.id);
  const intro = story.stages[item.stage];
  const stageId = intro.route ? intro.route.find((r) => r.min === undefined || item.points >= r.min).to : item.stage;
  const stage = story.stages[stageId];
  const choices = stage.choices.map((c) => ({ ...c, blocked: c.if && item.points < c.if.points ? c.ifText : '' }));
  return cast(item.who, {
    id: `historia_${story.id}`, story: story.id, chapter: story.title, category: story.category, tone: 'neutral', title: stage.title,
    description: intro === stage ? stage.description : `${intro.description} ${stage.description}`, why: stage.why ?? intro.why, choices,
  });
}

/** Guarda a escolha: marca o próximo capítulo ou encerra a história. Devolve o final, quando houver. */
export function settleStory(state, data, storyId, choice) {
  const { stories } = state;
  const item = stories.active.find((x) => x.id === storyId);
  const story = storyOf(data, storyId);
  item.points += choice.points ?? 0;
  if (choice.end) {
    stories.active = stories.active.filter((x) => x !== item);
    stories.done.push({ id: storyId, outcome: choice.end, day: state.day, month: state.month, who: item.who });
    return cast(item.who, story.endings[choice.end]);
  }
  const now = absoluteDay(state.month, state.day), last = state.month * data.config.days;
  const [min, max] = choice.after;
  const dice = { rng: hashSeed(`${state.seed}:${storyId}:${choice.go}`) };
  const room = state.vida.on ? Infinity : last - (chaptersLeft(story, choice.go) - 1);
  item.stage = choice.go;
  item.on = Math.max(now + 1, Math.min(now + min + Math.floor(random(dice) * (max - min + 1)), room));
  return null;
}

/** Vida nova: o que ficou no meio do caminho termina do jeito que estava indo. */
export function closeStories(state, data) {
  for (const item of state.stories.active) state.stories.done.push({ id: item.id, outcome: storyOf(data, item.id).fade, day: state.day, who: item.who });
  state.stories.active = [];
  state.stories.plan = [];
}

const CUT = { title: 'Interrompida', text: 'A vida mudou de rumo antes do final.', good: null };
/** Histórias da partida prontas para a tela: as abertas e as que já terminaram, com o final. */
export function storyLog(state, data) {
  const view = (x, more) => { const story = storyOf(data, x.id); return cast(x.who, { id: x.id, title: story.title, hook: story.hook, category: story.category, ...more(story) }); };
  return {
    open: state.stories.active.map((x) => view(x, () => ({ open: true }))),
    done: state.stories.done.map((x) => view(x, (story) => ({ day: x.day, month: x.month ?? 1, ending: x.outcome === 'interrompida' ? CUT : story.endings[x.outcome] }))),
  };
}
