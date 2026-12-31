/** Estudo de longo prazo: semestres da faculdade, formatura e cursos curtos. */
import { inTerm } from './calendar.js';
import { pay } from './economy.js';
import { updateAttributes } from './gameState.js';

const fail = (reason) => ({ ok: false, reason });
/** Meses aprovados que faltam para se formar: quem começa a partida já está na reta final do curso. */
export const CREDITS = 8;

export const averageOf = (exams) => { const g = Object.values(exams); return g.length ? g.reduce((a, b) => a + b, 0) / g.length : 0; };

/** Fim do mês: quem passou soma um crédito. Roda antes de as notas serem zeradas. */
export function closeStudy(s) {
  if (!s.study.active || !inTerm(s.month) || !Object.keys(s.stats.exams).length) return null;
  if (averageOf(s.stats.exams) < 6) return 'dp';
  s.vida.credits += 1;
  if (s.vida.credits < CREDITS) return 'passou';
  s.vida.degree = true;
  s.study.active = false;
  updateAttributes(s, { happiness: 20, reputation: 8 });
  s.xp += 120;
  return 'formou';
}
export function setStudy(s, active) {
  if (s.vida.degree) return fail('Você já se formou. O diploma está na parede da sua mãe.');
  if (s.study.active === active) return fail('Nada mudou.');
  s.study.active = active;
  return { ok: true };
}

export const courseOf = (data, id) => data.courses.find((c) => c.id === id);
export const knows = (s, id) => s.vida.courses[id] === -1;
/** O curso em andamento, com quantas aulas já foram. */
export const currentCourse = (s, data) => { const e = Object.entries(s.vida.courses).find(([, n]) => n >= 0); return e ? { ...courseOf(data, e[0]), done: e[1] } : null; };
export function startCourse(s, data, id) {
  const course = courseOf(data, id);
  if (!course) return fail('Curso desconhecido.');
  if (s.vida.courses[id] !== undefined) return fail(knows(s, id) ? 'Você já fez este curso.' : 'Você já está neste curso.');
  if (currentCourse(s, data)) return fail('Termine o curso atual primeiro.');
  const res = pay(s, course.priceCents, { desc: `Curso: ${course.name}`, category: 'faculdade' }, data.config);
  if (!res.ok) return res;
  s.vida.courses[id] = 0;
  return { ok: true };
}
/** Conta uma aula. Devolve o curso quando ele termina. */
export function attendCourse(s, data) {
  const course = currentCourse(s, data);
  if (!course) return null;
  s.vida.courses[course.id] = course.done + 1;
  if (course.done + 1 < course.classes) return null;
  s.vida.courses[course.id] = -1;
  s.xp += course.xp;
  updateAttributes(s, { knowledge: course.knowledge, happiness: 8 });
  s.life.courses = (s.life.courses ?? 0) + 1;
  return course;
}
