/** Simulação de balanceamento. Uso: npm run simular -- [partidas por combinação] */
import fs from 'node:fs';
import { data, newGame } from '../tests/util.mjs';
import { netWorth, committedThisMonth } from '../js/economy.js';
import { ATTRIBUTES, JOB_STATS, incomeRef } from '../js/gameState.js';
import { absoluteDay, hasBoss, isSelf } from '../js/calendar.js';
import { scoreOf } from '../js/objectives.js';
import { random } from '../js/rng.js';

const REPEAT = Number(process.argv[2] ?? 2);
const clt = (salary, scale = '5x2', shift = 'comercial', mode = 'presencial', benefits = { va: true, vt: true }) => ({ kind: 'clt', salaryCents: salary * 100, scale, shift, mode, benefits });

const small = (kind, salaryCents, shift) => ({ kind, salaryCents, scale: 'meio', shift, mode: 'presencial', benefits: { vt: true } });

/** Desafio: as sete situações, com o salário travado da configuração, em escalas e modalidades diferentes. */
const CHALLENGE = {
  'Desempregado': { kind: 'desempregado' }, 'Estágio 1.400': small('estagio', 140000, 'vespertino'), 'Jovem aprendiz 1.000': small('aprendiz', 100000, 'matutino'),
  'Freelancer': { kind: 'freelancer' }, 'Autônomo': { kind: 'autonomo' }, 'Empreendedor': { kind: 'empreendedor' },
  'CLT 2.000 5x2': clt(2000), 'CLT 2.000 6x1': clt(2000, '6x1'), 'CLT 2.000 12x36 noturno': clt(2000, '12x36', 'noturno'), 'CLT 2.000 home office': clt(2000, '5x2', 'comercial', 'home'), 'CLT 2.000 sem benefícios': clt(2000, '5x2', 'comercial', 'presencial', {}),
};
/** Vida Adulta: a faixa salarial inteira, que continua liberada nesse modo. */
const ADULT = {
  'CLT 1.600 6x1': clt(1600, '6x1'), 'CLT 2.500 folga alternada': clt(2500, '5x2alt'), 'CLT 2.500 vespertino': clt(2500, '5x2', 'vespertino'), 'CLT 4.000 híbrido': clt(4000, '5x2', 'comercial', 'hibrido'), 'CLT 5.000 flexível': clt(5000, 'flex', 'flexivel'), 'CLT 7.000 6x1': clt(7000, '6x1'),
};
const LIVES = { ...CHALLENGE, ...ADULT };
const STRATEGIES = {
  prudente: { cheap: true, day: ['caminhar', 'jantar_mae', 'visitar_mae', 'serie'], night: ['aula', 'serie', 'dormir'], extra: true, behave: ['normal'] },
  equilibrado: { day: ['caminhar', 'visitar_mae', 'jantar_mae', 'cinema'], night: ['aula', 'treinar', 'uma_so', 'serie', 'estudar'], extra: true, behave: ['normal', 'ajudar', 'maximo'] },
  acumulador: { cheap: true, day: ['cobrir_folga', 'freelance', 'caminhar', 'nada'], night: ['hora_extra', 'freelance', 'dormir'], extra: true, greedy: true, behave: ['extra', 'aumento', 'maximo'] },
  encostado: { day: ['nada', 'serie', 'videogame'], night: ['serie', 'dormir'], behave: ['banheiro', 'minimo', 'fofoca', 'estudar'] },
  festeiro: { day: ['compras', 'cinema', 'role'], night: ['balada', 'role', 'chamar_amigos'], reckless: true, behave: ['minimo'] },
  aleatorio: { random: true },
};

function check(game) {
  const s = game.state;
  for (const k of ATTRIBUTES) if (!Number.isInteger(s.attrs[k]) || s.attrs[k] < 0 || s.attrs[k] > 100) throw new Error(`Atributo fora do limite: ${k}=${s.attrs[k]}`);
  for (const k of Object.keys(JOB_STATS)) if (!Number.isInteger(s.job[k]) || s.job[k] < 0 || s.job[k] > 100) throw new Error(`Indicador fora do limite: ${k}=${s.job[k]}`);
  if (!Number.isSafeInteger(s.moneyCents) || s.moneyCents < 0) throw new Error(`Saldo inválido: ${s.moneyCents}`);
  if (s.wallets.va < 0 || s.wallets.vr < 0) throw new Error('Vale negativo');
  if (new Set(s.salaryMonths).size !== s.salaryMonths.length || new Set(s.paidOnce).size !== s.paidOnce.length) throw new Error('Pagamento duplicado');
}

