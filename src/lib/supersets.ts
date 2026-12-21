// Helpers para clasificar y describir superseries según el número de ejercicios.

export type SupersetType = 'biset' | 'triset' | 'circuit';

export interface SupersetMeta {
  type: SupersetType;
  label: string;          // Etiqueta corta para headers (Bi-set / Tri-set / Circuito)
  shortBadge: string;     // Para badges del portal/PDF
  description: string;    // Texto descriptivo para el cliente
}

export function getSupersetMeta(count: number): SupersetMeta {
  if (count <= 2) {
    return {
      type: 'biset',
      label: 'Bi-set',
      shortBadge: 'BI-SET · 2 EJERCICIOS SIN PAUSA',
      description: 'Hacé los 2 ejercicios seguidos sin descanso entre ellos.',
    };
  }
  if (count === 3) {
    return {
      type: 'triset',
      label: 'Tri-set',
      shortBadge: 'TRI-SET · 3 EJERCICIOS SIN PAUSA',
      description: 'Hacé los 3 ejercicios seguidos sin descanso entre ellos.',
    };
  }
  return {
    type: 'circuit',
    label: 'Circuito',
    shortBadge: `CIRCUITO · ${count} EJERCICIOS`,
    description: `Realizá los ${count} ejercicios uno tras otro sin pausa hasta terminar el último. Recién ahí descansás antes de la siguiente ronda.`,
  };
}

/** Devuelve true si el item es el último del grupo (donde se muestra la pausa). */
export function isLastOfSuperset(itemIndex: number, total: number): boolean {
  return itemIndex === total - 1;
}
