/** Motor: a única porta de entrada para mudar uma partida. Cada ação é uma transação: ou aplica tudo, ou nada. */
import { absoluteDay, hasBoss, isFlexible, isSelf, isWorkday, paydayOf, shiftPeriods, weekdayOf } from './calendar.js';
import { ATTRIBUTES, clamp, createState, expectedGrade, updateAttributes } from './gameState.js';
import * as eco from './economy.js';
import { applyEffects, count, hasItem, noteMoney, perkSum, resolveEffects } from './effects.js';
import { activityEffects, checkActivity, checkBehavior, listActivities, markActivity, placeOf, markExtra, periodsOf, workEffects } from './activities.js';
import { describeChoices, eventFor, queueEvent, resolveChoice, rollChat, rollEvent } from './events.js';
import * as career from './career.js';
import * as inv from './inventory.js';
import * as invites from './invites.js';
import { interact, invitePreview, npcActions } from './relationships.js';
import * as meeting from './meet.js';
import { cleanPerson, contactsOf, isKnown, originalOf, personOf, pinPar, say } from './people.js';
import { checkAchievements } from './achievements.js';
import { monthRecord, retrospective } from './endings.js';
import { pickObjectives } from './objectives.js';
import { clearExpired, feelProud, moodEffects, moodsOf, nightEffects, noteMoods, periodEffects, sleepLoss, startMood } from './moods.js';
import { random, randomInt } from './rng.js';

const fail = (reason) => ({ ok: false, reason });

export const POSTS = [
  { id: 'look', text: 'Foto do look (espelho do elevador)', effects: { social: 2, happiness: 3 } },
  { id: 'indireta', text: 'Indireta misteriosa às 23h', effects: { social: 3, happiness: 2, stress: 4 } },
  { id: 'gratidao', text: '"Gratidão pelo aprendizado" no perfil profissional', effects: { reputation: 3, happiness: -2 } },
  { id: 'meme', text: 'Meme sobre boleto', effects: { social: 1, happiness: 4, stress: -2 } },
];

export class Game {
  /** @param data conteúdo dos arquivos de /data  @param state partida existente  @param onChange avisado após cada ação */
  constructor(data, state, onChange = () => {}) {
    this.data = data;
    this.state = state;
    this.onChange = onChange;
  }

  static create(data, options, onChange) {
    const state = createState(data, options);
    if (state.mode === 'desafio') state.objectives = pickObjectives(state);
    const game = new Game(data, state, onChange);
    game.#startDay(state);
    return game;
  }

