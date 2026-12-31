/**
 * Gavetas de ação: o que dá para fazer com um objeto, um lugar, uma pessoa ou no expediente.
 * No celular sobem de baixo; no computador, abrem no meio. Nenhuma delas gasta nada antes do botão de confirmar.
 */
import { avatar, el, button, effectChips } from './dom.js';
import { icon } from './art.js';
import { PLACES, objectName, placeName } from './scenes.js';
import { BAD_WHEN_HIGH } from './gameState.js';
import { openAt } from './routine.js';
import { presentAt } from './presence.js';
import { lockedBy } from './progress.js';
import { formatMoney } from './economy.js';
import { durationText, hhmm } from './time.js';
import { bondOf, mood } from './relationships.js';
import { isKnown, namesOf } from './people.js';
import { lookSheet, bagSheet } from './panels.js';
import { thoughtOf } from './context.js';

/** Cabeçalho comum: ícone, título, uma linha de apoio e o X. */
export const head = (title, ico, close, sub = null) => el('header', { class: 'sheet-head' }, ico ? (typeof ico === 'string' ? icon(ico, 34) : ico) : null, el('div', { class: 'grow' }, el('h2', {}, title), sub ? el('small', {}, sub) : null), el('button', { type: 'button', class: 'square close', 'aria-label': 'Fechar', onClick: () => close() }, '×'));
const cost = (fx) => (fx.moneyCents < 0 ? formatMoney(-fx.moneyCents) : fx.va || fx.vr ? 'no vale' : fx.moneyCents > 0 || fx.range ? 'rende dinheiro' : 'grátis');

/** Uma linha de atividade: nome, tempo, preço e, se não der, o motivo. Tocar abre os detalhes. */
export function activityRow(ui, row, onPick) {
  const { act } = row;
  return el('button', { type: 'button', class: `line ${row.ok ? '' : 'off'}`, data: { key: `act-${act.id}`, act: act.id }, onClick: () => onPick(row) },
    el('span', { class: 'grow' }, el('strong', {}, ui.game.say(act.name)), el('small', {}, row.ok ? `${durationText(row.minutes + row.travel)} · ${cost(row.effects)}` : row.reason)), icon(row.ok ? 'play' : 'lock', 18));
}

const EXTRA = {
  mapa: (ui) => mapSheet(ui), despensa: (ui) => bagSheet(ui), visual: (ui) => lookSheet(ui),
  pausa: (ui) => (ui.game.state.shift ? shiftSheet(ui) : ui.toast('A máquina de café só solta café para quem está no expediente.')),
};

/** Menu de um objeto do cenário. */
export async function objectSheet(ui, o) {
  const { game } = ui;
  const rows = game.activities(game.state.place).filter((r) => o.acts.includes(r.act.id)).sort((a, b) => b.ok - a.ok);
  const more = o.more.filter((m) => !m.person || presentAt(game.state, ui.data, game.state.place).includes(m.person));
  if (!rows.length && more.length === 1 && more[0].special) { await EXTRA[more[0].special](ui); return; }
  const thought = thoughtOf(game.state, ui.data, o.name);
  if (rows.length === 1 && !more.length && !thought?.go) { await activitySheet(ui, rows[0].act.id, o.name); return; }
  const pick = await ui.sheet((close) => [head(objectName(game.state, ui.data, o), null, close, `${game.say(placeName(game.state, game.state.place))} · ${hhmm(game.state.minute)}`),
    thought ? el('p', { class: 'thought' }, game.say(thought.text)) : null,
    el('div', { class: 'lines' }, thought?.go ? el('button', { type: 'button', class: 'line extra now', data: { more: 'agora' }, onClick: () => close({ go: thought.go }) }, el('span', { class: 'grow' }, el('strong', {}, thought.go.label)), icon(thought.go.ico, 20)) : null,
      rows.map((r) => activityRow(ui, r, () => close({ act: r.act.id }))), more.map((m) => el('button', { type: 'button', class: 'line extra', data: { more: m.special ?? m.app ?? m.person }, onClick: () => close(m) }, el('span', { class: 'grow' }, el('strong', {}, game.say(m.label))), icon(m.ico, 20))),
      !rows.length && !more.length ? el('p', { class: 'muted' }, 'Nada para fazer aqui agora.') : null)]);
  if (!pick) return;
  if (pick.go) ui.goHelp({ app: pick.go.app, view: pick.go.view ?? null });
  else if (pick.act) await activitySheet(ui, pick.act, o.name);
  else if (pick.special) await EXTRA[pick.special](ui);
  else if (pick.app) ui.goHelp({ app: pick.app });
  else if (pick.person) await personSheet(ui, pick.person);
}

