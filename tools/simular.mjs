/** Simulação de balanceamento. Uso: npm run simular -- [partidas por combinação] */
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { data, newGame } from '../tests/util.mjs';
import { netWorth, committedThisMonth } from '../js/economy.js';
import { ATTRIBUTES, JOB_STATS } from '../js/gameState.js';
import { absoluteDay, hasBoss, isSelf } from '../js/calendar.js';
import { scoreOf } from '../js/objectives.js';
import { random } from '../js/rng.js';

/** `npm run simular -- 1 amostra` joga só duas dificuldades, para calibrar depressa. */
const ONLY = (workerData?.sample ?? process.argv[3] === 'amostra');
const REPEAT = Number(workerData?.repeat ?? process.argv[2] ?? 2);
const clt = (salary, scale = '5x2', shift = 'comercial', mode = 'presencial', benefits = { va: true, vt: true }) => ({ kind: 'clt', salaryCents: salary * 100, scale, shift, mode, benefits });

const small = (kind, salaryCents, shift) => ({ kind, salaryCents, scale: 'meio', shift, mode: 'presencial', benefits: { vt: true } });

/** Desafio: as sete situações, com o salário travado da configuração, em escalas e modalidades diferentes. */
const CHALLENGE = {
  'Desempregado': { kind: 'desempregado' }, 'Estágio 1.400': small('estagio', 140000, 'vespertino'), 'Jovem aprendiz 1.000': small('aprendiz', 100000, 'matutino'),
  'Freelancer': { kind: 'freelancer' }, 'Autônomo': { kind: 'autonomo' }, 'Empreendedor': { kind: 'empreendedor' },
  'CLT 2.000 5x2': clt(2000), 'CLT 2.000 6x1': clt(2000, '6x1'), 'CLT 2.000 12x36 noturno': clt(2000, '12x36', 'noturno'), 'CLT 2.000 home office': clt(2000, '5x2', 'comercial', 'home'), 'CLT 2.000 sem benefícios': clt(2000, '5x2', 'comercial', 'presencial', {}),
};
const LIVES = CHALLENGE;
/**
 * `spend`: cheap (a opção mais barata), all (a que mais agrada, custe o que custar), smart (a que mais agrada dentro da folga) ou nada (sorteio).
 * `invites`: none, all, cheap (só o que cabe com folga, negociando antes).
 */
const STRATEGIES = {
  prudente: { spend: 'cheap', invites: 'cheap', day: ['caminhar', 'jantar_mae', 'visitar_mae', 'serie'], night: ['aula', 'serie', 'dormir'], extra: true, behave: ['normal'] },
  equilibrado: { spend: 'smart', invites: 'cheap', day: ['caminhar', 'visitar_mae', 'jantar_mae', 'cinema'], night: ['aula', 'treinar', 'uma_so', 'serie', 'estudar'], extra: true, behave: ['normal', 'ajudar', 'maximo'] },
  mao_de_vaca: { spend: 'cheap', invites: 'none', day: ['caminhar', 'nada', 'faxina'], night: ['aula', 'estudar', 'dormir'], extra: true, greedy: true, behave: ['normal'] },
  acumulador: { spend: 'cheap', invites: 'none', day: ['cobrir_folga', 'freelance', 'caminhar', 'nada'], night: ['hora_extra', 'freelance', 'dormir'], extra: true, greedy: true, behave: ['extra', 'aumento', 'maximo'] },
  aceita_tudo: { spend: 'all', invites: 'all', day: ['cinema', 'compras', 'visitar_mae', 'caminhar'], night: ['role', 'uma_so', 'chamar_amigos', 'balada'], loose: true, behave: ['normal'] },
  romantico: { spend: 'smart', invites: 'all', day: ['luna', 'caminhar', 'cinema'], night: ['luna', 'aula', 'serie'], love: true, behave: ['normal'] },
  previdente: { spend: 'cheap', invites: 'none', day: ['cobrir_folga', 'freelance', 'caminhar', 'serie'], night: ['hora_extra', 'freelance', 'dormir'], extra: true, greedy: true, saves: true, posts: true, behave: ['extra', 'normal'] },
  vitrine: { spend: 'all', invites: 'cheap', day: ['caminhar', 'compras', 'serie'], night: ['aula', 'serie', 'dormir'], extra: true, shops: true, posts: true, behave: ['normal'] },
  encostado: { day: ['nada', 'serie', 'videogame'], night: ['serie', 'dormir'], skips: true, behave: ['banheiro', 'minimo', 'fofoca', 'estudar'] },
  festeiro: { invites: 'all', spend: 'all', day: ['compras', 'cinema', 'role'], night: ['balada', 'role', 'chamar_amigos'], reckless: true, behave: ['minimo'] },
  aleatorio: { random: true },
};

