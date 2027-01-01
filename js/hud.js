/** O que fica sempre na tela: hora, dinheiro, próximo compromisso, emoções, necessidades, rotina, lugares, o que dá para fazer e os botões principais. Só lê a partida. */
import { avatar, el } from './dom.js';
import { icon } from './art.js';
import { ATTRIBUTES, ATTR_NAMES, BAD_WHEN_HIGH } from './gameState.js';
import { hasBoss } from './calendar.js';
import { committedThisMonth, formatMoney } from './economy.js';
import { PLACES, placeName } from './scenes.js';
import { openAt } from './routine.js';
import { lockedBy } from './progress.js';
import { relationOf } from './who.js';
import { durationText, hhmm } from './time.js';
import { clockPanel, moodStrip } from './moodPanel.js';
import * as places from './sheets.js';
import * as sheets from './panels.js';

export const isBad = (k, v) => (BAD_WHEN_HIGH.has(k) ? v >= 70 : k !== 'knowledge' && v <= 25);

/** Quanto sobra no mês, contando o salário que ainda vem e os boletos que ainda vencem. */
export function leftover(s, data) {
  const { salaryDay } = data.config;
  const waiting = hasBoss(s) && !s.salaryMonths.includes(s.month) && s.day <= salaryDay + 2;
  const wage = waiting ? Math.round(s.job.salaryCents * Math.min(1, Math.max(0, (s.month - 1) * 30 + salaryDay - s.job.startAbs) / 30)) : 0;
  return { cents: s.moneyCents - committedThisMonth(s) + wage, waiting };
}

function nextChip(ui) {
  const { game } = ui, s = game.state;
  if (s.shift) return el('button', { type: 'button', class: 'next work', data: { key: 'next' }, onClick: () => ui.openShift() }, icon('work', 22), el('span', {}, el('strong', {}, 'No expediente'), el('small', {}, `até as ${hhmm(s.shift.to)}`)));
  const next = game.nextUp();
  if (!next) return el('button', { type: 'button', class: 'next', data: { key: 'next' }, onClick: () => sheets.agendaSheet(ui) }, icon('calendar', 22), el('span', {}, el('strong', {}, s.job.active && !hasBoss(s) ? 'Você faz o horário' : 'Sem compromisso'), el('small', {}, 'O resto do dia é seu')));
  const left = next.leave - s.minute;
  const text = left <= 0 ? 'Já é hora de sair' : `${left > 90 ? `às ${hhmm(next.from)}` : `saia em ${durationText(left)}`}`;
  return el('button', { type: 'button', class: `next ${next.light ? '' : left <= 0 ? 'late' : left <= 45 ? 'soon' : ''}`, data: { key: 'next' }, onClick: () => sheets.agendaSheet(ui) }, icon({ trabalho: 'work', aula: 'faculdade', prova: 'book', convite: 'party' }[next.type], 22), el('span', {}, el('strong', {}, game.say(next.title)), el('small', {}, text)));
}

export function hud(ui) {
  const s = ui.game.state;
  const { cents, waiting } = leftover(s, ui.data);
  return [
    clockPanel(s),
    el('button', { type: 'button', class: 'wallet', data: { key: 'wallet' }, 'aria-label': `Saldo ${formatMoney(s.moneyCents)}. ${cents < 0 ? 'Faltam' : 'Sobram'} ${formatMoney(Math.abs(cents))} ${waiting ? 'contando o salário e as contas' : 'depois das contas'}. Abrir o banco`, title: waiting ? 'Já conta o salário que vem e as contas do mês' : 'Já desconta as contas do mês', onClick: () => ui.goHelp({ app: 'banco' }) }, el('b', {}, formatMoney(s.moneyCents)), el('small', { class: cents < 0 ? 'neg' : 'pos' }, `${cents < 0 ? 'faltam' : 'sobram'} ${formatMoney(Math.abs(cents)).replace(/,\d\d$/, '')}`)),
    nextChip(ui),
    moodStrip(ui),
    el('div', { class: 'hud-actions' }, el('button', { type: 'button', class: 'square', 'aria-label': 'Piloto automático', title: 'Piloto automático (P)', data: { key: 'auto' }, onClick: () => ui.autopilot() }, icon('play', 22)), el('button', { type: 'button', class: 'square', 'aria-label': 'Pausa', title: 'Pausa (Esc)', data: { key: 'pause' }, onClick: () => ui.pause() }, icon('gear', 22))),
  ];
}

/** Necessidades: ícone, número e barra. Tocar explica e sugere cuidados. */
export function needs(ui) {
  const s = ui.game.state;
  return ATTRIBUTES.map((k) => {
    const v = s.attrs[k], high = BAD_WHEN_HIGH.has(k);
    return el('button', { type: 'button', class: `attr ${isBad(k, v) ? 'alert' : ''}`, data: { key: `attr-${k}`, attr: k }, title: ATTR_NAMES[k], 'aria-label': `${ATTR_NAMES[k]}: ${v} de 100${isBad(k, v) ? ', precisa de cuidado' : ''}`, onClick: () => sheets.needSheet(ui, k) },
      icon(k, 20), el('span', {}, ATTR_NAMES[k]), el('b', {}, String(v)), el('div', { class: `bar ${high ? 'inv' : ''}`, 'aria-hidden': 'true' }, el('i', { style: `width:${v}%` })));
  });
}

