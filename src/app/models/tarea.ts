export type Recurrencia = 'diaria' | 'semanal' | 'quincenal' | 'mensual' | 'trimestral' | 'semestral' | 'anual';

export const RECURRENCIAS: { valor: Recurrencia; etiqueta: string }[] = [
  { valor: 'diaria', etiqueta: 'Cada día' },
  { valor: 'semanal', etiqueta: 'Cada semana' },
  { valor: 'quincenal', etiqueta: 'Cada 2 semanas' },
  { valor: 'mensual', etiqueta: 'Cada mes' },
  { valor: 'trimestral', etiqueta: 'Cada 3 meses' },
  { valor: 'semestral', etiqueta: 'Cada 6 meses' },
  { valor: 'anual', etiqueta: 'Cada año' },
];

export const ETIQUETA_RECURRENCIA: Record<Recurrencia, string> = Object.fromEntries(
  RECURRENCIAS.map(r => [r.valor, r.etiqueta]),
) as Record<Recurrencia, string>;

export interface Tarea {
  id?: string;
  piscinaId: string;
  /** Copia del nombre: el técnico asignado puede no tener acceso a la piscina. */
  piscinaNombre?: string;
  descripcion: string;
  estado: 'pendiente' | 'en progreso' | 'completada' | 'facturado';
  prioridad: 'baja' | 'media' | 'alta';
  fechaCreacion: string;
  fechaVencimiento: string;
  /** Nombre visible de quien se encarga. */
  responsable?: string;
  /** Email del técnico asignado (id de su ficha en usuarios). */
  tecnicoId?: string;
  /** Si se repite: al completarla se crea la siguiente. */
  recurrencia?: Recurrencia | null;
  /** Id de la siguiente repetición ya creada, para no duplicarla si se reabre y se vuelve a completar. */
  siguienteId?: string;
  /** Id de la repetición anterior, si esta se creó al completar aquélla. */
  anteriorId?: string;
  resolucion?: string;
  /** Día en que se facturó (YYYY-MM-DD). Las facturadas antes de existir este campo no lo tienen. */
  fechaFacturacion?: string;
  /** Presupuesto aceptado del que sale esta tarea. */
  presupuestoId?: string;
}