const joy = (fx = {}) => (fx.happiness ?? 0) + (fx.social ?? 0) * 0.6 + (fx.health ?? 0) * 0.5 - (fx.stress ?? 0) * 0.7;
const costOf = (o) => Math.max(0, -(o.preview?.moneyCents ?? 0));

function check(game) {
  const s = game.state;
  for (const k of ATTRIBUTES) if (!Number.isInteger(s.attrs[k]) || s.attrs[k] < 0 || s.attrs[k] > 100) throw new Error(`Atributo fora do limite: ${k}=${s.attrs[k]}`);
  for (const k of Object.keys(JOB_STATS)) if (!Number.isInteger(s.job[k]) || s.job[k] < 0 || s.job[k] > 100) throw new Error(`Indicador fora do limite: ${k}=${s.job[k]}`);
  if (!Number.isSafeInteger(s.moneyCents) || s.moneyCents < 0) throw new Error(`Saldo inválido: ${s.moneyCents}`);
  if (s.wallets.va < 0 || s.wallets.vr < 0) throw new Error('Vale negativo');
  if (new Set(s.salaryMonths).size !== s.salaryMonths.length || new Set(s.paidOnce).size !== s.paidOnce.length) throw new Error('Pagamento duplicado');
}

function answerInvite(game, strat, bot, id) {
  const view = game.inviteOptions(id);
  const can = (k) => view.options.find((o) => o.key === k)?.ok;
  if (strat.random) { const ok = view.options.filter((o) => o.ok); game.replyInvite(id, ok[Math.floor(random(bot) * ok.length)].key); return; }
  if (!strat.invites || strat.invites === 'none') { game.replyInvite(id, 'no'); return; }
  if (can('move')) { game.replyInvite(id, 'move'); return; }
  const spare = game.state.moneyCents - committedThisMonth(game.state);
  if (strat.invites === 'cheap' && view.cents > Math.max(0, spare) * 0.12) { if (can('cheap')) { game.replyInvite(id, 'cheap'); return; } if (view.cents) { game.replyInvite(id, 'no'); return; } }
  if (can('yes')) { game.replyInvite(id, 'yes'); const guest = game.guestOptions(id).find((g) => g.ok); if (guest) game.inviteGuest(id, guest.id); } else game.replyInvite(id, 'no');
}

