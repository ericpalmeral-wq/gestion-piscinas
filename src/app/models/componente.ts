import { NombreIcono } from '../shared/ui/icon.component';

/** Tipos de equipo que se registran en una piscina. */
export type TipoComponente =
  | 'filtro'
  | 'bomba'
  | 'clorador'
  | 'dosificador'
  | 'cuadro'
  | 'foco'
  | 'skimmer'
  | 'otro';

export type EstadoComponente = 'ok' | 'revisar' | 'averiado' | 'sustituido';

export type TipoIntervencion = 'revision' | 'reparacion' | 'sustitucion' | 'limpieza' | 'instalacion';

/**
 * Equipo instalado en una piscina.
 * Firestore: piscinas/{piscinaId}/componentes/{id}
 */
export interface Componente {
  id?: string;
  piscinaId: string;
  tipo: TipoComponente;
  nombre: string;
  marca?: string;
  modelo?: string;
  numeroSerie?: string;
  /** Fechas como ISO 'YYYY-MM-DD' o null */
  fechaInstalacion?: string | null;
  garantiaHasta?: string | null;
  proximaRevision?: string | null;
  estado: EstadoComponente;
  notas?: string;
  ultimaIntervencion?: string | null;
  fechaCreacion: string;
  fechaActualizacion: string;
}

/**
 * Registro de trabajo sobre un componente.
 * Firestore: piscinas/{piscinaId}/componentes/{componenteId}/intervenciones/{id}
 */
export interface Intervencion {
  id?: string;
  fecha: string;
  tipo: TipoIntervencion;
  descripcion: string;
  tecnicoId?: string;
  tecnicoNombre?: string;
  coste?: number | null;
  /** Estado en que quedó el componente tras la intervención */
  estadoResultante?: EstadoComponente;
}

export const TIPOS_COMPONENTE: { valor: TipoComponente; etiqueta: string; icono: NombreIcono }[] = [
  { valor: 'filtro', etiqueta: 'Filtro', icono: 'filtro' },
  { valor: 'bomba', etiqueta: 'Bomba / motor', icono: 'motor' },
  { valor: 'clorador', etiqueta: 'Clorador salino', icono: 'quimico' },
  { valor: 'dosificador', etiqueta: 'Dosificador', icono: 'gota' },
  { valor: 'cuadro', etiqueta: 'Cuadro eléctrico', icono: 'electrico' },
  { valor: 'foco', etiqueta: 'Foco', icono: 'foco' },
  { valor: 'skimmer', etiqueta: 'Skimmer', icono: 'capas' },
  { valor: 'otro', etiqueta: 'Otro', icono: 'engranaje' },
];

export const ESTADOS_COMPONENTE: { valor: EstadoComponente; etiqueta: string; badge: string }[] = [
  { valor: 'ok', etiqueta: 'Funciona', badge: 'badge-ok' },
  { valor: 'revisar', etiqueta: 'Revisar', badge: 'badge-warn' },
  { valor: 'averiado', etiqueta: 'Averiado', badge: 'badge-bad' },
  { valor: 'sustituido', etiqueta: 'Sustituido', badge: 'badge-off' },
];

export const TIPOS_INTERVENCION: { valor: TipoIntervencion; etiqueta: string }[] = [
  { valor: 'revision', etiqueta: 'Revisión' },
  { valor: 'limpieza', etiqueta: 'Limpieza' },
  { valor: 'reparacion', etiqueta: 'Reparación' },
  { valor: 'sustitucion', etiqueta: 'Sustitución' },
  { valor: 'instalacion', etiqueta: 'Instalación' },
];

export function infoTipoComponente(tipo: TipoComponente | undefined) {
  return TIPOS_COMPONENTE.find(t => t.valor === tipo) ?? TIPOS_COMPONENTE[TIPOS_COMPONENTE.length - 1];
}

export function infoEstadoComponente(estado: EstadoComponente | undefined) {
  return ESTADOS_COMPONENTE.find(e => e.valor === estado) ?? ESTADOS_COMPONENTE[0];
}

export function etiquetaIntervencion(tipo: TipoIntervencion | undefined): string {
  return TIPOS_INTERVENCION.find(t => t.valor === tipo)?.etiqueta ?? 'Intervención';
}

/** Normaliza un documento leído de Firestore: todo campo ausente recibe un valor por defecto. */
export function normalizarComponente(id: string, piscinaId: string, d: Record<string, any>): Componente {
  return {
    id,
    piscinaId: d['piscinaId'] || piscinaId,
    tipo: d['tipo'] || 'otro',
    nombre: d['nombre'] || '',
    marca: d['marca'] || '',
    modelo: d['modelo'] || '',
    numeroSerie: d['numeroSerie'] || '',
    fechaInstalacion: d['fechaInstalacion'] || null,
    garantiaHasta: d['garantiaHasta'] || null,
    proximaRevision: d['proximaRevision'] || null,
    estado: d['estado'] || 'ok',
    notas: d['notas'] || '',
    ultimaIntervencion: d['ultimaIntervencion'] || null,
    fechaCreacion: d['fechaCreacion'] || '',
    fechaActualizacion: d['fechaActualizacion'] || '',
  };
}
