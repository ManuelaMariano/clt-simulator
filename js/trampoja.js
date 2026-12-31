/** TrampoJá: emprego atual, vagas, processos seletivos, propostas e bicos. */
import { durationText } from './time.js';
import { el, button, effectChips } from './dom.js';
import { formatMoney } from './economy.js';
import { absoluteDay, hasBoss, isSelf } from './calendar.js';
import { JOB_STATS, jobPressure } from './gameState.js';
import { companyOf } from './company.js';
import { SELF_XP, checkGig, describeJob, gigEffects, interviewChance, jobTitle, promotionNeeds, rankName, severanceCents, tenureDays, vacationReady } from './career.js';

const TABS = [['emprego', 'Emprego'], ['vagas', 'Vagas'], ['processos', 'Respostas'], ['bicos', 'Bicos']];
const STATUS = { enviada: 'Currículo em análise', entrevista: 'Entrevista marcada', resultado: 'Aguardando resultado', proposta: 'Proposta recebida!', recusada: 'Não foi desta vez', expirada: 'Prazo encerrado', aceita: 'Você aceitou' };
const label = (n) => `Oportunidade nº ${String(n).padStart(3, '0')}`;
const chanceText = (c) => (c >= 0.75 ? 'alta' : c >= 0.45 ? 'média' : 'baixa');

export const marketBadge = (s) => s.market.applications.filter((a) => ['entrevista', 'proposta'].includes(a.status)).length;

function benefitsText(job, data) {
  const list = Object.entries(job.benefits).map(([id, v]) => `${data.jobs.benefits[id].name}${v === true ? '' : ` de ${formatMoney(v)}`}`);
  return list.length ? list.join(', ') : 'Sem benefícios';
}

/** Compara com o emprego atual, em palavras. */
function compare(s, job) {
  if (!hasBoss(s)) return null;
  const d = job.salaryCents - s.job.salaryCents;
  return el('small', { class: d >= 0 ? 'pos' : 'neg' }, d === 0 ? 'Mesmo salário do atual' : `${formatMoney(Math.abs(d))} ${d > 0 ? 'a mais' : 'a menos'} que o atual`);
}

const jobLines = (job, data) => [el('small', {}, describeJob(job, data)), el('small', {}, benefitsText(job, data)), el('small', {}, `Ambiente: ${data.jobs.environments[job.env].toLowerCase()} · Crescimento: ${data.jobs.growth[job.growth].toLowerCase()} · Pressão: ${Math.round(jobPressure(job, data) * 100)}%`)];