/** Tudo o que dá para fazer no lugar, em lista. É o caminho de quem prefere não usar o cenário. */
export async function placeSheet(ui) {
  const { game } = ui, s = game.state;
  const rows = game.activities(s.place).sort((a, b) => b.ok - a.ok);
  const pick = await ui.sheet((close) => [head(placeName(s, s.place), PLACES[s.place].icon, close, 'Tudo o que dá para fazer aqui'),
    game.present().length ? el('div', { class: 'people-row' }, game.present().map(({ person, known }) => el('button', { type: 'button', class: 'person-chip', data: { person: person.id }, onClick: () => close({ person: person.id }) }, avatar(person.look, 40), el('span', {}, known ? person.name : 'Alguém novo')))) : null,
    el('div', { class: 'lines' }, rows.length ? rows.map((r) => activityRow(ui, r, () => close({ act: r.act.id }))) : el('p', { class: 'muted' }, 'Nada para fazer aqui agora.')),
    button('Sair daqui', () => close({ map: true }), { cls: 'wide', ico: 'map' })]);
  if (pick?.act) await activitySheet(ui, pick.act);
  else if (pick?.person) await personSheet(ui, pick.person);
  else if (pick?.map) await mapSheet(ui);
}

/** Separa o que ajuda do que pesa, para a pessoa comparar antes de confirmar. */
export function prosAndCons(fx, names) {
  const good = {}, bad = {};
  const side = (k, v) => ((BAD_WHEN_HIGH.has(k) ? v < 0 : v > 0) ? good : bad);
  for (const [k, v] of Object.entries(fx ?? {})) {
    if (k === 'range') good.range = v;
    else if (k === 'job' || k === 'affinity') for (const [id, n] of Object.entries(v)) { const to = (id === 'burnout' ? n < 0 : n > 0) ? good : bad; (to[k] ??= {})[id] = n; }
    else if (k === 'counters') { if (v.portions) good.counters = { portions: v.portions }; }
    else if (typeof v === 'number' && v) side(k, v)[k] = v;
    else if (v) good[k] = v;
  }
  const block = (title, part, cls) => (Object.keys(part).length ? el('div', { class: `side-${cls}` }, el('small', {}, title), effectChips(part, names)) : null);
  return el('div', { class: 'sides' }, block('Ajuda', good, 'good'), block('Pesa', bad, 'bad'));
}

/** Faixa de horário: de quando até quando, com o caminho separado. */
const span = (now, row) => el('div', { class: 'span' }, el('div', {}, el('small', {}, 'Agora'), el('b', {}, hhmm(now))), el('div', { class: 'span-mid' }, el('small', {}, durationText(row.end - now)), el('i', {}), row.travel ? el('small', {}, `${durationText(row.travel)} de caminho`) : null), el('div', {}, el('small', {}, 'Termina'), el('b', {}, hhmm(row.end))));

