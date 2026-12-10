import { FrecuenciaLimpieza } from './piscina';
import { TEXTOS_VACIOS, TextosMantenimiento } from './plantilla-mantenimiento';

export type EstadoPresupuestoMantenimiento = 'borrador' | 'enviado' | 'aceptado' | 'rechazado';

export const ESTADOS_PM: { valor: EstadoPresupuestoMantenimiento; etiqueta: string; badge: string; seg: string }[] = [
  { valor: 'borrador', etiqueta: 'Borrador', badge: 'badge-off', seg: '' },
  { valor: 'enviado', etiqueta: 'Enviado', badge: 'badge-brand', seg: '' },
  { valor: 'aceptado', etiqueta: 'Aceptado', badge: 'badge-ok', seg: 'seg-ok' },
  { valor: 'rechazado', etiqueta: 'Rechazado', badge: 'badge-bad', seg: 'seg-bad' },
];

export interface ClienteMantenimiento {
  nombre: string;
  nif: string;
  direccion: string;
  telefono: string;
  email: string;
}

/**
 * Presupuesto de mantenimiento: colección `presupuestos-mantenimiento`.
 * Guarda una copia de los textos de la plantilla (sin resolver las variables),
 * así editar la plantilla no cambia los presupuestos ya hechos.
 */
export interface PresupuestoMantenimiento {
  id?: string;
  numero: string;
  plantillaId?: string;
  plantillaNombre?: string;
  cliente: ClienteMantenimiento;
  piscinaId?: string;
  piscinaNombre?: string;
  frecuenciaVerano?: FrecuenciaLimpieza;
  frecuenciaInvierno?: FrecuenciaLimpieza;
  cuotaMensual: number;
  iva: number;
  validezDias: number;
  textos: TextosMantenimiento;
  estado: EstadoPresupuestoMantenimiento;
  /** Fecha del presupuesto (YYYY-MM-DD) */
  fecha: string;
  fechaCreacion?: string;
  fechaActualizacion?: string;
}

export const CLIENTE_VACIO: ClienteMantenimiento = { nombre: '', nif: '', direccion: '', telefono: '', email: '' };

const texto = (v: unknown): string => (typeof v === 'string' ? v : '');
const numero = (v: unknown, def: number): number => (typeof v === 'number' && isFinite(v) ? v : def);

/** Lee un documento aplicando valores por defecto a lo que falte. */
export function normalizarPresupuestoMantenimiento(id: string, d: any): PresupuestoMantenimiento {
  const c = d?.cliente ?? {};
  const t = d?.textos ?? {};
  const estado = ESTADOS_PM.some(e => e.valor === d?.estado) ? d.estado : 'borrador';
  return {
    id,
    numero: texto(d?.numero),
    plantillaId: d?.plantillaId || undefined,
    plantillaNombre: d?.plantillaNombre || undefined,
    cliente: {
      nombre: texto(c.nombre),
      nif: texto(c.nif),
      direccion: texto(c.direccion),
      telefono: texto(c.telefono),
      email: texto(c.email),
    },
    piscinaId: d?.piscinaId || undefined,
    piscinaNombre: d?.piscinaNombre || undefined,
    frecuenciaVerano: d?.frecuenciaVerano || undefined,
    frecuenciaInvierno: d?.frecuenciaInvierno || undefined,
    cuotaMensual: numero(d?.cuotaMensual, 0),
    iva: numero(d?.iva, 21),
    validezDias: numero(d?.validezDias, 30),
    textos: {
      ...TEXTOS_VACIOS,
      introduccion: texto(t.introduccion),
      servicios: Array.isArray(t.servicios) ? t.servicios.filter((s: unknown) => typeof s === 'string') : [],
      condiciones: texto(t.condiciones),
      formaPago: texto(t.formaPago),
      duracionContrato: texto(t.duracionContrato),
      notas: texto(t.notas),
      pie: texto(t.pie),
    },
    estado,
    fecha: texto(d?.fecha) || texto(d?.fechaCreacion).slice(0, 10),
    fechaCreacion: texto(d?.fechaCreacion) || undefined,
    fechaActualizacion: texto(d?.fechaActualizacion) || undefined,
  };
}

export function totalesMantenimiento(p: Pick<PresupuestoMantenimiento, 'cuotaMensual' | 'iva'>) {
  const base = Number(p.cuotaMensual) || 0;
  const iva = base * ((Number(p.iva) || 0) / 100);
  return { base, iva, mensual: base + iva, anualBase: base * 12, anual: (base + iva) * 12 };
}
