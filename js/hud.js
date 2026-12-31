/** O que fica sempre na tela: hora, dinheiro, próximo compromisso, emoções, necessidades, missões e os botões principais. Só lê a partida. */
import { el, button } from './dom.js';
import { icon } from './art.js';
import { ATTRIBUTES, ATTR_NAMES, BAD_WHEN_HIGH } from './gameState.js';
import { hasBoss } from './calendar.js';
import { committedThisMonth, formatMoney } from './economy.js';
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

const KIND = { obrigacao: 'Obrigação', especial: 'Só hoje', opcional: 'Opcional' };
export function missionRow(ui, m, { short = false } = {}) {
  const done = m.state !== 'aberta';
  return el('button', { type: 'button', class: `mission ${m.kind} ${m.state}`, data: { mission: m.id, key: `mission-${m.id}` }, onClick: () => sheets.missionSheet(ui, m.id) },
    icon(done ? (m.state === 'feita' ? 'check' : m.state === 'adiada' ? 'clock' : 'lock') : m.kind === 'especial' ? 'star' : m.kind === 'obrigacao' ? 'clock' : 'happiness', 20),
    el('span', { class: 'grow' }, el('strong', {}, m.title), short ? null : el('small', {}, `${KIND[m.kind]} · ${m.state === 'feita' ? 'feita' : m.state === 'perdida' ? 'não deu' : m.state === 'adiada' ? 'fica para amanhã' : m.due}`), m.want && !done ? el('i', { class: 'track', 'aria-hidden': 'true' }, el('b', { style: `width:${(m.have / m.want) * 100}%` })) : null));
}

/** Painel do agora: o expediente em curso, ou as missões abertas e as rotinas rápidas. */
export function nowPanel(ui) {
  const { game } = ui, s = game.state;
  const list = game.missions();
  const open = list.filter((m) => m.state === 'aberta');
  const shift = game.shift();
  return [
    el('button', { type: 'button', class: 'btn primary what', data: { key: 'what' }, onClick: () => sheets.adviceSheet(ui) }, icon('help', 22), el('span', {}, 'O que fazer agora?')),
    shift ? el('div', { class: 'shift-card' }, el('div', {}, el('strong', {}, `Expediente das ${hhmm(shift.from)} às ${hhmm(shift.to)}`), el('div', { class: 'meter' }, el('i', { style: `width:${Math.min(100, ((s.minute - shift.from) / (shift.to - shift.from)) * 100)}%` }))), button(shift.lunch ? 'Hora do almoço' : 'Continuar o expediente', () => ui.openShift(), { cls: 'small', ico: 'work', data: { key: 'shift' } })) : null,
    shift ? null : el('div', { class: 'routines', role: 'group', 'aria-label': 'Rotinas rápidas' }, game.routines().map((r) => el('button', { type: 'button', class: 'chip-btn', data: { routine: r.id, key: `routine-${r.id}` }, onClick: () => places.routineSheet(ui, r) }, icon(r.ico, 20), r.name))),
    el('div', { class: 'missions', role: 'group', 'aria-label': 'Missões de hoje' }, el('div', { class: 'panel-head' }, el('h3', {}, 'Hoje'), el('button', { type: 'button', class: 'link', data: { key: 'missions-all' }, onClick: () => sheets.missionsSheet(ui) }, `${list.length - open.length} de ${list.length} resolvidas`)),
      (open.length ? open : list).map((m) => missionRow(ui, m))),
  ];
}

export function dock(ui) {
  const { game } = ui;
  const open = game.missions().filter((m) => m.state === 'aberta').length;
  const alerts = ['zap', 'banco', 'trampos', 'faculdade'].reduce((t, id) => t + ui.phone.badge(id), 0);
  const item = (cls, ico, label, onClick, n = 0, key = '') => el('button', { type: 'button', class: `dock-btn ${cls}`, title: key ? `${label} (${key})` : label, 'aria-label': n ? `${label}, ${n} em aberto` : label, data: { key: `dock-${cls || label}` }, onClick }, icon(ico, 30), el('span', {}, label), n ? el('b', { class: 'badge' }, n) : null);
  return [
    item('phone-fab', 'phone', 'Celular', () => ui.togglePhone(), alerts, 'C'),
    item('map-btn', 'map', 'Mapa', () => places.mapSheet(ui), 0, 'M'),
    item('mission-btn', 'check', 'Missões', () => sheets.missionsSheet(ui), open, 'J'),
    item('bag-btn', 'cart', 'Mochila', () => sheets.bagSheet(ui), 0, 'I'),
    item('you-btn', 'heart', 'Você', () => sheets.youSheet(ui), 0, 'V'),
  ];
}