  /** Executa uma mudança em uma cópia e só a confirma se der certo. */
  #transaction(fn, { quiet = false } = {}) {
    const draft = structuredClone(this.state);
    const result = fn(draft) ?? { ok: true };
    if (!result.ok) return result;
    // Preferências e progresso da ajuda são salvos sem mexer em conquistas
    const unlocked = quiet ? [] : checkAchievements(draft);
    if (!quiet) { feelProud(draft, unlocked); noteMoods(draft, this.data); }
    this.state = draft;
    this.onChange(draft, unlocked);
    return { ...result, unlocked };
  }

  // ---------- Consultas
  activities(place) { return listActivities(this.state, this.data, place); }
  retrospective() { return retrospective(this.state); }
  /** O que o personagem sente agora, do mais urgente ao mais leve. */
  moods() { return moodsOf(this.state, this.data); }
  moodEffects(id) { return moodEffects(this.state, this.data, id); }
  person(id) { return personOf(this.state, this.data, id); }
  contacts() { return contactsOf(this.state, this.data); }
  /** Texto pronto para a tela, com os nomes desta partida. */
  say(text) { return say(this.state, this.data, text); }
  npcActions(id) { return npcActions(this.state, this.data, this.person(id)).map((a) => ({ ...a, label: this.say(a.label), reason: this.say(a.reason) })); }
  invitePreview(id) { return invitePreview(this.state, this.data, id); }

  /** Evento aguardando decisão, já com as opções prontas para a tela. */
  currentEvent() {
    const head = this.state.pending[0];
    if (!head) return null;
    const event = head.exam ? examEvent(this.state, this.data) : head.invite ? invites.inviteEvent(this.state, this.data, head) : head.meet ? meeting.meetEvent(this.state, this.data, head) : head.work ? career.promotionEvent(this.state, this.data, head) : eventFor(this.state, this.data.events.find((e) => e.id === head.id));
    return { ...event, title: this.say(event.title), description: this.say(event.description), options: describeChoices(this.state, this.data, event).map((o) => ({ ...o, text: this.say(o.text) })) };
  }

  // ---------- Ações
  /** Opções de comportamento no expediente, com a prévia de cada uma. */
  behaviors() {
    return this.data.jobs.behaviors.map((b) => { const reason = checkBehavior(this.state, this.data, b); return { ...b, ok: !reason, reason, preview: workEffects(this.state, this.data, b.id) }; });
  }

  perform(activityId, options = {}) {
    return this.#transaction((s) => {
      const act = this.data.activities.find((a) => a.id === activityId);
      if (!act) return fail('Atividade inválida.');
      const check = checkActivity(s, this.data, act);
      if (!check.ok) return check;
      const behavior = act.job ? this.data.jobs.behaviors.find((b) => b.id === (options.behavior ?? 'normal')) : null;
      if (act.job && !behavior) return fail('Comportamento inválido.');
      if (behavior) { const reason = checkBehavior(s, this.data, behavior); if (reason) return fail(reason); }
      const fx = activityEffects(s, this.data, act, options);
      if (fx.range) { const [min, max] = fx.range; fx.moneyCents = Math.round((min + random(s) * (max - min)) / 100) * 100; delete fx.range; }
      const periods = periodsOf(s, this.data, act);
      const res = applyEffects(s, this.data, fx, { desc: act.name, category: act.cat ?? 'outros' });
      if (!res.ok) return res;
      markActivity(s, act);
      if (act.usesPortion) { if (s.portions > 0) s.portions -= 1; count(s, 'cooked'); }
      if (act.portions) s.portions += act.portions + (hasItem(s, 'geladeira') ? 2 : 0);
      if (act.tags.includes('estudo')) s.stats.studySessions += 1;
      if (act.restock) s.self.stock += act.restock;
      if (act.stock) s.self.stock -= act.stock;
      let note = null;
      if (act.tags.includes('propria')) { s.stats.workedDays += 1; career.afterSelfWork(s, this.data, res.moneyCents); }
      if (act.job) {
        s.stats.workedDays += 1;
        s.job.streak += 1;
        if (weekdayOf(s.month, s.day) === 5) count(s, 'saturdays');
        if (s.job.shift === 'noturno') { count(s, 'nightWork'); s.sleep = 40; s.workedNight = true; }
        if (behavior.extra) markExtra(s);
        note = career.resolveBehavior(s, this.data, behavior);
        career.checkPromotion(s, this.data);
      }
      if (act.sleep) s.sleep = act.sleep;
      this.#advance(s, periods, act.job, placeOf(s, act));
      return { ok: true, text: act.name, effects: { ...res.applied, moneyCents: res.moneyCents }, paid: res.paid, note };
    });
  }

  choose(index) {
    const res = this.#transaction((s) => {
      const head = s.pending[0];
      // Os textos citam o par de agora, mesmo que a escolha mude quem ele é
      const now = { social: { with: s.social.with } };
      const pin = (t) => pinPar(now, t);
      if (!head) return fail('Não há nada para decidir.');
      let result;
      let title;
      if (head.exam) {
        const exam = this.data.config.exams[s.day];
        title = exam.name;
        result = takeExam(s, exam, index);
        s.pending.shift();
        if (index === 0) this.#advance(s, 1);
      } else if (head.work) {
        const event = career.promotionEvent(s, this.data, head);
        title = event.title;
        result = resolveChoice(s, this.data, event, index);
        if (!result.ok) return result;
        career.applyPromotion(s, this.data, head, index === 0);
        s.pending.shift();
      } else if (head.invite) {
        const event = invites.inviteEvent(s, this.data, head);
        title = event.title;
        result = resolveChoice(s, this.data, event, index);
        if (!result.ok) return result;
        invites.settlePlan(s, event.plan, event.choices[index]);
        s.pending.shift();
      } else if (head.meet) {
        const event = meeting.meetEvent(s, this.data, head);
        title = event.title;
        result = resolveChoice(s, this.data, event, index);
        if (!result.ok) return result;
        if (result.raw.met) meeting.settleMeet(s, result.raw.met);
        s.pending.shift();
      } else {
        const event = eventFor(s, this.data.events.find((e) => e.id === head.id));
        title = event.title;
        result = resolveChoice(s, this.data, event, index);
        if (!result.ok) return result;
        s.pending.shift();
        if (result.raw.match) meeting.matchSomeone(s, this.data);
        career.settleEffects(s, this.data, result.raw);
      }
      title = pin(title); result = { ...result, choice: pin(result.choice), result: pin(result.result) };
      const impact = Math.abs(result.effects.moneyCents ?? 0) / 400 + ATTRIBUTES.reduce((t, k) => t + Math.abs(result.effects[k] ?? 0), 0);
      noteMoney(s, { title, choice: result.choice, cents: result.effects.moneyCents ?? 0, applied: result.effects, saved: result.saved });
      s.stats.decisions.push({ day: s.day, title, choice: result.choice, result: result.result, impact: Math.round(impact) });
      if (result.raw?.periods && s.period <= 2) this.#advance(s, result.raw.periods);
      if (!s.pending.length && s.period > 2 && !s.finished) this.#endDay(s);
      return result;
    });
    return res.ok ? { ...res, choice: this.say(res.choice), result: this.say(res.result) } : res;
  }

  replyChat(chatId, index) {
    const res = this.#transaction((s) => {
      const chat = this.data.chats.find((c) => c.id === chatId);
      const at = s.chat.inbox.findIndex((c) => c.id === chatId);
      const reply = chat?.replies[index];
      if (at < 0 || !reply) return fail('Conversa indisponível.');
      const tags = reply.effects.counters?.roles ? ['social'] : [];
      const res = applyEffects(s, this.data, resolveEffects(s, this.data, reply.effects, tags), { desc: `ZapZap: ${reply.text}`, category: tags.length ? 'lazer' : 'outros' });
      if (!res.ok) return res;
      career.settleEffects(s, this.data, reply.effects);
      s.chat.inbox.splice(at, 1);
      s.chat.done.push(chatId);
      return { ok: true, text: reply.answer, effects: { ...res.applied, moneyCents: res.moneyCents } };
    });
    return res.ok ? { ...res, text: this.say(res.text) } : res;
  }

  /** Desconhecidos do lugar atual, com o motivo de não dar para puxar papo agora. */
  strangers() { return meeting.strangersAt(this.state, this.data, this.state.place).map((person) => { const reason = meeting.meetBlock(this.state, this.data, person.id); return { person, ok: !reason, reason }; }); }
  meet(id) {
    return this.#transaction((s) => {
      const reason = s.finished ? 'O mês acabou.' : s.pending.length ? 'Resolva o que está acontecendo primeiro.' : meeting.meetBlock(s, this.data, id);
      if (reason) return fail(reason);
      meeting.queueMeet(s, id);
      return { ok: true };
    });
  }

  /** Convites que chegam sozinhos: opções, resposta, companhia e desistência. */
  inviteOptions(id) { return invites.inviteOptions(this.state, this.data, id); }
  guestOptions(id) { return invites.guestOptions(this.state, this.data, id); }
  replyInvite(id, key) { return this.#told((s) => invites.replyInvite(s, this.data, id, key)); }
  inviteGuest(id, npc) { return this.#told((s) => invites.inviteGuest(s, this.data, id, npc)); }
  cancelPlan(id) { return this.#told((s) => invites.cancelPlan(s, this.data, id)); }
  #told(fn) { const res = this.#transaction((s) => (s.finished ? fail('O mês acabou.') : s.pending.length ? fail('Resolva o que está acontecendo primeiro.') : fn(s))); return res.ok ? { ...res, text: this.say(res.text) } : res; }

  interact(npcId, action) {
    const res = this.#transaction((s) => {
      if (s.pending.length || s.finished) return fail('Resolva o que está acontecendo primeiro.');
      const r = interact(s, this.data, npcId, action);
      if (r.ok && r.periods) this.#advance(s, r.periods);
      return r;
    });
    return res.ok ? { ...res, text: this.say(res.text) } : res;
  }

  doGig(id) {
    return this.#transaction((s) => {
      const res = career.doGig(s, this.data, id);
      if (res.ok) this.#advance(s, 1);
      return res;
    });
  }

  post(id) {
    return this.#transaction((s) => {
      const post = POSTS.find((p) => p.id === id);
      if (!post) return fail('Publicação inválida.');
      if (s.posted) return fail('Uma publicação por dia. Mantenha o mistério.');
      const double = hasItem(s, 'celular') ? 2 : 1;
      const effects = {};
      for (const [k, v] of Object.entries(post.effects)) effects[k] = v > 0 && k !== 'stress' ? v * double : v;
      s.posted = true;
      count(s, 'posts');
      const likes = randomInt(s, 8, 40 + s.attrs.social * 2) * double;
      s.feed.unshift({ who: s.name, me: true, text: post.text, likes, month: s.month, day: s.day });
      s.feed.length = Math.min(s.feed.length, 15);
      return { ok: true, text: `${likes} curtidas.`, effects: updateAttributes(s, effects) };
    });
  }

  apply(number) { return this.#transaction((s) => career.applyTo(s, number)); }
  interview(id) { return this.#transaction((s) => career.startInterview(s, this.data, id)); }
  answer(index) { return this.#transaction((s) => { const res = career.answerInterview(s, this.data, index); if (res.ok && res.done) this.#advance(s, 1); return res; }); }
  negotiate(id) { return this.#transaction((s) => career.negotiate(s, id)); }
  acceptOffer(id) { return this.#transaction((s) => career.acceptOffer(s, this.data, id)); }
  refuseOffer(id) { return this.#transaction((s) => career.refuseOffer(s, id)); }
  resign() { return this.#transaction((s) => career.resign(s, this.data)); }
  startSelf(kind) { return this.#transaction((s) => career.startSelf(s, this.data, kind)); }
  vacation() { return this.#transaction((s) => career.takeVacation(s)); }
  familyHelp() { return this.#transaction((s) => eco.familyHelp(s, this.data.config)); }
  buy(item, method, installments) {
    return this.#transaction((s) => {
      const res = inv.buyItem(s, this.data, item, method, installments);
      if (res.ok) noteMoney(s, { title: 'Carrinho Cheio', choice: this.data.items.find((i) => i.id === item).name, cents: -res.totalCents, gain: 18 });
      return res;
    });
  }
  returnItem(item) { return this.#transaction((s) => inv.returnItem(s, item)); }
  payBill(id) { return this.#transaction((s) => eco.payBill(s, id)); }
  payDebt(id) { return this.#transaction((s) => eco.payDebt(s, id)); }
  loan(cents) { return this.#transaction((s) => eco.takeLoan(s, cents)); }
  reserve(cents) { return this.#transaction((s) => eco.moveReserve(s, cents)); }
  payAllDue() {
    return this.#transaction((s) => {
      const open = eco.openBills(s);
      const paid = open.filter((b) => eco.payBill(s, b.id).ok);
      return paid.length ? { ok: true, count: paid.length, left: open.length - paid.length } : fail(open.length ? 'O saldo não cobre nenhuma conta aberta.' : 'Não há contas abertas.');
    });
  }
  set(field, value) {
    return this.#transaction((s) => {
      if (field === 'autoPay') s.autoPay = !!value;
      else if (field === 'routine') Object.assign(s.routine, value);
      else if (field === 'tutorialDone') { s.tutorialDone = !!value; s.tutorial = { ...s.tutorial, status: value ? 'concluido' : 'novo' }; }
      else if (field === 'place') s.place = value;
      else return fail('Opção inválida.');
      return { ok: true };
    });
  }
  /** Progresso do tutorial, salvo na partida. Nenhuma regra do jogo depende dele. */
  setTutorial(status, step = 0) {
    return this.#transaction((s) => { s.tutorial = { status, step }; s.tutorialDone ||= status === 'pulado' || status === 'concluido'; }, { quiet: true });
  }
  /** Marca o que o jogador já viu de ajuda: aplicativo aberto, banco conhecido ou dica mostrada. */
  noteHelp({ app, bank, tip }) {
    return this.#transaction((s) => {
      if (app && !s.help.apps.includes(app)) s.help.apps.push(app);
      if (bank) s.help.bank = true;
      if (tip) { s.help.last = absoluteDay(s.month, s.day); s.help.seen[tip] = s.help.last; }
    }, { quiet: true });
  }
  /** Muda nome, tratamento e aparência de alguém. Afinidade, personalidade e histórico ficam como estão. */
  personalize(id, custom) {
    return this.#transaction((s) => {
      const base = originalOf(s, this.data, id);
      if (!base || (base.meet && !isKnown(s, id))) return fail('Personagem desconhecido.');
      const person = cleanPerson(custom, base);
      if (Object.keys(person).length) s.people[id] = person; else delete s.people[id];
      return { ok: true };
    }, { quiet: true });
  }
  setGym(active) {
    return this.#transaction((s) => {
      if (s.gym === active) return fail('Nada mudou.');
      if (active) {
        const cents = Math.round((this.data.config.bills.find((b) => b.id === 'academia').cents * this.data.config.difficulties[s.difficulty].bills) / 100) * 100;
        if (!s.bills.some((b) => b.id === `academia-${s.month}`)) {
          const res = eco.pay(s, cents, { desc: 'Matrícula na academia', category: 'contas' }, this.data.config);
          if (!res.ok) return res;
        }
      }
      s.gym = active;
      return { ok: true };
    });
  }
  clearSummary() { return this.#transaction((s) => { s.summary = null; }); }
  clearNotifications() { return this.#transaction((s) => { s.notifications = []; }); }

  /** Piloto automático: joga a rotina até o fim do dia ou até algo exigir uma decisão. */
  autoDay() {
    const day = this.state.day;
    const log = [];
    for (let guard = 0; guard < 12; guard++) {
      const s = this.state;
      if (s.pending.length || s.finished || s.day !== day || s.summary) break;
      if (s.routine.pay) for (const b of s.bills) if (!b.paid && absoluteDay(b.month, b.day) <= absoluteDay(s.month, s.day) && s.moneyCents >= b.cents) { this.payBill(b.id); log.push(`Pagou: ${b.name}`); }
      const options = new Map(this.activities().map((a) => [a.act.id, a]));
      const can = (id) => options.get(id)?.ok;
      let pick;
      if (s.routine.eat && s.attrs.hunger >= 50 && can('cozinhar')) pick = 'cozinhar';
      else if (can('trabalhar')) pick = 'trabalhar';
      else if (isSelf(s) && s.attrs.energy >= 35 && (pick = selfPlan(s, this.data, can))) { /* decidido */ }
      else {
        const low = s.attrs.energy < 40;
        const night = { estudar: ['aula', 'estudar'], treinar: ['treinar'], lazer: ['serie', 'videogame'], freela: ['freelance'], descansar: [] }[s.routine.night] ?? [];
        const order = s.period === 2 ? (low ? ['dormir'] : [...night, 'dormir']) : low ? ['cochilar', 'nada'] : ['caminhar', 'videogame', 'serie', 'nada'];
        pick = order.find(can) ?? 'nada';
      }
      const res = this.perform(pick, { behavior: this.behaviors().find((b) => b.id === s.routine.work && b.ok && !b.raise)?.id ?? 'normal' });
      if (!res.ok) break;
      log.push(res.text);
    }
    return { ok: log.length > 0, log, reason: log.length ? '' : 'Resolva o que está pendente antes.' };
  }

  /** Vários dias seguidos no automático. Para na primeira decisão ou no fim do mês. */
  autoDays(limit = 30) {
    const log = [];
    for (let i = 0; i < limit; i++) {
      if (this.state.finished || this.state.pending.length) break;
      if (this.state.summary) this.clearSummary();
      const before = absoluteDay(this.state.month, this.state.day);
      const res = this.autoDay();
      log.push(...(res.log ?? []));
      if (!res.ok || absoluteDay(this.state.month, this.state.day) === before) break;
    }
    return { ok: log.length > 0, log, reason: log.length ? '' : 'Resolva o que está pendente antes.' };
  }

  // ---------- Passagem do tempo
  #exam(s) {
    const exam = this.data.config.exams[s.day];
    if (exam && s.study.active && s.period === s.study.period && s.stats.exams[exam.id] === undefined && !s.pending.some((p) => p.exam)) s.pending.push({ exam: true });
  }

  /** Convites que passaram da hora e o combinado que começa agora. */
  #plans(s) {
    if (s.today) s.today.notes.push(...invites.expireInvites(s, this.data));
    const due = s.period <= 2 && invites.duePlan(s);
    if (due) s.pending.push({ invite: due.id });
  }

  #advance(s, periods, worked = false, place = null) {
    if (!periods) return;
    const first = hasBoss(s) && !isFlexible(s.job) ? shiftPeriods(s.job)[0] : -1;
    const diff = this.data.config.difficulties[s.difficulty];
    for (let i = 0; i < periods && s.period <= 2; i++) {
      if (!worked && first === s.period && isWorkday(s, this.data) && !s.limits.day.trabalhar) {
        career.registerAbsence(s, this.data);
        s.today.notes.push('Faltou ao trabalho');
      }
      // O desgaste de fome, estresse, solidão, doença e tristeza vem da tabela das emoções
      updateAttributes(s, { hunger: diff.hunger, ...periodEffects(s) });
      if (i === periods - 1) { rollEvent(s, this.data); if (place) meeting.rollHello(s, this.data, place); }
      s.period += 1;
    }
    this.#exam(s);
    this.#plans(s);
    if (s.period > 2 && !s.pending.length) this.#endDay(s);
  }

  #startDay(s) {
    const { data } = this;
    s.eventsToday = 0;
    s.period = 0;
    s.sleep = null;
    const slept = s.workedNight && !(data.config.exams[s.day] && s.study.period === 0);
    if (slept) s.period = 1;
    s.workedNight = false;
    s.posted = false;
    clearExpired(s);
    s.limits.day = {};
    if (weekdayOf(s.month, s.day) === 0) s.limits.week = {};
    s.today = { attrs: { ...s.attrs }, moneyCents: s.moneyCents, incomeCents: s.stats.incomeCents, spentCents: s.stats.spentCents, notes: [] };
    const notify = (text, app, more = {}) => s.notifications.push({ text, app, day: s.day, ...more });
    s.notifications = [];
    const pool = data.gigs.map((g) => g.id);
    s.gigs = [0, 1, 2].map(() => pool.splice(Math.floor(random(s) * pool.length), 1)[0]);

    // Uma vez ou outra o salário atrasa dois dias
    if (s.day === data.config.salaryDay && hasBoss(s) && s.month > 0 && s.delayedMonth !== s.month && absoluteDay(s.month, s.day) - s.job.startAbs >= 30 && random(s) < data.config.payDelayChance * data.config.difficulties[s.difficulty].pressure) { s.delayedMonth = s.month; queueEvent(s, 'n_atraso', { counts: false }); }
    if (s.day >= paydayOf(s, data) && eco.creditSalary(s)) {
      const p = s.ledger.filter((l) => l.category === 'salario' && l.month === s.month && l.day === s.day).reduce((t, l) => t + l.cents, 0);
      notify(`Salário na conta: ${eco.formatMoney(p)}`, 'banco');
      if (s.bills.some((b) => b.kind === 'fatura' && !b.paid && b.month === s.month && b.day === s.day)) queueEvent(s, 'fin_mesmo_dia', { counts: false });
    }
    career.yearlyPayments(s, data);
    career.processMarket(s, data);
    const family = data.config.difficulties[s.difficulty].familyCents;
    if (s.day === 15 && family) { eco.receive(s, family, 'PIX da família', 'extra'); notify('Sua família mandou uma ajudinha.', 'banco'); }
    for (const text of inv.receiveDeliveries(s, data)) notify(text, 'loja');
    for (const b of s.bills) {
      if (b.paid) continue;
      const { id, label } = eco.billStatus(s, b);
      const yesterday = absoluteDay(s.month, s.day) - 1;
      // Cada boleto avisa uma vez por situação: amanhã, hoje e no primeiro dia de atraso
      if (id === 'hoje' || id === 'amanha') notify(`${label}: ${b.name}`, 'banco', { bill: b.id });
      else if (b.debitFailedOn === yesterday) notify(`Débito automático não passou: ${b.name}. Faltou saldo.`, 'banco', { bill: b.id });
      else if (id === 'atrasada' && absoluteDay(b.month, b.day) === yesterday) notify(`Atrasada: ${b.name}`, 'banco', { bill: b.id });
    }
    const exam = data.config.exams[s.day] ?? data.config.exams[s.day + 1];
    if (exam && s.study.active) notify(`${exam.name} é ${data.config.exams[s.day] ? 'hoje' : 'amanhã'}.`, 'faculdade');
    const now = absoluteDay(s.month, s.day);
    for (const item of s.scheduled.filter((x) => x.on <= now)) queueEvent(s, item.event, { counts: false });
    s.scheduled = s.scheduled.filter((x) => x.on > now);
    for (const [id, bad] of [['burnout', s.attrs.stress >= 100], ['hospital', s.attrs.health <= 10]])
      if (bad && (s.eventDays[id] === undefined || now - s.eventDays[id] >= 6)) queueEvent(s, id, { counts: false });
    const chat = rollChat(s, data);
    if (chat) notify('Mensagem nova no ZapZap', 'zap');
    const invite = invites.rollInvite(s, data);
    if (invite) notify(`Convite no ZapZap: ${invites.inviteOf(data, invite.id).title}`, 'zap', { invite: invite.id });
    for (const p of s.invites.plans) if (p.on === now) notify(`Hoje tem: ${invites.inviteTitle(data, p)}`, 'zap');
    if (slept) notify('Você trabalhou à noite e dormiu a manhã toda.', 'calendario');
    this.#exam(s);
    this.#plans(s);
    if (random(s) < 0.6) s.feed.unshift(feedPost(s, data));
    s.feed.length = Math.min(s.feed.length, 15);
  }

  #endDay(s) {
    const { data } = this;
    const { config } = data;
    const home = config.housing[s.housing].perks;
    const notes = s.today.notes;
    if (s.autoPay) for (const b of eco.openBills(s)) {
      if (absoluteDay(b.month, b.day) > absoluteDay(s.month, s.day)) continue;
      if (eco.payBill(s, b.id).ok) notes.push(`Débito automático: ${b.name}`);
      else if (b.debitFailedOn === undefined) { b.debitFailedOn = absoluteDay(s.month, s.day); notes.push(`Débito automático não passou: ${b.name} (faltou saldo)`); }
    }
    if (s.day === config.closingDay) { const bill = eco.closeInvoice(s, config); if (bill) notes.push(`Fatura fechada em ${eco.formatMoney(bill.cents)}`); }
    for (const b of eco.processOverdue(s)) { notes.push(`Conta atrasada: ${b.name} (+10% de multa)`); updateAttributes(s, { stress: 5 }); noteMoney(s, { title: `Multa: ${b.name}`, choice: 'Deixou vencer', cents: b.baseCents - b.cents, gain: -8 }); }

    if (hasBoss(s) && isFlexible(s.job) && isWorkday(s, data) && !s.limits.day.trabalhar) { career.registerAbsence(s, data); notes.push('O dia acabou e você não trabalhou'); }
    career.dailyJob(s, data, !!s.limits.day.trabalhar);
    // Quem entra às 6h acorda às 5h
    const early = hasBoss(s) && s.job.shift === 'matutino' && s.day < config.days && isWorkday(s, data, s.day + 1);
    // Sono, itens da casa e desgaste natural
    let sleep = (s.sleep ?? 48) + config.difficulties[s.difficulty].sleep + perkSum(s, data, 'sleepBonus') + (home.sleepBonus ?? 0);
    if (early) sleep -= 9;
    const lost = sleepLoss(s);
    sleep += lost;
    if (s.personality === 'caseiro') sleep = Math.round(sleep * 1.2);
    const leisure = s.limits.day.lazer;
    const rested = (s.sleep ?? 0) >= 60 && !lost && sleep >= 58;
    const night = nightEffects(s, data);
    updateAttributes(s, {
      energy: Math.max(5, sleep), hunger: 7 - (home.lunchHome ?? 0), health: -2 + perkSum(s, data, 'sleepHealth'),
      stress: -4 + perkSum(s, data, 'dailyStress') + (home.dailyStress ?? 0) + (night.stress ?? 0),
      happiness: (leisure ? -2 : s.personality === 'economico' ? -7 : -5) + perkSum(s, data, 'dailyHappiness') + (night.happiness ?? 0),
      social: -3 + (home.dailySocial ?? 0),
    });
    career.checkFiring(s, data);

    const [felt] = moodsOf(s, data);
    s.stats.moodDays[felt.id] = (s.stats.moodDays[felt.id] ?? 0) + 1;
    s.history.push({ day: s.day, balance: s.moneyCents + s.reserveCents, attrs: { ...s.attrs } });
    const attrs = {};
    for (const k of ATTRIBUTES) attrs[k] = s.attrs[k] - s.today.attrs[k];
    s.summary = { month: s.month, day: s.day, incomeCents: s.stats.incomeCents - s.today.incomeCents, spentCents: s.stats.spentCents - s.today.spentCents, balanceCents: s.moneyCents, attrs, notes: [...notes] };
    if (s.day >= config.days) { s.finished = true; s.period = 0; s.pending = []; s.months.push(monthRecord(s, career.jobTitle(s, data))); return; }
    s.day += 1;
    this.#startDay(s);
    if (rested) startMood(s, 'descansado');
  }
}