/** Detalhes de uma atividade: duração à escolha, horário de término, custo, efeitos e o que ela atropela. */
export async function activitySheet(ui, id, object) {
  const { game, data } = ui;
  const act = data.activities.find((a) => a.id === id);
  if (act.job) { await workSheet(ui); return; }
  let minutes = act.minutes;
  const names = namesOf(game.state, data);
  const go = await ui.sheet((close, box) => {
    const body = el('div', { class: 'act-body' });
    const draw = () => {
      const row = game.describe(id, minutes);
      const hard = row.conflicts.filter((c) => !c.light);
      body.replaceChildren(...[
        act.options ? el('div', { class: 'durations', role: 'group', 'aria-label': 'Duração' }, act.options.map((m) => el('button', { type: 'button', class: `dur ${m === minutes ? 'on' : ''}`, 'aria-pressed': String(m === minutes), data: { minutes: m }, onClick: () => { minutes = m; draw(); body.querySelector(`[data-minutes="${m}"]`)?.focus(); } }, durationText(m)))) : null,
        span(game.state.minute, row), prosAndCons(row.effects, names),
        act.minutes === 'sleep' ? el('p', { class: 'muted' }, `O despertador toca às ${hhmm(row.wake)}. ${row.minutes < 360 ? 'É pouco sono: amanhã vai pesar.' : row.minutes < 440 ? 'Dá para o gasto.' : 'Uma noite inteira de sono.'}`) : null,
        ...row.conflicts.map((c) => el('p', { class: `warn ${c.light ? 'light' : ''}` }, icon('clock', 18), `${c.light ? 'Passa da hora de' : 'Bate com'} ${game.say(c.title)}, às ${hhmm(c.from)}.${c.light ? '' : c.type === 'trabalho' ? ' Você chega atrasado(a) ou falta.' : ' Você pode perder.'}`)),
        row.ok ? null : el('p', { class: 'warn' }, icon('lock', 18), row.reason),
        button(hard.length ? 'Fazer mesmo assim' : act.minutes === 'sleep' ? 'Dormir' : 'Fazer isso', () => close(true), { cls: 'primary wide', disabled: !row.ok, data: { confirm: id } }),
      ].filter(Boolean));
    };
    draw();
    queueMicrotask(() => box.querySelector('[data-confirm]:not(:disabled)')?.focus());
    return [head(game.say(act.name), null, close, game.say(act.desc)), body];
  });
  if (go) await ui.doActivity(act, { minutes, object });
}

/** Rotina rápida: a prévia roda a sequência de verdade em uma cópia. */
export async function routineSheet(ui, r) {
  const { game } = ui, s = game.state;
  const plan = game.routinePreview(r.id);
  if (!plan.ok) { ui.toast(plan.reason, 'bad'); return; }
  const steps = [...new Set(plan.log)].map((t) => game.say(t));
  const go = await ui.sheet((close) => [head(r.name, r.ico, close, r.text), span(s.minute, { end: plan.end, travel: 0 }), r.shift ? null : el('ol', { class: 'steps' }, steps.map((t) => el('li', {}, t))), prosAndCons(plan.effects, {}),
    r.shift ? el('p', { class: 'muted' }, `Ritmo: ${ui.data.jobs.behaviors.find((b) => b.id === s.routine.work)?.name.toLowerCase() ?? 'normal'}. Fazendo por partes, você escolhe as pausas e o almoço.`) : null,
    button('Fazer a rotina', () => close(true), { cls: 'primary wide', autofocus: true, data: { confirm: r.id } })]);
  if (go) await ui.run(() => game.runRoutine(r.id), { done: r.name });
}

// ---------- Lugares
/** Mapa com distância, horário e quem costuma estar em cada lugar. */
export async function mapSheet(ui) {
  const { game, data } = ui, s = game.state;
  const groups = [['Em casa', (p) => p.home], ['Na cidade', (p) => !p.home]];
  const place = await ui.sheet((close) => [head('Aonde ir?', 'map', close, `${hhmm(s.minute)} · você está em: ${placeName(s, s.place)}`),
    groups.map(([title, test]) => [el('h3', {}, title), el('div', { class: 'map' }, Object.entries(PLACES).filter(([, p]) => test(p)).map(([id, p]) => {
      const way = game.travelTo(id), at = s.minute + way;
      const open = openAt(data, id, at), hours = data.config.hours[id];
      const who = open ? presentAt(s, data, id, at).filter((n) => isKnown(s, n)).map((n) => game.person(n)) : [];
      const news = data.activities.filter((a) => a.unlock && [a.place].flat().includes(id) && !lockedBy(s, a.unlock)).length;
      return el('button', { type: 'button', class: `place ${s.place === id ? 'on' : ''} ${open ? '' : 'shut'}`, data: { key: `place-${id}`, place: id }, 'aria-current': s.place === id ? 'true' : undefined, onClick: () => close(id) }, icon(p.icon, 28),
        el('span', { class: 'grow' }, el('strong', {}, placeName(s, id)), el('small', {}, s.place === id ? 'Você está aqui' : !open ? `Fechado. Abre às ${hhmm(hours[0])}` : way ? `${durationText(way)}${hours ? ` · até ${hhmm(hours[1])}` : ''}` : 'Na hora')),
        who.length ? el('span', { class: 'who', title: who.map((w) => w.name).join(', ') }, who.slice(0, 2).map((w) => avatar(w.look, 28))) : news && !p.home ? icon('star', 16) : null);
    }))])], { cls: 'wide' });
  if (place) await ui.travel(place, { asked: true });
}

