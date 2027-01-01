/** Motor: a única porta de entrada para mudar uma partida. Cada ação é uma transação: ou aplica tudo, ou nada. */
import { routinesFor, runRoutine } from './quickRoutines.js';
import { LOOKS } from './look.js';
import { CLASS_MINUTES, CLASS_START, absoluteDay, examOn, hasBoss, isFlexible, isSelf, isWorkday, paydayOf, weekdayOf } from './calendar.js';
import { LAST_START, PASS_OUT, hhmm, marksBetween, setClock, wearBetween } from './time.js';
import { alarmOf, commitmentsOf, debtLoss, nextCommitment, nextDebt, openAt, sleepEnergy, sleepPlan, travelMinutes } from './routine.js';
import * as duty from './shift.js';
import { startDuty } from './duty.js';
import { ATTRIBUTES, clamp, createState, expectedGrade, updateAttributes } from './gameState.js';
import * as eco from './economy.js';
import { applyEffects, count, hasItem, noteMoney, perkSum, resolveEffects } from './effects.js';
import { activityEffects, checkActivity, checkBehavior, listActivities, describeActivity, markActivity, markExtra, placeOf, timingOf, workEffects } from './activities.js';
import { castWho, describeChoices, eventFor, meetsConditions, missesSomeone, queueEvent, resolveChoice, rollChat, rollEvent } from './events.js';
import * as career from './career.js';
import * as inv from './inventory.js';
import * as invites from './invites.js';
import { interact, invitePreview, npcActions } from './relationships.js';
import * as meeting from './meet.js';
import { faceActions, faceToFace } from './talk.js';
import { nextSeen, presentAt } from './presence.js';
import { freshNews, newsEvent, tellNews } from './npcLife.js';
import { cleanPerson, contactsOf, isKnown, originalOf, personOf, pinPar, say, settleFamily } from './people.js';
import { checkAchievements } from './achievements.js';
import { monthRecord, retrospective } from './endings.js';
import { pickObjectives } from './objectives.js';
import { clearExpired, feelProud, moodEffects, moodsOf, nightEffects, noteMoods, sleepLoss, startMood, strainEffects, STRAIN_STEP } from './moods.js';
import { random, randomInt } from './rng.js';
import { remember } from './memory.js';
import { dueStory, noteShown, openStories, planStories, settleStory, storyEvent, storyLog } from './stories.js';
import { contextOf, peopleIn, relationOf } from './who.js';
import { dailyMissions, checkMissions, closeMissions, missionsOf } from './missions.js';
import { advise } from './advisor.js';
import { opensOn, phaseOf } from './progress.js';
import { birthdaysToday, chronicle, closeDay, closeMonth, dateEvent, dayBase, nextMonth, noteOut, settleChoice } from './vida.js';
import { attendCourse } from './study.js';
import { becauseOf, ripen } from './later.js';
import { noteEvent } from './director.js';
import { festivalsIn } from './seasons.js';
import * as life from './lifeActions.js';

/** Minutos em que a fome da dificuldade é cobrada inteira. */
const HUNGER_MINUTES = 320;
/** Quanto antes a prova chama, e quanto dá para se atrasar. */
const EXAM_EARLY = 30, EXAM_LATE = 30;
/** Quem chega atrasado faz só o que sobrou da jornada. */
const wholeShare = (s, time) => { const all = duty.workMinutes(s.job); return Math.min(1, Math.max(0.1, (all - Math.max(0, time.late)) / all)); };
const fail = (reason) => ({ ok: false, reason });

/**
 * Cópia de trabalho da partida. O extrato e o histórico só crescem e nunca são editados depois de escritos,
 * então basta copiar a lista: clonar cada linha antiga a cada ação deixava o fim do mês lento no celular.
 */