/** Plano do automático para quem trabalha por conta própria. */
function selfPlan(s, data, can) {
  const { activity } = data.jobs.kinds[s.job.kind];
  if (can('repor') && s.self.stock === 0 && s.moneyCents > 40000) return 'repor';
  if (s.self.clients < 45 && can('divulgar')) return 'divulgar';
  return s.period < 2 && can(activity) ? activity : null;
}

function feedPost(s, data) {
  const lines = ['"Sextou" (é terça)', 'Foto do almoço com filtro de cinema', '"Alguém sabe por que a rua está fechada?"', 'Bom dia para quem dormiu 4 horas', 'Vendo bicicleta. Motivo: subida.', '"Procura-se: minha paciência"', 'Print de uma conversa que ninguém pediu', 'Selfie na academia (foi só pela selfie)'];
  const people = data.npcs.filter((n) => n.id !== 'chefe' && isKnown(s, n.id));
  return { who: `{${people[Math.floor(random(s) * people.length)].id}}`, text: lines[Math.floor(random(s) * lines.length)], likes: randomInt(s, 3, 90), month: s.month, day: s.day };
}

function examEvent(state, data) {
  const exam = data.config.exams[state.day];
  const team = exam.id === 'pi';
  return {
    id: exam.id, title: exam.name, category: 'faculdade', tone: 'neutral',
    description: team ? 'Slides abertos, garganta seca e {kaue:o} perguntando qual é a parte dele.' : 'O professor disse "é tranquila". Ninguém respirou desde então.',
    choices: [
      { text: team ? 'Apresentar o projeto' : 'Fazer a prova', risk: true, outcomes: [{ weight: 1, effects: {} }] },
      { text: 'Faltar e ficar com zero', effects: { stress: 6, happiness: -6 } },
    ],
  };
}

function takeExam(state, exam, index) {
  if (index !== 0) {
    state.stats.exams[exam.id] = 0;
    return { ok: true, choice: 'Faltou', result: 'Você ficou com zero e com a consciência pesada.', effects: updateAttributes(state, { stress: 6, happiness: -6 }) };
  }
  const grade = Math.round(clamp(expectedGrade(state, exam.id) + (random(state) * 2.4 - 1.2), 0, 10) * 10) / 10;
  state.stats.exams[exam.id] = grade;
  const passed = grade >= 6;
  if (passed) startMood(state, 'realizado');
  const effects = updateAttributes(state, passed ? { happiness: 14, stress: -8, energy: -10, knowledge: 3 } : { happiness: -10, stress: 8, energy: -10 });
  return { ok: true, choice: 'Encarou', grade, result: `Nota ${grade.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}. ${passed ? 'Passou! Pode postar.' : 'Não deu desta vez. O café da cantina consola.'}`, effects };
}