// ---------- Pessoas
/** Menu de alguém que está no mesmo lugar: conversa, ajuda, elogio, paquera e o que a amizade já liberou. */
export async function personSheet(ui, id) {
  const { game } = ui;
  await ui.meetUp(id);
  if (!game.present().some((p) => p.person.id === id)) { ui.toast('Essa pessoa já foi embora.'); ui.cast.release(); return; }
  let next = null;
  await ui.sheet((close, box) => {
    let said = null, effects = null;
    const draw = () => {
      const s = game.state, person = game.person(id), known = isKnown(s, id), rel = s.npcs[id];
      const list = game.faceActions(id);
      const pick = async (a) => {
        if (['conhecer', 'novidade'].includes(a.id)) { next = () => ui.run(() => game.approach(id, a.id), { quiet: true }); close(); return; }
        if (a.via && a.id === 'invite') { next = () => ui.goHelp({ app: 'zap', view: { npc: id } }); close(); return; }
        if (a.id === 'amizade' && !(await ui.confirm(`Terminar com ${person.name} e ficar só na amizade?`))) return;
        const res = game.approach(id, a.id);
        if (!res.ok) { ui.toast(res.reason, 'bad'); return; }
        ui.sound.play('phone'); ui.after(res);
        said = res.text; effects = res.effects;
        ui.render();
        if (game.state.pending.length || game.state.summary) { close(); return; }
        draw();
      };
      box.querySelector('.person-body').replaceChildren(...[
        el('div', { class: 'contact' }, avatar(person.look, 76, said && effects && Object.values(effects.affinity ?? {}).some((v) => v < 0) ? 'triste' : 'feliz'), el('div', { class: 'grow' }, el('h2', {}, known ? person.name : 'Alguém novo'), el('small', {}, known ? game.say(person.desc) : person.meet?.scene ?? ''),
          known ? [el('div', { class: 'meter heart' }, el('i', { style: `width:${rel.affinity}%` })), el('small', {}, [bondOf(s, id), mood(rel.affinity), `afinidade ${rel.affinity}`].filter(Boolean).join(' · '))] : null), el('button', { type: 'button', class: 'square close', 'aria-label': 'Fechar', onClick: () => close() }, '×')),
        said ? el('div', { class: 'speech', role: 'status' }, el('p', {}, said), effects && Object.keys(effects).length ? effectChips(effects, namesOf(s, ui.data)) : null) : null,
        el('div', { class: 'talks' }, list.map((a) => el('button', { type: 'button', class: `talk ${a.ok ? '' : 'off'}`, disabled: !a.ok, data: { talk: a.id }, onClick: () => pick(a) }, el('strong', {}, a.label), el('small', {}, a.ok ? [a.minutes ? durationText(a.minutes) : 'na hora', a.via && a.id === 'invite' ? 'abre o ZapZap' : null].filter(Boolean).join(' · ') : a.reason), a.ok && a.hint ? el('small', { class: 'hint' }, a.hint) : null))),
      ].filter(Boolean));
    };
    queueMicrotask(() => { draw(); box.querySelector('.talk:not(:disabled)')?.focus(); });
    return [el('div', { class: 'person-body' })];
  }, { cls: 'person-sheet' });
  ui.cast.release();
  if (next) await next(); else ui.flow();
}