/** Um item da rotina de hoje: trabalho, aula, prova, conta ou combinado. */
export function missionRow(ui, m) {
  return el('button', { type: 'button', class: `mission ${m.state}`, data: { mission: m.id, key: `mission-${m.id}` }, onClick: () => sheets.missionSheet(ui, m.id) },
    icon({ feita: 'check', adiada: 'clock', perdida: 'lock' }[m.state] ?? { trabalho: 'work', aula: 'faculdade', prova: 'book', conta: 'banco', convite: 'party' }[m.type], 20),
    el('span', { class: 'grow' }, el('strong', {}, m.title), el('small', {}, { feita: 'Feito', perdida: 'Não deu', adiada: 'Fica para amanhã' }[m.state] ?? m.due)));
}

/** A rotina básica do dia. O que não está aqui é tempo livre. */
export function nowPanel(ui) {
  const list = ui.game.missions();
  return [el('div', { class: 'missions', role: 'group', 'aria-label': 'Rotina de hoje' }, el('div', { class: 'panel-head' }, el('h3', {}, 'Rotina de hoje'), el('button', { type: 'button', class: 'link', data: { key: 'missions-all' }, onClick: () => sheets.missionsSheet(ui) }, 'Ver agenda')),
    list.length ? list.map((m) => missionRow(ui, m)) : el('p', { class: 'muted' }, 'Nada marcado. O dia é seu.'))];
}

/** Nome curto para o botão caber em tela pequena. O nome inteiro fica para o leitor de tela. */
const SHORT = { supermercado: 'Mercado', ponto: 'Ponto', escritorio: 'Trabalho', faculdade: 'Facul' };
/** Todos os lugares, sempre à vista. Um toque e você vai. */
export function placesBar(ui) {
  const { game, data } = ui, s = game.state;
  return Object.entries(PLACES).map(([id, p]) => {
    const here = s.place === id, way = game.travelTo(id), open = openAt(data, id, s.minute + way), name = placeName(s, id);
    const news = !p.home && data.activities.some((a) => a.unlock && [a.place].flat().includes(id) && !lockedBy(s, a.unlock));
    const sub = here ? 'Você está aqui' : !open ? `Abre às ${hhmm(data.config.hours[id][0])}` : way ? durationText(way) : 'Em casa';
    return el('button', { type: 'button', class: `place ${here ? 'on' : ''} ${open ? '' : 'shut'}`, data: { key: `place-${id}`, place: id }, 'aria-current': here ? 'true' : undefined, 'aria-label': `${name}: ${sub}`, title: `${name}: ${sub}`, onClick: () => { if (!here) ui.travel(id, { asked: true }); } },
      icon(p.icon, 22), el('span', { class: 'full-name' }, name), el('span', { class: 'short-name' }, SHORT[id] ?? name), news ? el('i', { class: 'new', 'aria-hidden': 'true' }) : null);
  });
}

/** Tudo o que dá para fazer no lugar em que você está: atividades, gente e rotinas rápidas. */
export function herePanel(ui) {
  const { game } = ui, s = game.state, shift = game.shift();
  const rows = game.activities(s.place).sort((a, b) => b.ok - a.ok || !!a.act.anywhere - !!b.act.anywhere);
  // Trabalho, aula e prova vêm antes de tudo: é o que a pessoa foi fazer ali
  const first = rows.filter((r) => r.ok && (r.act.job || r.act.student)), others = rows.filter((r) => !first.includes(r));
  const act = (r) => places.activityRow(ui, r, () => ui.tap(() => places.activitySheet(ui, r.act.id)));
  return [
    shift ? el('button', { type: 'button', class: 'line extra shift', data: { key: 'shift' }, onClick: () => ui.openShift() }, el('span', { class: 'grow' }, el('strong', {}, shift.lunch ? 'Hora do almoço' : 'Continuar o expediente'), el('small', {}, `até as ${hhmm(shift.to)}`)), icon('work', 22)) : null,
    ...first.map(act),
    ...(shift ? [] : game.routines().map((r) => el('button', { type: 'button', class: 'line extra', data: { routine: r.id, key: `routine-${r.id}` }, onClick: () => places.routineSheet(ui, r) }, el('span', { class: 'grow' }, el('strong', {}, r.name), el('small', {}, 'rotina rápida')), icon(r.ico, 20)))),
    ...game.present().map(({ person, known }) => el('button', { type: 'button', class: 'line someone', data: { key: `here-${person.id}`, person: person.id }, onClick: () => ui.tap(() => places.personSheet(ui, person.id)) }, avatar(person.look, 34), el('span', { class: 'grow' }, el('strong', {}, known ? person.name : 'Alguém novo'), el('small', {}, known ? relationOf(s, ui.data, person.id) : 'Puxar papo')))),
    ...others.map(act),
  ].filter(Boolean);
}

export function dock(ui) {
  const { game } = ui;
  const open = game.missions().filter((m) => m.state === 'aberta').length;
  const alerts = ['zap', 'banco', 'trampos', 'faculdade'].reduce((t, id) => t + ui.phone.badge(id), 0);
  const item = (cls, ico, label, onClick, n = 0, key = '') => el('button', { type: 'button', class: `dock-btn ${cls}`, title: key ? `${label} (${key})` : label, 'aria-label': n ? `${label}, ${n} em aberto` : label, data: { key: cls === 'what-btn' ? 'what' : `dock-${cls}` }, onClick }, icon(ico, 30), el('span', {}, label), n ? el('b', { class: 'badge' }, n) : null);
  return [
    item('phone-fab', 'phone', 'Celular', () => ui.togglePhone(), alerts, 'C'),
    item('mission-btn', 'calendar', 'Agenda', () => sheets.missionsSheet(ui), open, 'J'),
    item('what-btn', 'help', 'E agora?', () => sheets.adviceSheet(ui), 0, 'H'),
    item('bag-btn', 'cart', 'Mochila', () => sheets.bagSheet(ui), 0, 'I'),
    item('you-btn', 'heart', 'Você', () => sheets.youSheet(ui), 0, 'V'),
  ];
}