function draftOf(state) {
  const { ledger, history } = state;
  const copy = structuredClone({ ...state, ledger: [], history: [] });
  copy.ledger = [...ledger];
  copy.history = [...history];
  return copy;
}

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
    state.stories = planStories(state, data);
    const game = new Game(data, state, onChange);
    game.#startDay(state);
    return game;
  }

  /** Executa uma mudança em uma cópia e só a confirma se der certo. */
  #transaction(fn, { quiet = false } = {}) {
    const draft = draftOf(this.state);
    const result = fn(draft) ?? { ok: true };
    if (!result.ok) return result;
    const missions = quiet ? [] : checkMissions(draft, this.data, this.state.day === draft.day);
    const dreams = quiet ? [] : life.settleDreams(draft, this.data);
    // Preferências e progresso da ajuda são salvos sem mexer em conquistas
    const unlocked = quiet ? [] : checkAchievements(draft);
    for (const id of unlocked) chronicle(draft, `Conquista: ${this.data.achievements.find((a) => a.id === id).name}`, { kind: 'conquista' });
    if (!quiet) { feelProud(draft, unlocked); noteMoods(draft, this.data); }
    this.state = draft;
    this.onChange(draft, unlocked);
    return { ...result, unlocked, missions, dreams };
  }

  // ---------- Consultas
  /** Uma atividade com horário, duração, efeito e o que ela atropelaria. `minutes` é a duração escolhida. */
  describe(id, minutes) { const act = this.data.activities.find((a) => a.id === id); return act ? describeActivity(this.state, this.data, act, minutes) : null; }
  agenda() { return commitmentsOf(this.state, this.data); }
  nextUp() { return nextCommitment(this.state, this.data); }
  /** Missões de hoje com o andamento, histórias do mês e a semana em que a partida está. */
  /** A ficha de alguém: quem é, o que faz, do que gosta, com quem fala e o que vocês viveram. */
  about(id) { return contextOf(this.state, this.data, id); }
  missions() { return missionsOf(this.state, this.data).map((m) => ({ ...m, title: this.say(m.title), text: this.say(m.text) })); }
  stories() { const tell = (x) => ({ ...x, title: this.say(x.title), hook: this.say(x.hook), ...(x.ending ? { ending: { ...x.ending, title: this.say(x.ending.title), text: this.say(x.ending.text) } } : {}) }); const log = storyLog(this.state, this.data); return { open: log.open.map(tell), done: log.done.map(tell) }; }
  phase() { return phaseOf(this.state.day); }
  /** Até três sugestões para agora, da mais urgente para a mais leve. */
  advice() { return advise(this).map((a) => ({ ...a, title: this.say(a.title), why: this.say(a.why) })); }
  shift() { return duty.shiftView(this.state, this.data); }
  travelTo(place) { return travelMinutes(this.state, this.data, this.state.place, place); }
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
    const event = head.story ? storyEvent(this.state, this.data, head) : head.duty ? duty.dutyEvent(this.state, this.data) : head.exam ? examEvent(this.state, this.data) : head.invite ? invites.inviteEvent(this.state, this.data, head) : head.meet ? meeting.meetEvent(this.state, this.data, head) : head.work ? career.promotionEvent(this.state, this.data, head) 
      : tellNews(this.state, castWho(eventFor(this.state, this.data.events.find((e) => e.id === head.id), this.data), head.who), head.who);
    // Uma consequência diz de onde veio
    if (head.later) { const item = this.state.vida.later.find((x) => x.id === head.later); if (item) event.why = becauseOf(this.state, item); }
    return { ...event, people: peopleIn(this.state, event).map((id) => ({ id, name: this.person(id).name, look: this.person(id).look, relation: relationOf(this.state, this.data, id) })), title: this.say(event.title), why: this.say(event.why), chapter: this.say(event.chapter), description: this.say(event.description), options: describeChoices(this.state, this.data, event).map((o) => ({ ...o, text: this.say(o.text) })) };
  }

  // ---------- Ações
  /** Opções de comportamento no expediente, com a prévia de cada uma. */
  behaviors() {
    return this.data.jobs.behaviors.map((b) => { const reason = checkBehavior(this.state, this.data, b); return { ...b, ok: !reason, reason, preview: workEffects(this.state, this.data, b.id, this.#share()) }; });
  }

  /** Parte da jornada que o próximo passo cobre. Fora do expediente, é a jornada inteira. */
  #share() {
    const view = duty.shiftView(this.state, this.data);
    if (view) return { share: view.share, lunch: false };
    const act = this.data.activities.find((a) => a.job);
    const time = timingOf(this.state, this.data, act);
    return { share: wholeShare(this.state, time) };
  }

  /**
   * Faz uma atividade. `minutes` escolhe a duração, e `behavior`, o ritmo do expediente inteiro.
   * O caminho até o lugar entra na conta do tempo.
   */
  perform(activityId, options = {}) {
    return this.#transaction((s) => {
      const act = this.data.activities.find((a) => a.id === activityId);
      if (!act) return fail('Atividade inválida.');
      const check = checkActivity(s, this.data, act, options.minutes);
      if (!check.ok) return check;
      const time = timingOf(s, this.data, act, options.minutes);
      if (act.minutes === 'sleep') { const plan = sleepPlan(s, this.data); const { day } = s; this.#endDay(s); return { ok: true, text: act.name, effects: { moneyCents: 0 }, slept: plan.minutes, day }; }
      const behavior = act.job ? this.data.jobs.behaviors.find((b) => b.id === (options.behavior ?? 'normal')) : null;
      if (act.job && !behavior) return fail('Comportamento inválido.');
      if (behavior) { const reason = checkBehavior(s, this.data, behavior); if (reason) return fail(reason); }
      const fx = act.job ? workEffects(s, this.data, behavior.id, { share: wholeShare(s, time) }) : activityEffects(s, this.data, act, options);
      if (fx.range) { const [min, max] = fx.range; fx.moneyCents = Math.round((min + random(s) * (max - min)) / 100) * 100; delete fx.range; }
      const res = applyEffects(s, this.data, fx, { desc: act.name, category: act.cat ?? 'outros' });
      if (!res.ok) return res;
      markActivity(s, act, time.minutes);
      if (act.usesPortion) { if (s.portions > 0) s.portions -= 1; count(s, 'cooked'); }
      if (act.course) { const course = attendCourse(s, this.data); if (course) { startMood(s, 'orgulhoso'); s.today.notes.push(`Curso concluído: ${course.name}`); chronicle(s, `Curso concluído: ${course.name}.`, { big: true }); } }
      if (act.id === 'mercado' && s.vida.subs.includes('mercado')) s.portions += 1;
      if (act.portions) s.portions += act.portions + (hasItem(s, 'geladeira') ? 2 : 0);
      if (act.tags.includes('estudo')) s.stats.studySessions += 1;
      if (act.tags.includes('estudo')) count(s, 'studyMinutes', time.minutes);
      if (act.restock) s.self.stock += act.restock;
      if (act.stock) s.self.stock -= act.stock;
      let note = null;
      if (act.tags.includes('propria')) { s.stats.workedDays += 1; career.afterSelfWork(s, this.data, res.moneyCents); }
      if (act.mal) s.sleep = Math.min(s.sleep ?? 0, act.mal);
      s.place = placeOf(s, act);
      const lateNote = act.job ? duty.chargeLate(s, this.data, time.late) : null;
      if (act.job) duty.openShift(s, time);
      this.#advance(s, time.end - s.minute, { place: s.place });
      if (act.job) { note = this.#closeShift(s, [behavior, 1]) ?? lateNote; this.#clock(s); }
      return { ok: true, text: act.name, effects: { ...res.applied, moneyCents: res.moneyCents }, paid: res.paid, note, minutes: time.minutes, travel: time.travel };
    });
  }

  // ---------- Expediente em partes
  /** Vai até o trabalho e bate o ponto. Daqui em diante, `work`, `takeBreak` e `lunch` gastam o expediente. */
  clockIn() {
    return this.#transaction((s) => {
      const act = this.data.activities.find((a) => a.job);
      const check = checkActivity(s, this.data, act);
      if (!check.ok) return check;
      const time = timingOf(s, this.data, act);
      const note = duty.chargeLate(s, this.data, time.late);
      markActivity(s, act);
      s.place = placeOf(s, act);
      duty.openShift(s, time);
      this.#advance(s, time.start - s.minute, { roll: false });
      return { ok: true, text: 'Você bateu o ponto.', effects: {}, note };
    });
  }
  /** Trabalha até o almoço ou até o fim, no ritmo escolhido. */
  work(behaviorId = 'normal') {
    return this.#transaction((s) => {
      if (!s.shift) return fail('Você não está no expediente.');
      if (s.pending.length) return fail('Resolva o que está acontecendo primeiro.');
      const behavior = this.data.jobs.behaviors.find((b) => b.id === behaviorId);
      if (!behavior) return fail('Comportamento inválido.');
      const reason = checkBehavior(s, this.data, behavior);
      if (reason) return fail(reason);
      const res = duty.shiftWork(s, this.data, behavior);
      if (!res.ok) return res;
      this.#advance(s, res.minutes);
      const note = s.minute >= s.shift.to ? this.#closeShift(s, [behavior, res.share]) : this.#behave(s, behavior, res.share);
      if (!s.shift) this.#clock(s);
      return { ...res, note, done: !s.shift };
    });
  }
  takeBreak(id) { return this.#onShift((s) => duty.shiftBreak(s, this.data, id)); }
  lunch(id) { return this.#onShift((s) => duty.shiftLunch(s, this.data, id)); }
  #onShift(fn) {
    return this.#transaction((s) => {
      if (!s.shift) return fail('Você não está no expediente.');
      if (s.pending.length) return fail('Resolva o que está acontecendo primeiro.');
      const res = fn(s);
      if (!res.ok) return res;
      this.#advance(s, res.minutes);
      if (s.shift && s.minute >= s.shift.to) { const note = this.#closeShift(s); this.#clock(s); return { ...res, note, done: true }; }
      return res;
    });
  }
  /** Risco do ritmo escolhido, proporcional à parte da jornada. */
  #behave(s, behavior, share = 1) {
    if (behavior.id === 'fofoca') s.limits.day.fofoca = 1;
    if (behavior.extra) { markExtra(s); remember(s, { key: 'extra', who: 'chefe', text: 'você ficou até mais tarde para ajudar a equipe' }); }
    return career.resolveBehavior(s, this.data, behavior, share);
  }
  /** Fim do expediente: conta o dia trabalhado, o risco do último ritmo e a promoção. */
  #closeShift(s, behaved = null) {
    s.shift = null;
    s.duty.ask = null;
    if (!hasBoss(s)) return null;
    s.stats.workedDays += 1;
    s.job.streak += 1;
    if (weekdayOf(s.month, s.day) === 5) count(s, 'saturdays');
    if (s.job.shift === 'noturno') count(s, 'nightWork');
    const note = behaved ? this.#behave(s, ...behaved) : null;
    career.checkPromotion(s, this.data);
    return note;
  }

  /** Vai a um lugar a pé, de ônibus ou como der. Gasta o tempo do caminho. */
  go(place) {
    return this.#transaction((s) => {
      if (s.finished) return fail('O mês acabou.');
      if (s.pending.length) return fail('Resolva o que está acontecendo primeiro.');
      if (s.shift) return fail('Você está no expediente.');
      if (!this.data.config.travel[place] && !['quarto', 'cozinha', 'sala', 'banheiro'].includes(place)) return fail('Lugar desconhecido.');
      const minutes = travelMinutes(s, this.data, s.place, place);
      if (minutes && s.minute + minutes >= LAST_START && place in this.data.config.travel) return fail('Já é tarde demais para sair.');
      if (!openAt(this.data, place, s.minute + minutes)) return fail(`Fechado. Abre das ${this.data.config.hours[place].map(hhmm).join(' às ')}.`);
      s.place = place;
      this.#advance(s, minutes, { roll: false });
      return { ok: true, minutes };
    });
  }
  /** Descansa até uma hora marcada, para não perder um compromisso nem precisar inventar o que fazer. */
  waitUntil(minute) {
    const left = minute - this.state.minute;
    if (left < 5) return fail('Já está na hora.');
    return this.perform('nada', { minutes: Math.min(600, left) });
  }

  /** Rotinas rápidas que cabem agora. A prévia roda em uma cópia, com as mesmas regras e a mesma sorte. */
  routines() { return routinesFor(this).map(({ id, name, ico, text, shift }) => ({ id, name, ico, text, shift: !!shift })); }
  routinePreview(id) { return runRoutine(new Game(this.data, structuredClone(this.state)), id); }
  runRoutine(id) { return runRoutine(this, id); }

  choose(index) {
    const res = this.#transaction((s) => {
      const head = s.pending[0];
      // Os textos citam o par de agora, mesmo que a escolha mude quem ele é
      const now = { social: { with: s.social.with } };
      const pin = (t) => pinPar(now, t);
      if (!head) return fail('Não há nada para decidir.');
      let result;
      let title;
      if (head.duty) {
        const event = duty.dutyEvent(s, this.data);
        title = event.title;
        const { key } = event.choices[index] ?? {};
        result = resolveChoice(s, this.data, event, index);
        if (!result.ok) return result;
        s.pending.shift();
        // Sem expediente hoje (o emprego acabou, a folga chegou), a resposta não gera falta nem atraso
        const work = commitmentsOf(s, this.data).find((c) => c.type === 'trabalho');
        if (!work) s.duty.ask = null;
        else if (key === 'aviso') { s.duty.notice = true; s.duty.ask = Math.max(s.minute + 30, work.from + 30); }
        else if (key === 'ficar') s.duty.ask = s.minute < work.from ? work.from : null;
        else if (key === 'desculpa') { s.duty.out = true; remember(s, { key: 'desculpa', who: 'chefe', text: 'você inventou uma desculpa para não ir' }); if (!result.good) career.registerAbsence(s, this.data); }
        else if (key === 'faltar') { s.duty.out = true; career.registerAbsence(s, this.data); }
        result.duty = key;
      } else if (head.story) {
        const event = storyEvent(s, this.data, head);
        title = event.title;
        result = resolveChoice(s, this.data, event, index);
        if (!result.ok) return result;
        s.pending.shift();
        const { picked } = result;
        if (picked.memory) remember(s, picked.memory);
        for (const id of [result.raw.met, result.raw.pair]) if (id && s.met[id] === undefined) meeting.settleMeet(s, id);
        career.settleEffects(s, this.data, result.raw);
        result.ending = settleStory(s, this.data, head.story, picked);
        result.story = event.chapter;
      } else if (head.exam) {
        const exam = examOn(s, this.data);
        title = exam.name;
        result = takeExam(s, exam, index);
        remember(s, result.grade >= 6 ? { key: 'passou', text: `você foi bem em ${exam.name}` } : { key: 'reprovou', text: `você foi mal em ${exam.name}` });
        s.pending.shift();
        if (index === 0) { s.place = 'faculdade'; this.#advance(s, Math.max(CLASS_START[s.study.period] - s.minute, 30) + CLASS_MINUTES); }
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
        invites.settlePlan(s, this.data, event.plan, event.choices[index]);
        s.pending.shift();
      } else if (head.meet) {
        const event = meeting.meetEvent(s, this.data, head);
        title = event.title;
        result = resolveChoice(s, this.data, event, index);
        if (!result.ok) return result;
        if (result.raw.met) meeting.settleMeet(s, result.raw.met);
        s.pending.shift();
      } else {
        const event = castWho(eventFor(s, this.data.events.find((e) => e.id === head.id), this.data), head.who);
        title = event.title;
        result = resolveChoice(s, this.data, event, index);
        if (!result.ok) return result;
        s.pending.shift();
        if (result.picked.memory) remember(s, result.picked.memory);
        if (result.raw.match) meeting.matchSomeone(s, this.data);
        career.settleEffects(s, this.data, result.raw);
      }
      if (result.picked) settleChoice(s, this.data, { event: { id: head.id ?? head.story ?? 'vida', who: head.who }, title: say(s, this.data, pin(title)), picked: { ...result.picked, text: say(s, this.data, pin(result.picked.text)) }, outcome: result.outcome === result.picked ? undefined : result.outcome, raw: result.raw });
      if (result.picked?.risk && s.today.base) s.today.base.risks += 1;
      title = pin(title); result = { ...result, choice: pin(result.choice), result: pin(result.result) };
      const impact = Math.abs(result.effects.moneyCents ?? 0) / 400 + ATTRIBUTES.reduce((t, k) => t + Math.abs(result.effects[k] ?? 0), 0);
      noteMoney(s, { title, choice: result.choice, cents: result.effects.moneyCents ?? 0, applied: result.effects, saved: result.saved });
      s.stats.decisions.push({ day: s.day, title, choice: result.choice, result: result.result, impact: Math.round(impact) });
      if (result.raw?.minutes) { if (!s.shift) s.place = 'quarto'; this.#advance(s, result.raw.minutes); }
      else if (!s.finished) this.#clock(s);
      return result;
    });
    if (!res.ok) return res;
    const { ending, picked, outcome, ...rest } = res;
    return { ...rest, choice: this.say(res.choice), result: this.say(res.result), ...(ending ? { ending: { ...ending, title: this.say(ending.title), text: this.say(ending.text) } } : {}) };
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

  /** Quem está aqui agora, conhecido ou não. */
  present() { return presentAt(this.state, this.data, this.state.place).map((id) => ({ person: this.person(id), known: isKnown(this.state, id) })); }
  nextSeen(id) { return nextSeen(this.state, this.data, id); }
  faceActions(id) { return faceActions(this.state, this.data, id).map((a) => ({ ...a, label: this.say(a.label), reason: this.say(a.reason) })); }
  /** Uma ação com alguém que está no mesmo lugar. */
  approach(id, action) {
    const item = this.faceActions(id).find((a) => a.id === action);
    if (!item) return fail('Essa pessoa não está aqui agora.');
    if (action === 'conhecer') return this.meet(id);
    if (action === 'novidade') return this.askNews(id);
    if (item.via) return this.interact(id, action);
    const res = this.#transaction((s) => {
      if (s.finished) return fail('O mês acabou.');
      if (s.pending.length) return fail('Resolva o que está acontecendo primeiro.');
      const r = faceToFace(s, this.data, id, action);
      if (r.ok) this.#advance(s, s.shift ? Math.min(r.minutes, Math.max(0, s.shift.to - s.minute - 5)) : r.minutes, { roll: false });
      return r;
    });
    return res.ok ? { ...res, text: this.say(res.text) } : res;
  }

  /** Convites que chegam sozinhos: opções, resposta, companhia e desistência. */
  inviteOptions(id) { return invites.inviteOptions(this.state, this.data, id); }
  guestOptions(id) { return invites.guestOptions(this.state, this.data, id); }
  replyInvite(id, key) { return this.#told((s) => invites.replyInvite(s, this.data, id, key)); }
  inviteGuest(id, npc) { return this.#told((s) => invites.inviteGuest(s, this.data, id, npc)); }
  cancelPlan(id) { return this.#told((s) => invites.cancelPlan(s, this.data, id)); }
  #told(fn) { const res = this.#transaction((s) => (s.finished ? fail('O mês acabou.') : s.pending.length ? fail('Resolva o que está acontecendo primeiro.') : fn(s))); return res.ok ? { ...res, text: this.say(res.text) } : res; }

  /** Puxa a novidade de alguém: vira uma conversa com vários jeitos de responder. Cada novidade rende uma vez. */
  askNews(id) {
    return this.#transaction((s) => {
      if (s.finished) return fail('O mês acabou.');
      if (s.pending.length) return fail('Resolva o que está acontecendo primeiro.');
      const news = freshNews(s, id);
      if (!news) return fail('Nenhuma novidade por enquanto.');
      s.vida.talks[id] = news.on;
      s.npcs[id].lastTalk = absoluteDay(s.month, s.day);
      const event = newsEvent(s, this.data, id, news);
      s.vida.seen[event] = (s.vida.seen[event] ?? 0) + 1;
      s.pending.push({ id: event, who: id });
      this.#advance(s, 10, { roll: false });
      return { ok: true };
    });
  }

  interact(npcId, action) {
    if (action === 'novidade') return this.askNews(npcId);
    const res = this.#transaction((s) => {
      if (s.pending.length || s.finished) return fail('Resolva o que está acontecendo primeiro.');
      const r = interact(s, this.data, npcId, action);
      if (r.ok && r.minutes) this.#advance(s, r.minutes, { roll: r.minutes >= 60 });
      return r;
    });
    return res.ok ? { ...res, text: this.say(res.text) } : res;
  }

  doGig(id) {
    return this.#transaction((s) => {
      const res = career.doGig(s, this.data, id);
      if (res.ok) this.#advance(s, res.minutes);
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
  answer(index) { return this.#transaction((s) => { const res = career.answerInterview(s, this.data, index); if (res.ok && res.done) this.#advance(s, career.INTERVIEW_MINUTES); return res; }); }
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
  /** Troca o visual do personagem. É só aparência: nenhum número muda. */
  restyle(look) {
    return this.#transaction((s) => {
      const next = { ...s.look };
      for (const [key, list] of Object.entries(LOOKS)) if (Number.isInteger(look?.[key]) && look[key] >= 0 && look[key] < list.length) next[key] = look[key];
      s.look = next;
      return { ok: true };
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
  /** Quem faz parte da família, além da mãe. */
  setFamily(list) { return this.#transaction((s) => { settleFamily(s, this.data, list); return { ok: true }; }, { quiet: true }); }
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
    for (let guard = 0; guard < 40; guard++) {
      if (this.state.pending[0]?.duty) this.choose(0);
      const s = this.state;
      if (s.pending.length || s.finished || s.day !== day || s.summary) break;
      if (s.routine.pay) for (const b of s.bills) if (!b.paid && absoluteDay(b.month, b.day) <= absoluteDay(s.month, s.day) && s.moneyCents >= b.cents) { this.payBill(b.id); log.push(`Pagou: ${b.name}`); }
      const wanted = this.data.jobs.behaviors.find((b) => b.id === s.routine.work && !b.raise);
      const behavior = wanted && !checkBehavior(s, this.data, wanted) ? wanted.id : 'normal';
      if (s.shift) { const view = this.shift(); const res = view.lunch ? this.lunch((view.meals.find((m) => m.id === 'marmita' && m.ok) ?? view.meals.find((m) => m.ok)).id) : this.work(behavior); if (!res.ok) break; log.push(res.text); continue; }
      if (s.routine.jobs !== false && this.#seekJob()) log.push('Mandou currículo');
      const pick = this.#nextAuto();
      const res = pick.wait ? this.waitUntil(pick.wait) : this.perform(pick.id, { behavior, minutes: pick.minutes });
      if (!res.ok) break;
      if (!pick.wait) log.push(res.text);
    }
    return { ok: log.length > 0, log, reason: log.length ? '' : 'Resolva o que está pendente antes.' };
  }

  /** Sem trabalho, o automático mantém até três candidaturas abertas. A entrevista e a proposta são sempre do jogador. */
  #seekJob() {
    const s = this.state;
    if (s.job.active || !s.vida.on || s.market.applications.filter((a) => !['recusada', 'expirada'].includes(a.status)).length >= 3) return false;
    const best = s.market.vacancies.map((v) => [v.number, career.interviewChance(s, v)]).sort((a, b) => b[1] - a[1])[0];
    return !!best && this.apply(best[0]).ok;
  }
  /** Entrevista ou proposta esperando resposta: o automático para e devolve o controle. */
  jobCall() { return this.state.market.applications.find((a) => ['entrevista', 'proposta'].includes(a.status)) ?? null; }

  /** O próximo passo do automático: cuidar do corpo, cumprir o horário e, no tempo livre, fazer o que a rotina pede. */
  #nextAuto() {
    const s = this.state;
    // Descreve só o que for perguntado, uma vez por passo
    const seen = new Map();
    const options = { get: (id) => { if (!seen.has(id)) seen.set(id, this.describe(id)); return seen.get(id); } };
    const next = this.nextUp();
    const limit = next && !next.light ? next.leave : Infinity;
    // Só vale o que termina antes do próximo compromisso
    const can = (id, minutes) => { const row = minutes ? this.describe(id, minutes) : options.get(id); return !!row?.ok && row.end + (row.act.place === 'escritorio' ? 0 : travelMinutes(s, this.data, placeOf(s, row.act), next?.place ?? 'quarto')) <= limit + (next ? next.from - next.leave : 0); };
    if (options.get('trabalhar')?.ok && next?.type !== 'convite' && (!next || s.minute >= next.leave - 15 || !hasBoss(s) || isFlexible(s.job))) return { id: 'trabalhar' };
    const early = s.minute < 720;
    for (const id of ['banho', 'escovar', 'arrumar']) if (early && !s.limits.day[id] && can(id)) return { id };
    if (s.routine.eat && s.attrs.hunger >= 45 && can('cozinhar')) return { id: 'cozinhar' };
    if (isSelf(s) && s.attrs.energy >= 35 && s.minute < 1080) { const id = selfPlan(s, this.data, can); if (id) return { id }; }
    if (s.minute >= 1350 || (s.minute >= 1200 && s.attrs.energy < 30)) { if (can('escovar') && (s.limits.day.escovar ?? 0) < 2) return { id: 'escovar' }; if (options.get('dormir')?.ok) return { id: 'dormir' }; }
    const low = s.attrs.energy < 35;
    const plan = s.vida.plan?.[weekdayOf(s.month, s.day) >= 5 ? 'fds' : 'semana'];
    let mine = plan?.length ? plan : { estudar: ['aula', 'estudar'], treinar: ['treinar'], lazer: ['serie', 'videogame'], freela: ['freelance'], descansar: [] }[s.routine.night] ?? [];
    if (!s.job.active && !isSelf(s)) mine = ['freelance', ...mine];
    const calm = s.attrs.stress >= 40 || s.attrs.happiness < 60 ? ['caminhar', 'filme', 'serie', 'videogame', 'ler'] : ['caminhar', 'serie', 'ler'];
    const id = (low ? ['cochilar', 'ler'] : [...mine, ...calm]).find((x) => !(s.limits.day[x] && mine.includes(x) && x !== 'estudar') && can(x));
    if (id && !((s.limits.day.min_estudo ?? 0) >= 120 && id === 'estudar')) return { id };
    const wait = Math.min(limit, s.minute + 60, Math.max(s.minute + 30, 1350));
    if (options.get('dormir')?.ok && s.minute >= 1290) return { id: 'dormir' };
    return { wait: Math.max(s.minute + 5, wait) };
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
      if (this.jobCall()) { log.push('Tem resposta de vaga no TrampoJá'); break; }
    }
    return { ok: log.length > 0, log, reason: log.length ? '' : 'Resolva o que está pendente antes.' };
  }

  // ---------- Modo Vida
  /** Depois do dia 30, segue para o mês seguinte com tudo o que já existia. */
  continueLife() {
    return this.#transaction((s) => {
      if (!s.finished) return fail('O mês ainda não acabou.');
      nextMonth(s, this.data);
      this.#startDay(s);
      return { ok: true, month: s.month };
    });
  }
  /** Ações da vida que continua: moradia, sonhos, cursos, investimentos, assinaturas, Espia, boatos, bichos e rotina própria. */
  life(action, ...args) {
    const fn = life.ACTIONS[action];
    if (!fn) return fail('Ação desconhecida.');
    const res = this.#transaction((s) => (s.finished ? fail('O mês acabou.') : fn(s, this.data, ...args)));
    return res.ok && res.text ? { ...res, text: this.say(res.text) } : res;
  }
  /** Viaja: os dias passam de verdade, longe de casa. Só com folga em todos eles. */
  travel(id) {
    const res = this.#transaction((s) => {
      const trip = life.startTrip(s, this.data, id);
      if (!trip.ok) return trip;
      for (let i = 0; i < trip.nights; i++) { const wait = s.pending; this.#endDay(s); s.pending = [...wait, ...s.pending.filter((p) => !p.duty)]; }
      // Nos dias fora, uma história pode ter sido interrompida, e o mesmo assunto pode ter chamado duas vezes
      s.pending = s.pending.filter((p, i, all) => (!p.story || s.stories.active.some((x) => x.id === p.story)) && (!(p.story || p.id) || all.findIndex((q) => q.story === p.story && q.id === p.id) === i));
      return life.endTrip(s, this.data, trip);
    });
    return res.ok ? { ...res, text: this.say(res.text) } : res;
  }

  // ---------- Passagem do tempo
  /**
   * Confere o relógio depois de cada ação: hora de sair para o trabalho, prova, combinado e a madrugada que não perdoa.
   * É o único lugar que transforma um horário em acontecimento.
   */
  #clock(s) {
    if (s.finished) return;
    if (!s.shift) {
      const now = duty.dutyNow(s, this.data);
      if (now === 'missed') { s.duty.out = true; s.pending = s.pending.filter((p) => !p.duty); career.registerAbsence(s, this.data); s.today.notes.push('Faltou ao trabalho'); }
      else if (now === 'ask' && !s.pending.some((p) => p.duty)) { s.duty.ask = null; s.pending.push({ duty: 'trabalho' }); }
      this.#exam(s);
    }
    s.today.notes.push(...invites.expireInvites(s, this.data));
    const due = !s.shift && invites.duePlan(s);
    if (due) s.pending.push({ invite: due.id });
    const chapter = !s.pending.length && dueStory(s, this.data);
    if (chapter) { s.pending.push({ story: chapter.id }); noteShown(s); }
    noteOut(s);
    if (s.minute >= PASS_OUT && !s.shift && !s.pending.length) this.#endDay(s, true);
  }
  #exam(s) {
    const exam = examOn(s, this.data);
    if (!exam || !s.study.active || s.stats.exams[exam.id] !== undefined || s.pending.some((p) => p.exam)) return;
    const gap = s.minute + travelMinutes(s, this.data, s.place, 'faculdade') - CLASS_START[s.study.period];
    if (gap > EXAM_LATE) { s.stats.exams[exam.id] = 0; updateAttributes(s, { stress: 6, happiness: -6 }); s.today.notes.push(`Perdeu a hora: ${exam.name}, nota zero`); }
    else if (gap >= -EXAM_EARLY) s.pending.push({ exam: true });
  }

  /** Passa o tempo: fome e desgaste correm por minuto, e a novidade do dia pode aparecer. `place` diz onde alguém pode puxar papo. */
  #advance(s, minutes, { place = null, roll = true } = {}) {
    if (minutes <= 0) { this.#clock(s); return; }
    const from = s.minute, to = from + minutes;
    const diff = this.data.config.difficulties[s.difficulty];
    updateAttributes(s, { hunger: wearBetween(from, to, diff.hunger / HUNGER_MINUTES), energy: -wearBetween(from, to, diff.awake / 60) });
    // O desgaste de fome, estresse, solidão, doença e tristeza vem da tabela das emoções
    for (let i = marksBetween(from, to, STRAIN_STEP); i > 0; i--) updateAttributes(s, strainEffects(s));
    setClock(s, to);
    if (roll) { rollEvent(s, this.data, minutes); if (place && minutes >= 30) meeting.rollHello(s, this.data, place); }
    this.#clock(s);
  }

  #startDay(s, wake = Math.max(420, alarmOf(s, this.data, s.day) ?? 480)) {
    const { data } = this;
    s.eventsToday = 0;
    setClock(s, wake);
    s.sleep = null;
    s.shift = null;
    s.place = 'quarto';
    s.posted = false;
    clearExpired(s);
    s.limits.day = {};
    if (weekdayOf(s.month, s.day) === 0) s.limits.week = {};
    s.today = { attrs: { ...s.attrs }, moneyCents: s.moneyCents, incomeCents: s.stats.incomeCents, spentCents: s.stats.spentCents, notes: [], base: dayBase(s) };
    const notify = (text, app, more = {}) => s.notifications.push({ text, app, day: s.day, ...more });
    s.notifications = [];
    const pool = data.gigs.map((g) => g.id);
    s.gigs = [0, 1, 2].map(() => pool.splice(Math.floor(random(s) * pool.length), 1)[0]);

    // Uma vez ou outra o salário atrasa dois dias
    if (s.day === data.config.salaryDay && hasBoss(s) && s.month > 0 && s.delayedMonth !== s.month && absoluteDay(s.month, s.day) - s.job.startAbs >= 30 && random(s) < data.config.payDelayChance * data.config.difficulties[s.difficulty].pressure) { s.delayedMonth = s.month; queueEvent(s, 'n_atraso', { counts: false }); }
    if (s.day >= paydayOf(s, data) && eco.creditSalary(s)) {
      const p = s.ledger.filter((l) => l.category === 'salario' && l.month === s.month && l.day === s.day).reduce((t, l) => t + l.cents, 0);
      if (s.vida.on) startMood(s, 'salario_conta');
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
    const exam = examOn(s, data) ?? examOn(s, data, s.day + 1);
    if (exam && s.study.active) notify(`${exam.name} é ${examOn(s, data) ? 'hoje' : 'amanhã'}.`, 'faculdade');
    const now = absoluteDay(s.month, s.day);
    for (const item of s.scheduled.filter((x) => x.on <= now)) queueEvent(s, item.event, { counts: false });
    s.scheduled = s.scheduled.filter((x) => x.on > now);
    for (const [id, bad] of [['burnout', s.attrs.stress >= 100], ['hospital', s.attrs.health <= 10]])
      if (bad && (s.eventDays[id] === undefined || now - s.eventDays[id] >= (s.vida.on ? career.BURNOUT_GAP : 6))) queueEvent(s, id, { counts: false });
    const chat = rollChat(s, data);
    if (chat) notify('Mensagem nova no ZapZap', 'zap');
    const invite = invites.rollInvite(s, data);
    if (invite) notify(`Convite no ZapZap: ${invites.inviteOf(data, invite.id).title}`, 'zap', { invite: invite.id });
    for (const p of s.invites.plans) if (p.on === now) notify(`Hoje tem: ${invites.inviteTitle(data, p)}`, 'zap');
    for (const a of opensOn(data, absoluteDay(s.month, s.day))) notify(`Novidade: ${a.name}`, 'mapa');
    openStories(s, data);
    if (s.vida.on) this.#lifeMorning(s, notify);
    s.duty = startDuty();
    s.missions = dailyMissions(s, data);
    s.duty.ask = commitmentsOf(s, data).find((c) => c.type === 'trabalho')?.leave ?? null;
    this.#clock(s);
    if (random(s) < 0.6) s.feed.unshift(feedPost(s, data));
    s.feed.length = Math.min(s.feed.length, 15);
  }

  /** Manhã do Modo Vida: a data, uma consequência que amadureceu, aniversários e avisos. No máximo um evento de data e um de consequência. */
  #lifeMorning(s, notify) {
    const { data } = this;
    if (s.day === 1) for (const [id, cents] of Object.entries(s.vida.yields)) notify(`${{ poupanca: 'A reserva', cdb: 'O CDB', acoes: 'As ações' }[id]} ${cents < 0 ? 'perdeu' : 'rendeu'} ${eco.formatMoney(Math.abs(cents))}`, 'banco');
    for (const f of festivalsIn(data, s.month)) if (f.on === s.day || f.on === s.day + 3) notify(f.on === s.day ? `Hoje é ${f.name}.` : `${f.name} é daqui a 3 dias.`, 'calendario');
    for (const id of birthdaysToday(s, data)) notify(`{${id}} faz aniversário hoje. Um oi conta em dobro.`, 'zap');
    const event = dateEvent(s, data);
    if (event) { queueEvent(s, event.id, { counts: false }); noteEvent(s, event); }
    const item = ripen(s, data, (e) => !s.pending.some((p) => p.id === e.id) && meetsConditions(s, data, e.conditions) && !missesSomeone(s, data, e));
    if (item) { queueEvent(s, item.event, { counts: false }); s.pending.at(-1).later = item.id; if (item.who) s.pending.at(-1).who = item.who; noteEvent(s, data.events.find((e) => e.id === item.event)); }
  }

  /** Vira o dia. `fell` quer dizer que o corpo dormiu sem pedir licença. */
  #endDay(s, fell = false) {
    const plan = sleepPlan(s, this.data);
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

    const day = closeMissions(s, data);
    if (hasBoss(s) && isFlexible(s.job) && isWorkday(s, data) && !s.limits.day.trabalhar) { career.registerAbsence(s, data); notes.push('O dia acabou e você não trabalhou'); }
    career.dailyJob(s, data, !!s.limits.day.trabalhar);
    // Duração do sono, sono atrasado, itens da casa e desgaste natural
    s.sleepDebt = nextDebt(s.sleepDebt, plan.minutes);
    const lost = sleepLoss(s) - debtLoss(s.sleepDebt) + (s.sleep ?? 0) - (fell ? 6 : 0);
    let sleep = sleepEnergy(plan.minutes) + config.difficulties[s.difficulty].sleep + perkSum(s, data, 'sleepBonus') + (home.sleepBonus ?? 0) + lost;
    if (s.personality === 'caseiro') sleep = Math.round(sleep * 1.2);
    const leisure = s.limits.day.lazer;
    const long = plan.minutes >= 450, short = plan.minutes < 330;
    const rested = long && !lost && sleep >= 54;
    const night = nightEffects(s, data);
    // Costume: o que está muito acima do comum volta um pouco para o lugar durante a noite
    const fade = (v, from, rate) => -Math.round(Math.max(0, v - from) * rate);
    updateAttributes(s, {
      energy: Math.max(5, sleep), hunger: 7 - (home.lunchHome ?? 0), health: (long ? 0 : short ? -4 : -2) + perkSum(s, data, 'sleepHealth') + fade(s.attrs.health, 70, 0.1),
      stress: (long ? -3 : short ? 3 : -1) - fade(100 - s.attrs.stress, 65, 0.25) + perkSum(s, data, 'dailyStress') + (home.dailyStress ?? 0) + (night.stress ?? 0),
      happiness: (leisure ? -5 : s.personality === 'economico' ? -10 : -8) + perkSum(s, data, 'dailyHappiness') + (night.happiness ?? 0) + fade(s.attrs.happiness, 60, 0.25),
      social: -3 + (home.dailySocial ?? 0) + fade(s.attrs.social, 65, 0.15),
    });
    career.checkFiring(s, data);

    const roles = (s.stats.counters.roles ?? 0) > (s.today.base?.roles ?? 0);
    const bed = s.minute, lived = closeDay(s, data);
    notes.push(...lived.notes);
    const [felt] = moodsOf(s, data);
    s.stats.moodDays[felt.id] = (s.stats.moodDays[felt.id] ?? 0) + 1;
    s.history.push({ day: s.day, balance: s.moneyCents + s.reserveCents, attrs: { ...s.attrs } });
    const attrs = {};
    for (const k of ATTRIBUTES) attrs[k] = s.attrs[k] - s.today.attrs[k];
    s.summary = { month: s.month, day: s.day, incomeCents: s.stats.incomeCents - s.today.incomeCents, spentCents: s.stats.spentCents - s.today.spentCents, balanceCents: s.moneyCents, attrs, notes: [...notes], slept: plan.minutes, bed: s.minute, missions: day, people: people(s), traits: lived.changed, decisions: s.stats.decisions.filter((d) => d.day === s.day).slice(-4).map((d) => ({ title: d.title, choice: d.choice })) };
    if (s.day >= config.days) { const more = closeMonth(s, data); s.finished = true; s.pending = []; s.months.push({ ...monthRecord(s, career.jobTitle(s, data)), ...more }); return; }
    s.day += 1;
    this.#startDay(s, plan.wake);
    for (const { event, who } of lived.events) { queueEvent(s, event, { counts: false }); s.pending.at(-1).who = who; noteEvent(s, data.events.find((e) => e.id === event)); }
    if (rested) startMood(s, 'descansado');
    if (s.vida.on && roles && bed >= 1500) startMood(s, 'ressaca_moral');
  }
}

