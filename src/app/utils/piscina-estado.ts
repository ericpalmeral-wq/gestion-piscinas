import { Piscina } from '../models/piscina';

export interface Rango {
  /** Mínimo y máximo aceptables */
  min: number;
  max: number;
  /** Extremos de la escala fija en la que se dibuja siempre */
  escalaMin: number;
  escalaMax: number;
  unidad: string;
  etiqueta: string;
}

/** pH: siempre la misma escala para poder comparar piscinas. */
export const RANGO_PH: Rango = { min: 7.2, max: 7.8, escalaMin: 6.6, escalaMax: 8.4, unidad: '', etiqueta: 'pH' };

/** Cloro libre (ppm). Mismo criterio que PiscinaData.necesitaMantenimiento(). */
export const RANGO_CLORO: Rango = { min: 0.5, max: 3.0, escalaMin: 0, escalaMax: 4, unidad: 'ppm', etiqueta: 'Cloro' };

export function fueraDeRango(valor: number | null | undefined, rango: Rango): boolean {
  if (valor === null || valor === undefined || isNaN(Number(valor))) return false;
  return valor < rango.min || valor > rango.max;
}

export function parametrosFueraDeRango(p: Pick<Piscina, 'pHAgua' | 'nivelCloro'>): boolean {
  return fueraDeRango(p.pHAgua, RANGO_PH) || fueraDeRango(p.nivelCloro, RANGO_CLORO);
}

/** Estado de tesela: el color del mosaico. */
export type EstadoTesela = 'ok' | 'warn' | 'bad' | 'off';

export const ETIQUETA_TESELA: Record<EstadoTesela, string> = {
  ok: 'Correcta',
  warn: 'Limpieza atrasada',
  bad: 'Fuera de rango',
  off: 'Cerrada',
};

/**
 * Estado base de una piscina. `limpiezaVencida` lo calcula quien conoce la frecuencia
 * de limpieza (ver utils/temporada.ts).
 */
export function estadoTesela(p: Piscina, limpiezaVencida = false): EstadoTesela {
  if (p.estado === 'cerrada') return 'off';
  if (parametrosFueraDeRango(p)) return 'bad';
  if (limpiezaVencida) return 'warn';
  return 'ok';
}

export function formatearNumero(valor: number | null | undefined, decimales = 1): string {
  if (valor === null || valor === undefined || isNaN(Number(valor))) return '—';
  return Number(valor).toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
}

export function formatearEuros(valor: number | null | undefined): string {
  return (Number(valor) || 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
}
