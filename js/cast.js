/**
 * Gente viva no cenário: quem chega entra pela porta, quem vai embora sai por ela, e quem fica circula e conversa.
 * É só desenho. Quem está no lugar, e a que horas, quem decide é presence.js; nada daqui entra no save.
 */
import { doorOf, peopleOf, walkTo } from './scenes.js';
import { dirOf } from './person.js';

const SPEED = 0.0036;
/** De quanto em quanto tempo alguém resolve se mexer. */
const RESTLESS = [5000, 11000];
const between = ([a, b]) => a + Math.random() * (b - a);
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export class Cast {
  constructor() { this.list = []; this.place = null; this.next = 0; }

  /** Confere quem deveria estar aqui. `calm` põe todo mundo no lugar na hora, sem animação. */
  sync(state, data, { calm = false } = {}) {
    const seats = peopleOf(state, state.place, data);
    const key = `${state.seed}:${state.place}:${state.day}`;
    const fresh = this.key !== key;
    this.key = key; this.scene = { state, data, place: state.place };
    if (fresh || calm) { this.list = seats.map((seat) => this.#sit({ npc: seat.npc, seat })); this.next = performance.now() + 3500; return; }
    for (const seat of seats) {
      const p = this.list.find((x) => x.npc === seat.npc);
      if (p) { p.seat = seat; if (p.leaving) { p.leaving = false; this.#send(p, [seat.x, seat.y], () => this.#sit(p)); } continue; }
      const [x, y] = doorOf(state.place);
      const guest = { npc: seat.npc, seat, x, y, dir: 0, dist: 0, pose: null, path: [], walking: false };
      this.list.push(guest);
      this.#send(guest, [seat.x, seat.y], () => this.#sit(guest));
    }
    for (const p of this.list) if (!p.leaving && !seats.some((s) => s.npc === p.npc)) { p.leaving = true; this.#send(p, doorOf(state.place), () => { this.list = this.list.filter((x) => x !== p); }); }
  }

  #sit(p) { return Object.assign(p, { x: p.seat.x, y: p.seat.y, z: p.seat.z, dir: p.seat.dir, pose: p.seat.pose ?? null, path: [], walking: false, dist: p.dist ?? 0, busy: false, still: p.seat.still }); }

  #send(p, to, then) {
    const { state, data, place } = this.scene;
    p.path = walkTo(state, place, [p.x, p.y], to, data, []);
    Object.assign(p, { z: undefined, pose: null, busy: true, then, until: 0, walking: p.path.length > 0 });
    if (!p.walking) { p.then = null; then?.(); }
  }

  /** Fica parado um tempo e volta para o canto dele. */
  #stay(p, ms, pose) { Object.assign(p, { pose, until: performance.now() + ms, back: true }); }

  #stir() {
    const free = this.list.filter((p) => !p.busy && !p.still && !p.held);
    const who = free[Math.floor(Math.random() * free.length)];
    if (!who) return;
    const mate = Math.random() < 0.6 ? free.find((p) => p !== who && !p.z) : null;
    if (mate) {
      const [dx, dy] = who.x + who.y > mate.x + mate.y ? [0.75, 0.25] : [-0.25, 0.8];
      mate.busy = true;
      this.#send(who, [mate.x + dx, mate.y + dy], () => {
        who.dir = dirOf(mate.x - who.x, mate.y - who.y, who.dir); mate.dir = dirOf(who.x - mate.x, who.y - mate.y, mate.dir);
        this.#stay(who, 5200, 'conversar'); this.#stay(mate, 5200, 'conversar'); mate.back = 'sit';
        who.talk = mate.talk = true;
      });
      return;
    }
    const spot = [1.5 + Math.random() * 7, 3 + Math.random() * 5.5];
    this.#send(who, spot, () => this.#stay(who, 3800, Math.random() < 0.5 ? 'celular' : null));
  }

  /** Vira para o jogador e espera a conversa acabar. */
  hold(npc, from) { const p = this.list.find((x) => x.npc === npc); if (p) { p.held = true; if (!p.z && !p.walking) p.dir = dirOf(from.x - p.x, from.y - p.y, p.dir); } return p; }
  release() { for (const p of this.list) if (p.held) { p.held = false; if (!p.busy && !p.walking) p.dir = p.seat.dir; } }

  /** Um passo da animação. Devolve true quando alguém se mexeu. */
  tick(t, dt) {
    let moved = false;
    for (const p of [...this.list]) {
      if (p.until && t > p.until && !p.held) {
        const { back } = p; Object.assign(p, { until: 0, back: false, talk: false });
        if (back === 'sit') this.#sit(p); else if (back) this.#send(p, [p.seat.x, p.seat.y], () => this.#sit(p));
      }
      if (!p.walking || p.held) continue;
      moved = true;
      for (let left = dt * SPEED; left > 0 && p.path.length;) {
        const [tx, ty] = p.path[0], d = near([p.x, p.y], [tx, ty]), step = Math.min(left, d);
        p.dir = dirOf(tx - p.x, ty - p.y, p.dir);
        if (d > 0) { p.x += ((tx - p.x) / d) * step; p.y += ((ty - p.y) / d) * step; }
        p.dist += step; left -= step;
        if (d - step < 1e-6) p.path.shift();
      }
      if (!p.path.length) { p.walking = false; const { then } = p; p.then = null; then?.(); }
    }
    if (t > this.next && this.list.length) { this.next = t + between(RESTLESS); this.#stir(); }
    return moved;
  }
}
