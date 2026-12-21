/**
 * Helpers para calcular el próximo "check oficial" del cliente
 * a partir de una fecha base + intervalo de 14 días.
 */

export const CHECK_INTERVAL_DAYS = 14;

/** Devuelve YYYY-MM-DD en hora local (no UTC). */
function toISODateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Parsea YYYY-MM-DD como fecha local (evita el corrimiento UTC). */
function parseISODateLocal(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function diffDays(a: Date, b: Date): number {
  const ms = startOfDay(a).getTime() - startOfDay(b).getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

export interface NextCheckInfo {
  /** Fecha del próximo check oficial. */
  nextDate: Date;
  /** Días restantes (negativo si está vencido, 0 si es hoy). */
  daysUntil: number;
  /** true si la fecha es hoy. */
  isToday: boolean;
  /** true si la fecha ya pasó. */
  isOverdue: boolean;
}

/**
 * Calcula el próximo check oficial.
 * - Si `startDate` es futuro → ese mismo día es el primero.
 * - Si es pasado → encuentra el siguiente múltiplo de 14 días desde la base
 *   que sea hoy o futuro.
 */
export function computeNextCheck(startDate: string): NextCheckInfo {
  const base = parseISODateLocal(startDate);
  const today = startOfDay(new Date());
  let next = startOfDay(base);

  if (next < today) {
    const daysSinceBase = diffDays(today, base);
    const cyclesPassed = Math.floor(daysSinceBase / CHECK_INTERVAL_DAYS);
    next = new Date(base);
    next.setDate(base.getDate() + (cyclesPassed + 1) * CHECK_INTERVAL_DAYS);
    // Si el ciclo "actual" cae justo hoy, preferimos hoy.
    const candidateToday = new Date(base);
    candidateToday.setDate(base.getDate() + cyclesPassed * CHECK_INTERVAL_DAYS);
    if (diffDays(candidateToday, today) === 0) {
      next = candidateToday;
    }
  }

  const daysUntil = diffDays(next, today);
  return {
    nextDate: next,
    daysUntil,
    isToday: daysUntil === 0,
    isOverdue: daysUntil < 0,
  };
}

export { toISODateLocal, parseISODateLocal };
