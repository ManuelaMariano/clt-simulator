/** Reajuste anual das contas e dos preços. No primeiro ano, tudo custa o de sempre. */
import { yearOf } from './calendar.js';
export const inflation = (month) => 1.045 ** (yearOf(month) - 1);
