import { PresupuestoMantenimiento, totalesMantenimiento } from '../models/presupuesto-mantenimiento';
import { etiquetaFrecuencia } from './temporada';
import { aFecha } from './fechas';
import { formatearEuros } from './piscina-estado';

/** Variables disponibles en los textos de las plantillas. */
export const VARIABLES_PLANTILLA: { clave: string; descripcion: string; ejemplo: string }[] = [
  { clave: 'cliente', descripcion: 'Nombre del cliente', ejemplo: 'Comunidad Los Pinos' },
  { clave: 'piscina', descripcion: 'Nombre de la piscina', ejemplo: 'Piscina Los Pinos' },
  { clave: 'frecuenciaVerano', descripcion: 'Limpiezas en verano', ejemplo: '2 veces por semana' },
  { clave: 'frecuenciaInvierno', descripcion: 'Limpiezas en invierno', ejemplo: '2 veces al mes' },
  { clave: 'cuotaMensual', descripcion: 'Cuota mensual sin IVA', ejemplo: '180,00 €' },
  { clave: 'totalAnual', descripcion: 'Doce cuotas sin IVA', ejemplo: '2.160,00 €' },
  { clave: 'fecha', descripcion: 'Fecha del presupuesto', ejemplo: '9 de diciembre de 2026' },
  { clave: 'validez', descripcion: 'Días de validez', ejemplo: '30' },
];

/** «9 de diciembre de 2026» */
export function fechaDocumento(valor: string | undefined | null): string {
  const d = aFecha(valor ?? null);
  return d ? d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
}

export type ContextoPlantilla = Record<string, string>;

/** Valores de las variables para un presupuesto concreto. */
export function contextoDe(p: Partial<PresupuestoMantenimiento>): ContextoPlantilla {
  const t = totalesMantenimiento({ cuotaMensual: p.cuotaMensual ?? 0, iva: p.iva ?? 0 });
  return {
    cliente: p.cliente?.nombre?.trim() ?? '',
    piscina: p.piscinaNombre?.trim() || p.cliente?.direccion?.trim() || '',
    frecuenciaVerano: p.frecuenciaVerano ? etiquetaFrecuencia(p.frecuenciaVerano).toLowerCase() : '',
    frecuenciaInvierno: p.frecuenciaInvierno ? etiquetaFrecuencia(p.frecuenciaInvierno).toLowerCase() : '',
    cuotaMensual: p.cuotaMensual ? formatearEuros(t.base) : '',
    totalAnual: p.cuotaMensual ? formatearEuros(t.anualBase) : '',
    fecha: fechaDocumento(p.fecha),
    validez: p.validezDias ? String(p.validezDias) : '',
  };
}

/** Contexto de ejemplo para la vista previa del editor de plantillas. */
export const CONTEXTO_EJEMPLO: ContextoPlantilla = Object.fromEntries(
  VARIABLES_PLANTILLA.map(v => [v.clave, v.ejemplo]),
);

/** Parte de un texto resuelto: texto normal o variable sin valor. */
export interface Fragmento {
  texto: string;
  falta?: boolean;
}

const RE_VARIABLE = /\{\{\s*(\w+)\s*\}\}/g;

/** Sustituye las variables; las que no tienen valor se dejan como {{variable}}. */
export function resolverTexto(texto: string, ctx: ContextoPlantilla): string {
  return (texto ?? '').replace(RE_VARIABLE, (m, clave: string) => (Object.hasOwn(ctx, clave) && ctx[clave]) || m);
}

/** Igual que resolverTexto pero marca las variables sin valor, para resaltarlas en la vista previa. */
export function fragmentar(texto: string, ctx: ContextoPlantilla): Fragmento[] {
  const res: Fragmento[] = [];
  let ultimo = 0;
  for (const m of (texto ?? '').matchAll(RE_VARIABLE)) {
    if (m.index! > ultimo) res.push({ texto: texto.slice(ultimo, m.index) });
    const valor = Object.hasOwn(ctx, m[1]) ? ctx[m[1]] : '';
    res.push(valor ? { texto: valor } : { texto: m[1], falta: true });
    ultimo = m.index! + m[0].length;
  }
  if (ultimo < (texto ?? '').length) res.push({ texto: texto.slice(ultimo) });
  return res;
}