export function renderTrampoJa(phone) {
  const { s, ui, data } = phone;
  const g = ui.game;
  const tab = phone.view?.tab ?? (marketBadge(s) ? 'processos' : 'emprego');
  const filter = phone.view?.filter ?? { min: 0, scale: '' };
  const show = (next) => { phone.view = { tab, filter, ...next }; ui.renderPhone(); };
  const nav = el('div', { class: 'tabs', role: 'tablist' }, TABS.map(([id, t]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === id), onClick: () => show({ tab: id }) }, t, id === 'processos' && marketBadge(s) ? el('b', { class: 'badge' }, marketBadge(s)) : null)));
  return [nav, { emprego, vagas, processos, bicos }[tab]()];

  function bar(name, value, bad = false) { return el('div', { class: `ind ${bad ? (value >= 70 ? 'alert' : '') : value <= 25 ? 'alert' : ''}` }, el('span', {}, name), el('b', {}, String(value)), el('div', { class: `bar ${bad ? 'inv' : ''}` }, el('i', { style: `width:${value}%` }))); }

  function emprego() {
    if (!s.job.active) return [phone.row(jobTitle(s, data), 'Você pode ter bicos, freelas e ajuda da família enquanto procura.', null), button('Ver vagas', () => show({ tab: 'vagas' }), { cls: 'wide primary' }), selfOptions()];
    if (isSelf(s)) {
      const next = SELF_XP[s.self.level + 1];
      return [phone.row(jobTitle(s, data), `Fase ${s.self.level + 1} de 5: ${rankName(s, data)}`, null), bar('Clientela', s.self.clients), s.job.kind === 'empreendedor' ? phone.row('Estoque', 'Dias de porta aberta', el('b', {}, String(s.self.stock))) : null,
        phone.row('Ganho por conta própria', 'Desde o começo', el('b', {}, formatMoney(s.self.earnedCents))), phone.row('Dias nesta vida', '', el('b', {}, String(tenureDays(s)))),
        next === undefined ? el('p', { class: 'muted' }, 'Você chegou ao topo da sua trilha.') : el('p', { class: 'muted' }, `Próxima fase: ${next + (s.self.baseXp ?? 0)} de experiência (você tem ${s.xp}) e ${40 + s.self.level * 5} de clientela.`),
        selfOptions(), phone.act('Encerrar as atividades', () => g.resign(), { cls: 'small wide danger', confirm: 'Você fica sem trabalho até conseguir outro. Continuar?', showText: true })];
    }
    const needs = promotionNeeds(s, data);
    return [phone.row(jobTitle(s, data), `${formatMoney(s.job.salaryCents)} por mês · ${tenureDays(s)} dias de casa`, null), s.vida.on ? phone.row(companyOf(s.job).name, companyOf(s.job).text, null) : null, el('div', { class: 'block' }, jobLines(s.job, data)), s.job.benefitsCut ? el('p', { class: 'neg' }, 'Bônus, comissão e lucros suspensos por advertência.') : null,
      el('h3', {}, 'Indicadores'), Object.entries(JOB_STATS).map(([k, name]) => bar(name, s.job[k], k === 'burnout')), bar('Relação com o chefe', s.npcs.chefe.affinity),
      phone.row('Experiência', '', el('b', {}, String(s.xp))), phone.row('Advertências', s.job.warnings >= 3 ? 'Mais uma e é demissão' : 'Na quarta, é demissão', el('b', { class: s.job.warnings ? 'neg' : '' }, String(s.job.warnings))), phone.row('Faltas', '', el('b', {}, String(s.job.absences))),
      el('h3', {}, 'Próxima promoção'), el('ul', { class: 'plain checks' }, needs.map((n) => el('li', { class: n.ok ? 'pos' : '' }, `${n.ok ? '✓' : '○'} ${n.text}`))),
      s.job.vacation ? el('p', { class: 'pos' }, 'Suas férias estão marcadas. Aproveite!') : vacationReady(s) ? phone.act('Tirar férias de 10 dias', () => g.vacation(), { cls: 'wide primary', showText: true }) : el('p', { class: 'muted' }, 'As férias chegam a cada 12 meses de casa.'),
      phone.act('Pedir demissão', () => g.resign(), { cls: 'small wide danger', confirm: `Você sai com ${formatMoney(Math.round(s.job.salaryCents * 0.12))}. Se fosse demitido(a), seriam ${formatMoney(severanceCents(s))}. Valores fictícios. Sair mesmo?`, showText: true })];
  }

  function selfOptions() {
    return [el('h3', {}, 'Trabalhar por conta própria'), ['freelancer', 'autonomo', 'empreendedor'].filter((k) => !(s.job.active && s.job.kind === k)).map((k) => el('div', { class: 'block' }, el('strong', {}, data.jobs.kinds[k].name), el('small', {}, `${data.jobs.kinds[k].desc}${k === 'empreendedor' ? ' Abrir custa R$ 1.000 à vista.' : ''}`), phone.act('Começar', () => g.startSelf(k), { confirm: `Começar como ${data.jobs.kinds[k].name.toLowerCase()}?`, showText: true })))];
  }

  function vagas() {
    const list = s.market.vacancies.filter((v) => v.job.salaryCents >= filter.min && (!filter.scale || v.job.scale === filter.scale));
    const pick = (name, key, options) => el('label', { class: 'field' }, name, el('select', { onChange: (e) => show({ filter: { ...filter, [key]: key === 'min' ? Number(e.target.value) : e.target.value } }) }, options.map(([v, t]) => el('option', { value: v, selected: String(filter[key]) === String(v) }, t))));
    return [el('div', { class: 'pair filters' }, pick('Salário a partir de', 'min', [[0, 'Qualquer'], ...[150000, 200000, 300000, 500000].map((c) => [c, formatMoney(c)])]), pick('Escala', 'scale', [['', 'Todas'], ...['5x2', '5x2alt', '6x1', '12x36', 'meio', 'flex'].map((k) => [k, data.jobs.scales[k].short])])),
      el('p', { class: 'muted' }, 'As vagas mudam toda segunda-feira. As respostas levam de 1 a 3 dias.'),
      list.length ? list.map((v) => el('div', { class: 'block vacancy' }, el('strong', {}, label(v.number)), el('b', { class: 'price' }, formatMoney(v.job.salaryCents)), compare(s, v.job), jobLines(v.job, data),
        el('small', {}, 'Exige ', el('span', { class: s.attrs.knowledge >= v.minKnowledge ? 'pos' : 'neg' }, `conhecimento ${v.minKnowledge}`), ' e ', el('span', { class: s.xp >= v.minXp ? 'pos' : 'neg' }, `experiência ${v.minXp}`), `. Chance de entrevista: ${chanceText(interviewChance(s, v))}.`),
        phone.act('Candidatar-se', () => g.apply(v.number), { showText: true }))) : el('p', { class: 'muted center' }, 'Nenhuma vaga com esses filtros.')];
  }

  function processos() {
    const today = absoluteDay(s.month, s.day);
    const list = [...s.market.applications].reverse();
    if (!list.length) return [el('p', { class: 'muted center' }, 'Nenhum processo aberto. Candidate-se na aba Vagas.')];
    return list.map((a) => {
      const left = a.until - today;
      const actions = a.status === 'entrevista' ? [phone.act('Fazer a entrevista (1 h 30 min)', () => g.interview(a.id), { cls: 'wide primary', quiet: true, skipsWork: true, ok: s.attrs.energy >= 10, reason: 'Você precisa de energia para isso.' })]
        : a.status === 'proposta' ? [compare(s, a.vacancy.job), jobLines(a.vacancy.job, data),
          phone.act('Aceitar', () => g.acceptOffer(a.id), { cls: 'wide primary', confirm: `${s.job.active ? 'Você deixa o trabalho atual. ' : ''}Começar amanhã por ${formatMoney(a.vacancy.job.salaryCents)}?`, showText: true, sfx: 'achievement' }),
          el('div', { class: 'pair' }, phone.act('Negociar', () => g.negotiate(a.id), { ok: !a.negotiated, reason: 'Já negociou.', confirm: 'Pode render de 5% a 12% a mais. Se der errado, há risco de desistirem de você.', showText: true }), phone.act('Recusar', () => g.refuseOffer(a.id), { cls: 'small ghost', showText: true }))] : [];
      return el('div', { class: 'block' }, el('strong', {}, `${label(a.vacancy.number)} · ${formatMoney(a.vacancy.job.salaryCents)}`), el('span', { class: ['entrevista', 'proposta', 'aceita'].includes(a.status) ? 'pos' : '' }, STATUS[a.status]), ['entrevista', 'proposta'].includes(a.status) ? el('small', {}, left > 0 ? `Vale por mais ${left} dia(s)` : 'Último dia!') : null, actions);
    });
  }

  function bicos() {
    return [el('p', { class: 'muted' }, s.job.active ? `Um por dia. Bicos, freelas e horas extras somam no máximo ${data.config.extrasPerWeek} por semana.` : `Um por dia, até ${data.config.extrasUnemployed} por semana. Sem emprego, você recebe 20% a mais.`),
      s.gigs.map((id) => { const gig = data.gigs.find((x) => x.id === id); const reason = checkGig(s, data, gig); return el('div', { class: 'block' }, el('strong', {}, gig.name), effectChips(gigEffects(s, data, gig)), phone.act(`Topar (${durationText(gig.minutes)})`, () => g.doGig(id), { ok: !reason, reason, sfx: 'money', skipsWork: gig.minutes })); })];
  }
}