/** Joga um passo. Também cuida de vagas, entrevistas e propostas, como um jogador faria. */
function step(game, strat, bot) {
  const s = game.state;
  if (s.summary) return game.clearSummary();
  if (s.pending[0]?.duty && !strat.random) return game.choose(strat.skips && random(bot) < 0.25 ? game.currentEvent().options.length - 2 : 0);
  if (s.pending.length) {
    const opts = game.currentEvent().options.map((o, i) => ({ ...o, i })).filter((o) => o.ok);
    if (!opts.length) throw new Error(`Evento sem saída: ${s.pending[0].id ?? s.pending[0].work}`);
    const spare = s.moneyCents - committedThisMonth(s);
    const pick = strat.spend === 'cheap' ? opts.sort((a, b) => costOf(a) - costOf(b))[0] : strat.spend === 'all' ? opts.sort((a, b) => joy(b.preview) - joy(a.preview))[0]
      : strat.spend === 'smart' ? opts.sort((a, b) => (joy(b.preview) - (costOf(b) > Math.max(0, spare) * 0.3 ? 100 : costOf(b) / 400)) - (joy(a.preview) - (costOf(a) > Math.max(0, spare) * 0.3 ? 100 : costOf(a) / 400)))[0] : opts[Math.floor(random(bot) * opts.length)];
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
  for (const c of [...game.state.chat.inbox]) { const chat = data.chats.find((x) => x.id === c.id); game.replyChat(c.id, strat.spend === 'cheap' ? chat.replies.length - 1 : Math.floor(random(bot) * chat.replies.length)); }
  for (const i of [...game.state.invites.inbox]) answerInvite(game, strat, bot, i.id);
  if (!strat.reckless) {
    for (const a of [...game.state.market.applications]) {
      if (a.status === 'proposta') { const now = game.state; const good = !now.job.active || (hasBoss(now) && a.vacancy.job.salaryCents > now.job.salaryCents * 1.08); if (good) { game.negotiate(a.id); game.acceptOffer(a.id); } else game.refuseOffer(a.id); }
      else if (a.status === 'entrevista' && game.interview(a.id).ok) return true;
    }
    if (!game.state.job.active) for (const v of [...game.state.market.vacancies].sort((a, b) => b.job.salaryCents - a.job.salaryCents).filter((v) => v.minKnowledge <= game.state.attrs.knowledge + 15).slice(0, 2)) game.apply(v.number);
  }
  if (strat.posts && !game.state.posted) game.post('meme');
  if (strat.saves) while (game.state.moneyCents - committedThisMonth(game.state) > 20000 && game.reserve(5000).ok);
  if (strat.shops) for (const item of [...data.items].filter((i) => !i.life && !game.state.items.includes(i.id) && !game.state.deliveries.some((d) => d.item === i.id)).sort((a, b) => a.priceCents - b.priceCents).slice(0, 1)) if (!game.buy(item.id, 'credit', 10).ok) game.buy(item.id, 'debit');
  if (strat.love) {
    const { social, npcs } = game.state;
    const id = social.with ?? game.contacts().filter((n) => n.meet).sort((a, b) => npcs[b.id].affinity - npcs[a.id].affinity)[0]?.id ?? 'bia';
    for (const a of ['talk', 'flirt', 'namorar', 'ficar', 'invite']) if (game.npcActions(id).some((x) => x.id === a && x.ok)) { game.interact(id, a); if (a === 'invite') return true; }
  }
  // Quem topa convite também puxa papo com quem encontra pelo caminho
  if (strat.invites && strat.invites !== 'none') for (const x of game.strangers()) if (x.ok && game.meet(x.person.id).ok) return true;
  const now = game.state;
  const list = game.activities();
  // Quem planeja não começa nada que atropele o próximo compromisso
  const next = game.nextUp(), hard = next && !next.light;
  const fits = (a) => a?.ok && (a.act.job || a.act.minutes === 'sleep' || strat.random || strat.reckless || (!a.conflicts.some((c) => !c.light) && (!hard || a.end <= next.leave + 5)));
  const can = (id) => fits(list.find((a) => a.act.id === id));
  const free = now.moneyCents - committedThisMonth(now);
  const waiting = hasBoss(now) && !now.salaryMonths.includes(now.month);
  let choice;
  if (strat.random) { const ok = list.filter((a) => a.ok); choice = ok[Math.floor(random(bot) * ok.length)].act.id; }
  else if (now.attrs.hunger >= 48 && can('cozinhar')) choice = now.portions === 0 && can('mercado') ? 'mercado' : 'cozinhar';
  else if (now.attrs.hunger >= 70 && can('comunitario')) choice = 'comunitario';
  else if (can('trabalhar')) choice = 'trabalhar';
  else if (can('dormir') && (now.minute >= 1350 || (now.minute >= 1230 && now.attrs.energy < 32))) choice = 'dormir';
  else if (now.minute < 720 && !now.limits.day.banho && !strat.reckless && can('banho')) choice = 'banho';
  else if (now.attrs.energy < 32) choice = can('cochilar') ? 'cochilar' : 'nada';
  else if (isSelf(now) && now.self.stock === 0 && can('repor')) choice = 'repor';
  else if (isSelf(now) && now.self.clients < 55 && can('divulgar')) choice = 'divulgar';
  else if (isSelf(now) && now.attrs.stress < 75 && ['projeto', 'atender', 'abrir'].some(can)) choice = ['projeto', 'atender', 'abrir'].find(can);
  else if (now.attrs.stress > 65 && now.period < 2 && can('caminhar')) choice = 'caminhar';
  else if ((strat.greedy || (strat.extra && free < 0 && !waiting) || (!now.job.active && !strat.reckless)) && now.attrs.energy > 40 && now.attrs.stress < 80) { if (game.doGig(now.gigs[0]).ok) return true; choice = ['cobrir_folga', 'freelance', 'hora_extra'].find(can); }
  if (!choice) {
    const wish = now.period === 2 ? strat.night : strat.day;
    choice = wish.find((id) => { const a = list.find((x) => x.act.id === id); const cost = -(a?.effects.moneyCents ?? 0); return fits(a) && (cost <= 0 || strat.reckless || (strat.loose && now.moneyCents > cost) || free - cost > 6000); }) ?? (can('aula') && !strat.reckless ? 'aula' : can('ler') && now.minute < 1290 ? 'ler' : can('dormir') && now.minute >= 1290 ? 'dormir' : 'nada');
  }
  let behavior = 'normal';
  if (choice === 'trabalhar') { const ok = game.behaviors().filter((b) => b.ok); const wants = strat.random ? [ok[Math.floor(random(bot) * ok.length)].id] : strat.behave; behavior = (wants.length > 1 && !strat.greedy ? [wants[Math.floor(random(bot) * wants.length)]] : wants).find((id) => ok.some((b) => b.id === id) && (id !== 'maximo' || now.attrs.energy > 55)) ?? 'normal'; }
  if (game.state.pending.length) return true;
  const until = Math.min(hard ? next.leave : Infinity, now.minute + 60, Math.max(now.minute + 30, 1350));
  const r = choice === 'nada' && !strat.random && until - now.minute >= 5 ? game.waitUntil(until) : game.perform(choice, { behavior });
  if (!r.ok) throw new Error(`${choice}: ${r.reason}`);
  return true;
}

function play(options, strat) {
  const game = newGame({ ...options, plot: true });
  const bot = { rng: 7 };
  for (const ch of options.seed) bot.rng = (bot.rng * 31 + ch.charCodeAt(0)) >>> 0;
  let steps = 0;
  while (!game.state.finished) { if (++steps > 6000) throw new Error('Partida travada'); step(game, strat, bot); check(game); }
  return game;
}

const pct = (l) => (l.length ? `${Math.round((l.filter((r) => r.win).length / l.length) * 100)}%` : '-');
const avg = (l, f) => l.reduce((s, r) => s + f(r), 0) / (l.length || 1);
const brl = (c) => `R$ ${Math.round(c / 100).toLocaleString('pt-BR')}`;
const DIFF = Object.keys(data.config.difficulties);

/** Joga a fatia de partidas desta linha de execução. */
function runShard({ part, parts }) {
  const rows = [], failures = [];
  let n = 0;
  for (const difficulty of ONLY ? ['normal', 'dificil'].filter((d) => DIFF.includes(d)) : DIFF) for (const [life, job] of Object.entries(LIVES)) for (const [name, strat] of Object.entries(STRATEGIES)) for (let i = 0; i < REPEAT; i++) {
    const at = n++;
    if (at % parts !== part) continue;
    const housing = Object.keys(data.config.housing)[at % 3];
    const personality = Object.keys(data.config.personalities)[at % 6];
    const seed = `${difficulty}-${life}-${name}-${i}`;
    try {
      const social = at % 4 === 0 ? { ex: true } : at % 4 === 1 ? { love: 'namorando', affinity: { par: 60 } } : {};
      const game = play({ mode: 'desafio', difficulty, job, housing, personality, seed, social }, strat);
      const s = game.state, r = game.retrospective();
      rows.push({ difficulty, life, name, win: r.victory, net: netWorth(s), left: r.leftCents, debt: r.debtCents, income: r.incomeCents, leisure: r.leisureCents, ending: r.id, unlocked: s.unlocked, happy: s.attrs.happiness, social: s.attrs.social, stress: s.attrs.stress, fired: s.job.everFired, hired: s.life.hired ?? 0, score: r.score, events: Object.values(s.eventDays).length, decisions: s.stats.decisions.length, invites: r.invites, seen: s.moods.seen, moodDays: s.stats.moodDays });
    } catch (e) { failures.push(`${seed}: ${e.message}`); }
  }
  return { rows, failures };
}

if (!isMainThread) parentPort.postMessage(runShard(workerData));
else {
  const started = Date.now();
  const parts = Math.max(1, Math.min(8, os.availableParallelism()));
  const done = await Promise.all(Array.from({ length: parts }, (_, part) => new Promise((resolve, reject) => { const w = new Worker(new URL(import.meta.url), { workerData: { part, parts, repeat: REPEAT, sample: ONLY } }); w.on('message', resolve); w.on('error', reject); })));
  report(done.flatMap((d) => d.rows), done.flatMap((d) => d.failures), started);
}

function report(rows, failures, started) {
  const out = [`Partidas de 30 dias: ${rows.length + failures.length} | erros: ${failures.length} | tempo: ${((Date.now() - started) / 1000).toFixed(0)} s`, ''];
  out.push('Cada coluna de dificuldade mostra quantas partidas terminaram no azul.', '', '| Estratégia | Fácil | Normal | Difícil | Caótico | Saldo final | Felicidade | Vida social | Estresse | Lazer | Convites aceitos | Pontos |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const name of Object.keys(STRATEGIES)) { const l = rows.filter((r) => r.name === name); out.push(`| ${name.replaceAll('_', ' ')} | ${DIFF.map((d) => pct(l.filter((r) => r.difficulty === d))).join(' | ')} | ${brl(avg(l, (r) => r.net))} | ${Math.round(avg(l, (r) => r.happy))} | ${Math.round(avg(l, (r) => r.social))} | ${Math.round(avg(l, (r) => r.stress))} | ${brl(avg(l, (r) => r.leisure))} | ${avg(l, (r) => r.invites.accepted).toFixed(1)} de ${avg(l, (r) => r.invites.received).toFixed(1)} | ${Math.round(avg(l, (r) => r.score.total))} |`); }
  const careful = ['prudente', 'equilibrado', 'acumulador'];
  out.push('', 'Por situação profissional, com as estratégias prudente, equilibrado e acumulador:', '', '| Vida profissional | Fácil | Normal | Difícil | Caótico | Renda média | Saldo final | Dívida média | Pontos | Estresse |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const life of Object.keys(LIVES)) { const l = rows.filter((r) => r.life === life && careful.includes(r.name)); out.push(`| ${life} | ${DIFF.map((d) => pct(l.filter((r) => r.difficulty === d))).join(' | ')} | ${brl(avg(l, (r) => r.income))} | ${brl(avg(l, (r) => r.net))} | ${brl(avg(l, (r) => r.debt))} | ${Math.round(avg(l, (r) => r.score.total))} | ${Math.round(avg(l, (r) => r.stress))} |`); }
  const ranks = (l) => ['S', 'A', 'B', 'C', 'D'].map((k) => `${k} ${Math.round((l.filter((r) => r.score.rank === k).length / l.length) * 100)}%`).join(', ');
  const tally = (l) => Object.entries(l.reduce((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
  const list = (l) => tally(l).map(([k, v]) => `${k} ${v}`).join(', ');
  out.push('', '| Estratégia | Notas | Finais mais comuns |', '|---|---|---|');
  for (const name of Object.keys(STRATEGIES)) { const l = rows.filter((r) => r.name === name); out.push(`| ${name.replaceAll('_', ' ')} | ${ranks(l)} | ${tally(l.map((r) => r.ending)).slice(0, 4).map(([k, v]) => `${k} ${Math.round((v / l.length) * 100)}%`).join(', ')} |`); }
  out.push('', `Finais: ${list(rows.map((r) => r.ending))}`);
  const days = {}; for (const r of rows) for (const [k, v] of Object.entries(r.moodDays)) days[k] = (days[k] ?? 0) + v;
  const total = Object.values(days).reduce((a, b) => a + b, 0);
  out.push(`Emoção principal do dia: ${Object.entries(days).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${((v / total) * 100).toFixed(1)}%`).join(', ')}`);
  const felt = new Set(rows.flatMap((r) => r.seen));
  out.push(`Emoções vistas: ${felt.size} de ${data.moods.length}. Não vistas: ${data.moods.filter((m) => !felt.has(m.id)).map((m) => m.id).join(', ') || 'nenhuma'} | por partida: ${avg(rows, (r) => r.seen.length).toFixed(1)}`);
  out.push(`Demissões: ${rows.filter((r) => r.fired).length} | desempregados que conseguiram vaga: ${pct(rows.filter((r) => r.life === 'Desempregado' && careful.includes(r.name)).map((r) => ({ win: r.hired })))} | eventos diferentes por partida: ${avg(rows, (r) => r.events).toFixed(1)}`);
  const seen = new Set(rows.flatMap((r) => r.unlocked));
  out.push('', `Conquistas obtidas pelos robôs: ${seen.size} de ${data.achievements.length}. Não vistas: ${data.achievements.filter((a) => !seen.has(a.id)).map((a) => a.id).join(', ') || 'nenhuma'}`);
  if (failures.length) out.push('', ...failures.slice(0, 12));
  console.log(out.join('\n'));
  if (!ONLY) fs.writeFileSync(new URL('../docs/simulacao.md', import.meta.url), `# Resultado da simulação\n\n${out.join('\n')}\n`);
  process.exitCode = failures.length ? 1 : 0;
}
