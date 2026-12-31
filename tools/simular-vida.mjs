/**
 * Simulador do Modo Vida: joga meses ou anos com um estilo de jogador e confere as regras a cada dia.
 * Uso: node tools/simular-vida.mjs <estilo|todos> <meses> [seed]. Imprime uma linha por partida.
 */
import { data, newGame } from '../tests/util.mjs';
import { SaveSystem } from '../js/saveSystem.js';
import { random } from '../js/rng.js';
import { absoluteDay } from '../js/calendar.js';
import { dealOf, patrimonyOf } from '../js/wealth.js';
import { isAway } from '../js/npcLife.js';
import { dreamView } from '../js/dreams.js';
import { HOMES } from '../js/home.js';
import { PETS } from '../js/lifeActions.js';

const sum = (o = {}) => Object.values(o).reduce((a, b) => a + b, 0);
const money = (fx) => (fx.moneyCents ?? 0) / 1000;
const good = (fx) => (fx.happiness ?? 0) - (fx.stress ?? 0) + (fx.health ?? 0) + (fx.energy ?? 0) / 3;
/** Cada estilo pontua a prévia de uma escolha e, uma vez por dia, faz o que é a cara dele. */
const memoNews = { count: 0 };
export const STYLES = {
  automatico: { score: (fx, i) => -i },
  economico: {
    score: (fx) => money(fx) * 3 + good(fx) * 0.2,
    day: (g) => { const s = g.state; if (s.day === 10 && s.moneyCents > 60000) g.reserve(20000); if (s.vida.on && s.day === 12 && s.moneyCents > 80000) g.life('fund', 'cdb', 20000); },
  },
  consumista: {
    score: (fx) => -money(fx) + (fx.happiness ?? 0) * 2, routine: { night: 'lazer' },
    day: (g, r) => {
      const s = g.state;
      if (s.day % 6 === 0) { const list = data.items.filter((i) => !s.items.includes(i.id) && !i.old); if (list.length) g.buy(list[Math.floor(r() * list.length)].id, 'credit', 10); }
      if (s.vida.on && s.day === 3) for (const id of ['filmes', 'jogos']) if (!s.vida.subs.includes(id)) g.life('sub', id);
      if (s.day % 9 === 0) g.perform('delivery');
    },
  },
  carreira: {
    score: (fx) => sum(fx.job) * 2 + (fx.xp ?? 0) * 2 + (fx.reputation ?? 0) + (fx.knowledge ?? 0) + good(fx) * 0.2, routine: { night: 'estudar', work: 'dedicado' },
    day: (g) => { if (g.state.vida.on && g.state.day === 7) for (const c of data.courses) if (g.life('course', c.id).ok) break; },
  },
  relacionamentos: {
    score: (fx) => sum(fx.affinity) * 2 + (fx.social ?? 0) + (fx.love ? 10 : 0),
    day: (g) => {
      for (const c of g.contacts().slice(0, 6)) { g.interact(c.id, 'talk'); if (!g.state.pending.length) for (const a of ['flirt', 'ficar', 'namorar']) g.interact(c.id, a); }
      for (const i of [...g.state.invites.inbox]) g.replyInvite(i.id, 'yes');
      if (g.state.vida.on) for (const c of g.contacts()) if (!g.state.pending.length && g.askNews(c.id).ok) memoNews.count += 1;
    },
  },
  /** Mexe em tudo que o Modo Vida abriu: casa, carro, curso, bicho, viagem, investimento e Espia. */
  sonhador: {
    score: (fx) => good(fx) + (fx.happiness ?? 0) + money(fx) * 0.2,
    day: (g) => {
      const s = g.state, { vida } = s;
      if (!vida.on || s.finished) return;
      if (s.day === 4) for (const id of ['casa_propria', 'apartamento', 'casa', 'sozinho']) if (HOMES.indexOf(id) > HOMES.indexOf(g.state.housing) && g.life('move', id).ok) break;
      if (!dealOf(s).reason) g.life('deal');
      if (g.state.bills.filter((b) => !b.paid && b.late).length >= 4) g.life('move', 'pais');
      const spare = g.state.moneyCents > 250000;
      if (s.day === 6 && spare) for (const c of data.courses) if (g.life('course', c.id).ok) break;
      if (Object.values(vida.courses).some((n) => n > 0) && s.day % 3 === 0) g.perform('curso');
      if (s.day === 8 && s.housing !== 'dividir' && spare) for (const i of data.items.filter((x) => x.vehicle)) if (g.life('finance', i.id).ok) break;
      if (s.day === 9 && s.month % 8 === 0) for (const i of s.items) if (g.life('sell', i).ok) break;
      if (s.day === 11 && spare && vida.pets.length < 2) for (const p of PETS) if (g.life('adopt', p.id).ok) break;
      if (s.day === 12 && spare) for (const id of ['poupanca', 'cdb', 'acoes']) g.life('fund', id, 15000);
      if (s.day === 20 && s.month % 5 === 0) g.life('fund', 'cdb', -10000);
      if (s.day % 7 === 0 && spare) for (const t of data.trips) if (!vida.places.includes(t.id) && g.travel(t.id).ok) break;
      const post = vida.news.at(-1); if (post) { g.life('like', post.id); g.life('comment', post.id, 'carinhoso'); }
      const mark = vida.chronicle.at(-1); if (mark) g.life('share', mark.on, mark.text);
    },
  },
  desempregado: {
    score: (fx) => money(fx) + good(fx), routine: { jobs: false, night: 'freela' }, start: (g) => g.resign(),
    day: (g) => { for (const id of g.state.gigs) if (g.doGig(id).ok) break; g.familyHelp(); },
  },
  endividado: {
    score: (fx) => -money(fx), routine: { pay: false, night: 'lazer' },
    day: (g) => {
      const s = g.state;
      if (s.day % 5 === 0) { const i = data.items.find((x) => !s.items.includes(x.id) && !x.old); if (i) g.buy(i.id, 'credit', 10); }
      if (s.day === 2) g.loan(50000);
      if (s.vida.on && !dealOf(s).reason) g.life('deal');
    },
  },
  ignora: { score: (fx) => -Object.values(fx.affinity ?? {}).reduce((t, v) => t + Math.abs(v), 0) - (fx.social ?? 0), day: (g) => { for (const i of [...g.state.invites.inbox]) g.replyInvite(i.id, 'no'); } },
  caotico: {
    score: (fx, i, r) => r(),
    day: (g, r) => { for (let i = 0; i < 4 && !g.state.pending.length; i++) { const list = g.activities().filter((a) => a.ok && !a.act.job && a.act.minutes !== 'sleep'); if (list.length) g.perform(list[Math.floor(r() * list.length)].act.id); } },
  },
};

