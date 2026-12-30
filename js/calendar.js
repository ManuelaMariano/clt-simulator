/** Datas do jogo, escalas e jornadas. `month` começa em 1 e `day` vai de 1 a 30. */
export const WEEKDAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
export const PERIODS = ['Manhã', 'Tarde', 'Noite'];
export const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/** Hora em que cada período começa e quando o dia termina. É o relógio único: painel, celular e textos usam este. */
export const CLOCK = [{ time: '08:00', icon: 'sun', end: '14:00' }, { time: '14:00', icon: 'afternoon', end: '20:00' }, { time: '20:00', icon: 'moon', end: '23:59' }];
const FULL_WEEKDAYS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
/** Data e hora da partida, prontas para mostrar. O dia só vira depois da noite. */
export function clockOf(state) {
  const over = state.finished || state.period > 2;
  const p = over ? 2 : state.period;
  return { time: over ? CLOCK[2].end : CLOCK[p].time, icon: CLOCK[p].icon, period: PERIODS[p], weekday: FULL_WEEKDAYS[weekdayOf(state.month, state.day)], day: String(state.day).padStart(2, '0'), month: MONTHS[monthOfYear(state.month) - 1], year: yearOf(state.month) };
}

/** Dia corrido desde o começo da partida. É ele que mantém as escalas certas na virada de semana e de mês. */
export const absoluteDay = (month, day) => (month - 1) * 30 + day;
export const weekdayOf = (month, day) => (absoluteDay(month, day) - 1) % 7;
export const isWeekend = (month, day) => weekdayOf(month, day) >= 5;
export const holidayOf = (config, day) => config.holidays[day] ?? null;
export const monthOfYear = (month) => ((month - 1) % 12) + 1;
export const yearOf = (month) => Math.floor((month - 1) / 12) + 1;

/** Quem tem chefe: estágio, aprendiz e CLT com contrato ativo. */
export const hasBoss = (state) => state.job.active && ['clt', 'estagio', 'aprendiz'].includes(state.job.kind);
/** Quem trabalha por conta própria. */
export const isSelf = (state) => state.job.active && ['freelancer', 'autonomo', 'empreendedor'].includes(state.job.kind);
export const isFlexible = (job) => job.shift === 'flexivel';

/** Períodos do dia ocupados pelo expediente. A jornada flexível devolve lista vazia: o jogador escolhe. */
export function shiftPeriods(job) {
  if (isFlexible(job)) return [];
  if (job.scale === 'meio') return { matutino: [0], vespertino: [1], comercial: [1], noturno: [2] }[job.shift];
  if (job.scale === '12x36') return job.shift === 'noturno' ? [2] : [0, 1];
  return { matutino: [0], vespertino: [1, 2], comercial: [0, 1], noturno: [2] }[job.shift];
}

/** A escala prevê trabalho neste dia corrido? Não considera feriado, férias nem prova. */
export function scaleWorksOn(job, abs) {
  const weekday = (abs - 1) % 7;
  const week = Math.floor((abs - 1) / 7);
  switch (job.scale) {
    case '5x2alt': { const off = (job.offset + week * 2) % 7; return weekday !== off && weekday !== (off + 1) % 7; }
    case '6x1': return weekday !== job.offset % 7;
    case '12x36': return (abs + job.offset) % 2 === 1;
    case 'custom': return !job.offDays.includes(weekday);
    default: return weekday < 5;
  }
}

/** Estudante é liberado do expediente quando a prova cai no mesmo período. */
export function examReleases(state, data, day) {
  if (!state.study.active || !data.config.exams[day]) return false;
  return isFlexible(state.job) || shiftPeriods(state.job).includes(state.study.period);
}

export function onVacation(state, abs) {
  const v = state.job.vacation;
  return !!v && abs >= v.from && abs <= v.to;
}

/** Hoje (ou em `day` do mês atual) tem expediente? */
export function isWorkday(state, data, day = state.day) {
  if (!hasBoss(state)) return false;
  const abs = absoluteDay(state.month, day);
  if (abs < state.job.startAbs || onVacation(state, abs)) return false;
  if (data.jobs.scales[state.job.scale].holiday && holidayOf(data.config, day)) return false;
  if (examReleases(state, data, day)) return false;
  return scaleWorksOn(state.job, abs);
}

/** No híbrido, segunda, quarta e sexta são presenciais. */
export function isRemote(state, day = state.day) {
  if (!hasBoss(state)) return state.job.kind === 'freelancer';
  if (state.job.mode === 'home') return true;
  return state.job.mode === 'hibrido' && ![0, 2, 4].includes(weekdayOf(state.month, day));
}

export const paydayOf = (state, data) => (state.delayedMonth === state.month ? data.config.salaryDay + 2 : data.config.salaryDay);

/** Tudo o que está marcado para um dia: expediente, contas, pagamentos, provas e feriados. */
export function agendaOf(state, data, day) {
  const list = [];
  const { config } = data;
  if (holidayOf(config, day)) list.push({ type: 'feriado', text: holidayOf(config, day) });
  if (hasBoss(state)) {
    const abs = absoluteDay(state.month, day);
    if (onVacation(state, abs)) list.push({ type: 'folga', text: 'Férias!' });
    else if (examReleases(state, data, day) && scaleWorksOn(state.job, abs)) list.push({ type: 'folga', text: 'Liberado(a) para a prova' });
    else if (isWorkday(state, data, day)) list.push({ type: 'trabalho', text: `Trabalho: ${data.jobs.shifts[state.job.shift].name.toLowerCase()}${isRemote(state, day) ? ', em casa' : ''}` });
    if (day === paydayOf(state, data) && !state.salaryMonths.includes(state.month)) list.push({ type: 'pagamento', text: 'Salário na conta' });
    if (day === config.thirteenthDay && monthOfYear(state.month) === 12) list.push({ type: 'pagamento', text: 'Décimo terceiro' });
  }
  if (day === 15 && config.difficulties[state.difficulty].familyCents) list.push({ type: 'pagamento', text: 'PIX da família' });
  if (day === config.closingDay) list.push({ type: 'conta', text: 'Fechamento da fatura' });
  for (const bill of state.bills)
    if (bill.month === state.month && bill.day === day) list.push({ type: 'conta', text: bill.name, paid: bill.paid, billId: bill.id });
  for (const p of state.invites?.plans ?? [])
    if (p.on === absoluteDay(state.month, day)) { const def = data.invites.find((i) => i.id === p.id); list.push({ type: 'convite', text: `${p.cheap ? def.cheap.title : def.title} (${PERIODS[p.period].toLowerCase()})`, planId: p.id }); }
  const exam = config.exams[day];
  if (exam && state.study.active) list.push({ type: 'prova', text: `${exam.name} (${PERIODS[state.study.period].toLowerCase()})` });
  for (const d of state.deliveries)
    if (d.arrives === absoluteDay(state.month, day)) list.push({ type: 'entrega', text: 'Entrega de compra online' });
  return list;
}