/** Joga um passo. Também cuida de vagas, entrevistas e propostas, como um jogador faria. */
function step(game, strat, bot) {
  const s = game.state;
  if (s.summary) return game.clearSummary();
  if (s.pending.length) {
    const opts = game.currentEvent().options.map((o, i) => ({ ...o, i })).filter((o) => o.ok);
    if (!opts.length) throw new Error(`Evento sem saída: ${s.pending[0].id ?? s.pending[0].work}`);
    const pick = strat.cheap ? opts.sort((a, b) => Math.min(0, b.preview?.moneyCents ?? 0) - Math.min(0, a.preview?.moneyCents ?? 0))[0] : opts[Math.floor(random(bot) * opts.length)];
    return game.choose(pick.i);
  }
  if (s.market.interview) {
    const q = data.interviews.find((x) => x.id === s.market.interview.questions[s.market.interview.index]);
    const best = q.options.reduce((b, o, i) => (o.score > q.options[b].score ? i : b), 0);
    return game.answer(strat.random ? Math.floor(random(bot) * q.options.length) : best);
  }
  if (!strat.random || random(bot) < 0.7) for (const b of s.bills) if (!b.paid && absoluteDay(b.month, b.day) <= absoluteDay(s.month, s.day)) game.payBill(b.id);
  for (const d of game.state.debts) if (game.state.moneyCents > d.cents + committedThisMonth(game.state)) game.payDebt(d.id);
  if (game.state.moneyCents < 15000) game.familyHelp();
  for (const c of [...game.state.chat.inbox]) { const chat = data.chats.find((x) => x.id === c.id); game.replyChat(c.id, strat.cheap ? chat.replies.length - 1 : Math.floor(random(bot) * chat.replies.length)); }
  if (!strat.reckless) {
    for (const a of [...game.state.market.applications]) {
      if (a.status === 'proposta') { const now = game.state; const good = !now.job.active || (hasBoss(now) && a.vacancy.job.salaryCents > now.job.salaryCents * 1.08); if (good) { game.negotiate(a.id); game.acceptOffer(a.id); } else game.refuseOffer(a.id); }
      else if (a.status === 'entrevista' && game.interview(a.id).ok) return true;
    }
    if (!game.state.job.active) for (const v of [...game.state.market.vacancies].sort((a, b) => b.job.salaryCents - a.job.salaryCents).filter((v) => v.minKnowledge <= game.state.attrs.knowledge + 15).slice(0, 2)) game.apply(v.number);
  }
  const now = game.state;
  const list = game.activities();
  const can = (id) => list.find((a) => a.act.id === id)?.ok;
  const free = now.moneyCents - committedThisMonth(now);
  const waiting = hasBoss(now) && !now.salaryMonths.includes(now.month);
  let choice;
  if (strat.random) { const ok = list.filter((a) => a.ok); choice = ok[Math.floor(random(bot) * ok.length)].act.id; }
  else if (now.attrs.hunger >= 48 && can('cozinhar')) choice = now.portions === 0 && can('mercado') ? 'mercado' : 'cozinhar';
  else if (now.attrs.hunger >= 70 && can('comunitario')) choice = 'comunitario';
  else if (can('trabalhar')) choice = 'trabalhar';
  else if (now.attrs.energy < 32) choice = now.period === 2 ? 'dormir' : can('cochilar') ? 'cochilar' : 'nada';
  else if (isSelf(now) && now.self.stock === 0 && can('repor')) choice = 'repor';
  else if (isSelf(now) && now.self.clients < 55 && can('divulgar')) choice = 'divulgar';
  else if (isSelf(now) && now.attrs.stress < 75 && ['projeto', 'atender', 'abrir'].some(can)) choice = ['projeto', 'atender', 'abrir'].find(can);
  else if (now.attrs.stress > 65 && now.period < 2 && can('caminhar')) choice = 'caminhar';
  else if ((strat.greedy || (strat.extra && free < 0 && !waiting) || (!now.job.active && !strat.reckless)) && now.attrs.energy > 40 && now.attrs.stress < 80) { if (game.doGig(now.gigs[0]).ok) return true; choice = ['cobrir_folga', 'freelance', 'hora_extra'].find(can); }
  if (!choice) {
    const wish = now.period === 2 ? strat.night : strat.day;
    choice = wish.find((id) => { const a = list.find((x) => x.act.id === id); const cost = -(a?.effects.moneyCents ?? 0); return a?.ok && (cost <= 0 || strat.reckless || free - cost > 6000); }) ?? (can('aula') && !strat.reckless ? 'aula' : can('dormir') ? 'dormir' : 'nada');
  }
  let behavior = 'normal';
  if (choice === 'trabalhar') { const ok = game.behaviors().filter((b) => b.ok); const wants = strat.random ? [ok[Math.floor(random(bot) * ok.length)].id] : strat.behave; behavior = (wants.length > 1 && !strat.greedy ? [wants[Math.floor(random(bot) * wants.length)]] : wants).find((id) => ok.some((b) => b.id === id) && (id !== 'maximo' || now.attrs.energy > 55)) ?? 'normal'; }
  const r = game.perform(choice, { behavior });
  if (!r.ok) throw new Error(`${choice}: ${r.reason}`);
  return true;
}