// ---------- Trabalho
/** Antes de bater o ponto: por partes, decidindo no caminho, ou o dia todo em um ritmo só. */
export async function workSheet(ui) {
  const { game, data } = ui;
  if (game.state.shift) { await shiftSheet(ui); return; }
  const row = game.describe('trabalhar');
  const names = namesOf(game.state, data);
  const options = game.behaviors();
  const s = game.state;
  const pick = await ui.sheet((close) => [head('Trabalhar', 'work', close, row.ok ? `${durationText(row.minutes)} de expediente${row.late > 10 ? `. Você chega ${row.late} minutos atrasado(a)` : ''}` : row.reason), span(s.minute, row),
    row.ok ? null : el('p', { class: 'warn' }, icon('lock', 18), row.reason), s.attrs.energy < 25 ? el('p', { class: 'warn' }, icon('energy', 18), 'Você está exausto(a). Trabalhar assim custa saúde.') : null,
    button('Bater o ponto e decidir no caminho', () => close({ parts: true }), { cls: 'primary wide', ico: 'clock', disabled: !row.ok, autofocus: true, data: { confirm: 'ponto' } }),
    el('h3', {}, 'Ou o dia todo em um ritmo só'), el('div', { class: 'choices' }, options.map((b) => behaviorChoice(ui, b, names, () => close({ behavior: b.id }), !row.ok)))], { cls: 'wide' });
  if (!pick) return;
  if (pick.parts) { const res = await ui.run(() => game.clockIn(), { done: 'Ponto batido', travels: true, noFlow: true }); if (res?.ok) await shiftSheet(ui); ui.flow(); return; }
  if (pick.behavior !== 'aumento') game.set('routine', { work: pick.behavior });
  const act = data.activities.find((a) => a.job);
  await ui.doActivity(act, { behavior: pick.behavior });
}
function behaviorChoice(ui, b, names, onClick, off = false) {
  const { state } = ui.game;
  return el('button', { type: 'button', class: `choice ${b.id === state.routine.work ? 'last' : ''}`, disabled: !b.ok || off, data: { behavior: b.id }, onClick }, el('strong', {}, b.name), el('small', {}, b.desc), effectChips(b.preview, names),
    b.risk ? el('span', { class: 'chip risk' }, icon('dice', 14), `${Math.round(b.risk.chance * 100 * ui.data.config.difficulties[state.difficulty].pressure)}% de chance de dar problema`) : null, b.ok ? null : el('small', { class: 'why' }, b.reason));
}

/** Expediente em andamento: ritmo, pausas e almoço. Fechar deixa você andar pelo escritório. */
export async function shiftSheet(ui) {
  const { game } = ui;
  while (game.state.shift && ui.current === 'game') {
    if (game.state.pending.length) return;
    const names = namesOf(game.state, ui.data);
    const v = game.shift();
    const line = (item, kind) => el('button', { type: 'button', class: `line ${item.ok ? '' : 'off'}`, disabled: !item.ok, data: { [kind]: item.id }, onClick: null }, el('span', { class: 'grow' }, el('strong', {}, item.name), el('small', {}, item.ok ? `${kind === 'break' ? durationText(item.minutes) : item.preview.moneyCents < 0 ? formatMoney(-item.preview.moneyCents) : item.preview.vr ? 'no vale-refeição' : 'grátis'} · ${item.desc}` : item.reason), item.ok ? effectChips(item.preview, names) : null));
    const pick = await ui.sheet((close) => {
      const go = (node, value) => { node.addEventListener('click', () => close(value)); return node; };
      return [head(v.lunch ? 'Hora do almoço' : 'Expediente', v.lunch ? 'food' : 'work', close, `${hhmm(game.state.minute)} · você sai às ${hhmm(v.to)}`), el('div', { class: 'meter' }, el('i', { style: `width:${Math.min(100, ((game.state.minute - v.from) / (v.to - v.from)) * 100)}%` })),
        ...(v.lunch ? [el('div', { class: 'lines' }, v.meals.map((m) => go(line(m, 'meal'), { lunch: m.id })))] : [
          el('h3', {}, `Trabalhar até as ${hhmm(v.until)}`), el('div', { class: 'choices two-up' }, game.behaviors().map((b) => behaviorChoice(ui, b, names, () => close({ work: b.id })))),
          el('h3', {}, 'Dar uma parada'), el('div', { class: 'lines' }, v.breaks.map((b) => go(line(b, 'break'), { pause: b.id })))]),
        button('Andar pelo lugar', () => close(null), { cls: 'ghost wide', ico: 'map' })];
    }, { cls: 'wide shift-sheet' });
    if (!pick) return;
    const use = pick.work ? 'trabalhar' : null;
    const before = game.state;
    const res = await ui.run(() => (pick.work ? game.work(pick.work) : pick.lunch ? game.lunch(pick.lunch) : game.takeBreak(pick.pause)), { showText: !pick.work, use: use ? ui.useFor(use) : null, noFlow: true, label: pick.work ? 'Trabalhando' : 'Pausa' });
    if (!res?.ok) { if (before === game.state) return; }
    if (res?.done) { ui.toast('Fim do expediente. Você está livre.'); break; }
  }
  ui.flow();
}
