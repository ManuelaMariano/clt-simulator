/** Cada escala, turno e modalidade joga o mês inteiro. Fica em arquivo próprio para rodar em paralelo com o resto. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { data, goToDay, newGame } from './util.mjs';

for (const scale of ['5x2', '5x2alt', '6x1', '12x36', 'meio', 'flex']) test(`${scale}: todo turno e modalidade joga um mês no piloto automático`, () => {
  for (const shift of Object.keys(data.jobs.shifts)) for (const mode of Object.keys(data.jobs.modes)) {
    const g = newGame({ job: { scale, shift, mode }, seed: `${scale}${shift}${mode}` });
    goToDay(g, 31);
    assert.equal(g.state.finished, true, `${scale} ${shift} ${mode}`);
    if (g.state.job.active && !g.state.job.everFired) assert.ok(g.state.stats.workedDays >= 10, `${scale} ${shift}: ${g.state.stats.workedDays}`);
    assert.ok(g.state.stats.absences <= 2, `${scale} ${shift}: ${g.state.stats.absences} faltas`);
  }
});