const fail = (g, text) => { throw new Error(`mês ${g.state.month}, dia ${g.state.day}: ${text}`); };
/** O que nunca pode acontecer, em nenhum dia de nenhuma partida. */
function check(g, memo) {
  const s = g.state;
  if (!Number.isSafeInteger(s.moneyCents) || s.moneyCents < 0) fail(g, `saldo ${s.moneyCents}`);
  for (const [k, v] of Object.entries(s.attrs)) if (!(v >= 0 && v <= 100)) fail(g, `${k} em ${v}`);
  for (const [id, n] of Object.entries(s.npcs)) if (!(n.affinity >= 0 && n.affinity <= 100) || n.history.length > 60) fail(g, `amizade de ${id}`);
  if (s.ledger.filter((l) => l.month === s.month && ['Salário', 'Salário proporcional'].includes(l.desc)).length > 1) fail(g, 'salário em dobro');
  if (new Set(s.salaryMonths).size !== s.salaryMonths.length) fail(g, 'mês de salário repetido');
  if (new Set(s.bills.map((b) => b.id)).size !== s.bills.length) fail(g, 'boleto repetido');
  const now = absoluteDay(s.month, s.day);
  if (now < memo.now) fail(g, 'o tempo voltou');
  memo.now = now;
}
/** Texto de evento não pode ter nome por preencher. Também conta repetição e quem apareceu estando longe. Conversa puxada por quem joga não conta como repetição. */
function checkEvent(g, ev, memo) {
  const now = absoluteDay(g.state.month, g.state.day), text = [ev.title, ev.description, ...ev.options.map((o) => o.text)].join(' ');
  if (/\{|undefined|NaN|\[object/.test(text)) fail(g, `texto quebrado em ${ev.id}: ${text.slice(0, 120)}`);
  memo.total += 1;
  if (!ev.id.startsWith('vd_novidade')) memo.days[ev.id] = [...(memo.days[ev.id] ?? []), now];
  const def = data.events.find((e) => e.id === ev.id), { who } = def ?? {};
  // Prova, chamada do trabalho, convite e capítulo de história têm calendário próprio e não contam como repetição
  if (!def) memo.own += 1;
  if (who && isAway(g.state, who)) memo.away += 1;
}

export function simulate(style, months, seed = 'a') {
  const bot = STYLES[style], rng = { rng: 11 + seed.length + seed.charCodeAt(0) }, r = () => random(rng);
  const g = newGame({ plot: true, mode: 'desafio', seed });
  g.set('routine', { eat: true, pay: true, work: 'normal', night: 'descansar', ...bot.routine });
  const memo = { now: 0, total: 0, days: {}, away: 0, own: 0 }, marks = [];
  bot.start?.(g);
  const t = Date.now();
  const decide = () => {
    for (let i = 0; g.state.pending.length; i++) {
      if (i > 40) fail(g, 'decisões sem fim');
      const ev = g.currentEvent(), list = ev.options.map((o, n) => ({ n, o })).filter(({ o }) => o.ok);
      if (!list.length) fail(g, `sem saída em ${ev.id}`);
      checkEvent(g, ev, memo);
      const best = list.map(({ n, o }) => [n, bot.score(o.preview ?? o.effects ?? {}, n, r)]).sort((a, b) => b[1] - a[1])[0][0];
      const res = g.choose(best);
      if (!res.ok) fail(g, `${ev.id}: ${res.reason}`);
      if (/\{|undefined|NaN/.test(`${res.result} ${res.choice}`)) fail(g, `resposta quebrada em ${ev.id}: ${res.result}`);
    }
  };
  const jobs = () => {
    const list = g.state.market.applications, call = list.find((a) => a.status === 'entrevista'), offer = list.find((a) => a.status === 'proposta');
    if (offer && !g.state.job.active) g.acceptOffer(offer.id);
    if (!call || g.state.shift || !g.interview(call.id).ok) return;
    while (g.state.market.interview) {
      const talk = g.state.market.interview, { options } = data.interviews.find((x) => x.id === talk.questions[talk.index]);
      g.answer(options.reduce((b, o, i) => (o.score > options[b].score ? i : b), 0));
    }
  };
  let guard = 0, seen = 0;
  for (;;) {
    if (++guard > months * 30 * 50) fail(g, 'o dia não anda');
    decide();
    const s = g.state;
    if (s.finished) {
      marks.push(Math.round(patrimonyOf(s, data) / 100));
      if (s.month >= months) break;
      const res = g.continueLife();
      if (!res.ok) fail(g, res.reason);
      if (style !== 'automatico' && g.state.vida.dreams.length < 3) { const d = data.dreams.find((x) => { const v = dreamView(g.state, data, x.id); return !v.active && !v.done; }); if (d) g.life('dream', d.id); }
      continue;
    }
    if (s.summary) g.clearSummary();
    const now = absoluteDay(s.month, s.day);
    if (now !== seen) { seen = now; check(g, memo); jobs(); bot.day?.(g, r); decide(); }
    g.autoDay();
  }
  const s = g.state, text = JSON.stringify(s);
  const back = new SaveSystem(data, { getItem: () => null, setItem() {} }).importText(text);
  if (!back.ok) fail(g, `o save não volta: ${back.reason}`);
  const known = new Set(data.events.map((e) => e.id)), rep = Object.entries(memo.days).filter(([id]) => known.has(id));
  const gaps = rep.flatMap(([, d]) => d.slice(1).map((x, i) => x - d[i])).sort((a, b) => a - b);
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k}:${v}`).join(' ');
  return {
    estilo: style, meses: months, seed, ms: Date.now() - t, patrimonio: marks.filter((_, i) => marks.length < 7 || i % Math.ceil(marks.length / 6) === 0 || i === marks.length - 1), saldo: Math.round(s.moneyCents / 100),
    emprego: s.job.active ? `${s.job.kind} n${s.job.level} R$${s.job.salaryCents / 100}` : '-', eventos: memo.total, distintos: Object.keys(memo.days).length, repetidoMin: gaps[0] ?? null, repetidoMediana: gaps[gaps.length >> 1] ?? null,
    longe: memo.away, historias: s.stories.done.length, estudo: s.vida.degree ? 'formou' : s.vida.credits, moradia: s.housing, amor: s.social.love, tracos: top(s.vida.traits, 4), viagens: s.vida.places.length, bichos: s.vida.pets.length, coisas: s.items.length, novidades: memoNews.count, sonhos: s.vida.doneDreams.map((d) => d.id).join(','),
    kb: Math.round(text.length / 1024), perto: rep.flatMap(([id, d]) => d.slice(1).map((x, i) => [id, x - d[i]])).filter(([, n]) => n < 25).slice(0, 5).map((x) => x.join(':')).join(' '), topo: top(Object.fromEntries(rep.map(([k, v]) => [k, v.length])), 3),
  };
}

if (process.argv[1]?.endsWith('simular-vida.mjs')) {
  const [style = 'todos', months = '3', seed = 'a'] = process.argv.slice(2);
  for (const id of style === 'todos' ? Object.keys(STYLES) : [style]) {
    try { console.log(JSON.stringify(simulate(id, Number(months), seed))); } catch (e) {
      console.log(JSON.stringify({ estilo: id, meses: Number(months), seed, ERRO: e.message, em: e.stack.split('\n').slice(1, 3).join('').slice(0, 200) }));
      process.exitCode = 1;
    }
  }
}