/** Quem mudou de opinião sobre você hoje. */
function people(s) {
  return Object.entries(s.npcs).map(([id, n]) => ({ id, amount: n.history.filter((h) => h.month === s.month && h.day === s.day).reduce((t, h) => t + h.amount, 0) })).filter((p) => p.amount).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 4);
}

/** Plano do automático para quem trabalha por conta própria. */
function selfPlan(s, data, can) {
  const { activity } = data.jobs.kinds[s.job.kind];
  if (can('repor') && s.self.stock === 0 && s.moneyCents > 40000) return 'repor';
  if (s.self.clients < 45 && can('divulgar')) return 'divulgar';
  return can(activity) ? activity : null;
}

function feedPost(s, data) {
  const lines = ['"Sextou" (é terça)', 'Foto do almoço com filtro de cinema', '"Alguém sabe por que a rua está fechada?"', 'Bom dia para quem dormiu 4 horas', 'Vendo bicicleta. Motivo: subida.', '"Procura-se: minha paciência"', 'Print de uma conversa que ninguém pediu', 'Selfie na academia (foi só pela selfie)'];
  const people = data.npcs.filter((n) => n.id !== 'chefe' && isKnown(s, n.id));
  return { who: `{${people[Math.floor(random(s) * people.length)].id}}`, text: lines[Math.floor(random(s) * lines.length)], likes: randomInt(s, 3, 90), month: s.month, day: s.day };
}

function examEvent(state, data) {
  const exam = examOn(state, data);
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