function play(options, strat, months = 1) {
  const game = newGame(options);
  const bot = { rng: 7 };
  for (const ch of options.seed) bot.rng = (bot.rng * 31 + ch.charCodeAt(0)) >>> 0;
  for (let m = 0; m < months; m++) {
    let steps = 0;
    while (!game.state.finished) { if (++steps > 3000) throw new Error('Partida travada'); step(game, strat, bot); check(game); }
    if (m < months - 1) game.nextMonth();
  }
  return game;
}

const pct = (l) => (l.length ? `${Math.round((l.filter((r) => r.win).length / l.length) * 100)}%` : '-');
const avg = (l, f) => l.reduce((s, r) => s + f(r), 0) / (l.length || 1);
const brl = (c) => `R$ ${Math.round(c / 100).toLocaleString('pt-BR')}`;
const DIFF = Object.keys(data.config.difficulties);
const rows = [], failures = [], started = Date.now();
let n = 0;
for (const difficulty of DIFF) for (const [life, job] of Object.entries(LIVES)) for (const [name, strat] of Object.entries(STRATEGIES)) for (let i = 0; i < REPEAT; i++) {
  const housing = Object.keys(data.config.housing)[n % 3];
  const personality = Object.keys(data.config.personalities)[n % 6];
  const seed = `${difficulty}-${life}-${name}-${i}`;
  n++;
  try {
    const mode = life in CHALLENGE ? 'desafio' : 'vida';
    const game = play({ mode, difficulty, job, housing, personality, seed }, strat);
    const s = game.state, r = game.retrospective();
    rows.push({ mode, difficulty, life, name, housing, win: r.victory, net: netWorth(s), debt: s.debts.reduce((t, d) => t + d.cents, 0) + s.bills.filter((b) => !b.paid).reduce((t, b) => t + b.cents, 0), gain: netWorth(s) - s.stats.startNetCents, income: r.incomeCents, ending: r.id, unlocked: s.unlocked, happy: s.attrs.happiness, stress: s.attrs.stress, fired: s.job.everFired, hired: s.life.hired ?? 0, score: scoreOf(s), events: s.stats.decisions.length, warnings: s.life.warnings ?? 0 });
  } catch (e) { failures.push(`${seed}: ${e.message}`); }
}
const out = [`Partidas de um mês: ${n} | erros: ${failures.length} | tempo: ${((Date.now() - started) / 1000).toFixed(0)} s`, ''];
out.push('| Estratégia | Fácil | Normal | Difícil | Caótico | Sobra média | Felicidade | Estresse | Pontos |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const name of Object.keys(STRATEGIES)) { const l = rows.filter((r) => r.name === name); out.push(`| ${name} | ${DIFF.map((d) => pct(l.filter((r) => r.difficulty === d))).join(' | ')} | ${brl(avg(l, (r) => r.net))} | ${Math.round(avg(l, (r) => r.happy))} | ${Math.round(avg(l, (r) => r.stress))} | ${Math.round(avg(l, (r) => r.score.total))} |`); }
const careful = ['prudente', 'equilibrado', 'acumulador'];
const lifeTable = (title, lives) => {
  out.push('', `${title}, com as estratégias prudente, equilibrado e acumulador:`, '', '| Vida profissional | Fácil | Normal | Difícil | Caótico | Renda média | Sobra média | Dívida média | Pontos | Estresse |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const life of Object.keys(lives)) { const l = rows.filter((r) => r.life === life && careful.includes(r.name)); out.push(`| ${life} | ${DIFF.map((d) => pct(l.filter((r) => r.difficulty === d))).join(' | ')} | ${brl(avg(l, (r) => r.income))} | ${brl(avg(l, (r) => r.net))} | ${brl(avg(l, (r) => r.debt))} | ${Math.round(avg(l, (r) => r.score.total))} | ${Math.round(avg(l, (r) => r.stress))} |`); }
};
lifeTable('Desafio, por situação profissional', CHALLENGE);
lifeTable('Vida Adulta, primeiro mês', ADULT);
const ranks = (l) => ['S', 'A', 'B', 'C', 'D'].map((k) => `${k} ${Math.round((l.filter((r) => r.score.rank === k).length / l.length) * 100)}%`).join(', ');
const tally = (l) => Object.entries(l.reduce((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
out.push('', `Notas do Desafio (planejando, com as três estratégias acima): ${ranks(rows.filter((r) => r.mode === 'desafio' && careful.includes(r.name)))}`, `Notas do Desafio (sem planejar: encostado, festeiro e aleatório): ${ranks(rows.filter((r) => r.mode === 'desafio' && !careful.includes(r.name)))}`);
out.push(`Finais: ${tally(rows.map((r) => r.ending)).map(([k, v]) => `${k} ${v}`).join(', ')}`);
out.push(`Demissões: ${rows.filter((r) => r.fired).length} (encostado ${rows.filter((r) => r.fired && r.name === 'encostado').length}, festeiro ${rows.filter((r) => r.fired && r.name === 'festeiro').length}) | desempregados que conseguiram vaga: ${pct(rows.filter((r) => r.life === 'Desempregado' && careful.includes(r.name)).map((r) => ({ win: r.hired })))}`);
out.push(`Maior sobra em um mês: ${brl(Math.max(...rows.map((r) => r.net)))} | eventos por partida: ${avg(rows, (r) => r.events).toFixed(1)}`);

// Vida Adulta: 13 meses seguidos passam por 13º, lucros, férias e promoções
const long = [];
for (const [life, job] of Object.entries(LIVES)) for (const name of ['equilibrado', 'acumulador']) {
  try { const g = play({ mode: 'vida', job, seed: `vida-${life}-${name}` }, STRATEGIES[name], 13); const s = g.state; long.push({ life, name, win: g.retrospective().victory, net: netWorth(s), salary: s.job.active ? incomeRef(s, data) : 0, level: s.job.level, promos: s.life.promotions ?? 0, once: s.paidOnce, unlocked: s.unlocked }); }
  catch (e) { failures.push(`vida ${life} ${name}: ${e.message}`); }
}
out.push('', `Vida Adulta: ${long.length} partidas de 13 meses. Terminaram no azul: ${pct(long)}. Promoções por partida: ${avg(long, (r) => r.promos).toFixed(1)}.`, '', '| Vida inicial | Patrimônio após 13 meses (equilibrado / acumulador) | Promoções |', '|---|---:|---:|');
for (const life of Object.keys(LIVES)) { const l = long.filter((r) => r.life === life); out.push(`| ${life} | ${l.map((r) => brl(r.net)).join(' / ')} | ${l.map((r) => r.promos).join(' / ')} |`); }
const seen = new Set([...rows, ...long].flatMap((r) => r.unlocked));
out.push('', `Conquistas obtidas pelos robôs: ${seen.size} de ${data.achievements.length}. Não vistas: ${data.achievements.filter((a) => !seen.has(a.id)).map((a) => a.id).join(', ') || 'nenhuma'}`);
if (failures.length) out.push('', ...failures.slice(0, 12));
console.log(out.join('\n'));
fs.writeFileSync(new URL('../docs/simulacao.md', import.meta.url), `# Resultado da simulação\n\n${out.join('\n')}\n`);
process.exitCode = failures.length ? 1 : 0;
