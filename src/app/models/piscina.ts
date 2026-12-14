/** Frecuencia de limpieza de una temporada. */
export type FrecuenciaLimpieza = '1-semana' | '2-semana' | '2-mes' | '1-mes';

export const FRECUENCIAS_LIMPIEZA: { valor: FrecuenciaLimpieza; etiqueta: string; corta: string; dias: number }[] = [
  { valor: '2-semana', etiqueta: '2 veces por semana', corta: '2 / semana', dias: 4 },
  { valor: '1-semana', etiqueta: '1 vez por semana', corta: '1 / semana', dias: 7 },
  { valor: '2-mes', etiqueta: '2 veces al mes', corta: '2 / mes', dias: 15 },
  { valor: '1-mes', etiqueta: '1 vez al mes', corta: '1 / mes', dias: 30 },
];

/** Cómo paga el cliente la cuota. */
export type FormaPago = 'mano' | 'banco';

export const FORMAS_PAGO: { valor: FormaPago; etiqueta: string }[] = [
  { valor: 'mano', etiqueta: 'En mano' },
  { valor: 'banco', etiqueta: 'Bancario' },
];

export const ETIQUETA_FORMA_PAGO: Record<FormaPago, string> = { mano: 'En mano', banco: 'Bancario' };

export const TIPOS_PISCINA: { valor: 'comunidad' | 'privada'; etiqueta: string }[] = [
  { valor: 'comunidad', etiqueta: 'Comunidad' },
  { valor: 'privada', etiqueta: 'Privada' },
];

/**
 * Interfaz que representa una Piscina en el sistema GestiPool
 */
export interface Piscina {
  id?: string;
  nombre: string;
  ubicacion: string;
  capacidadLitros: number;
  profundidadMaxima: number;
  estado: 'abierta' | 'cerrada';
  fechaCreacion: Date;
  ultimaLimpieza: Date;
  fechaApertura?: Date | null;
  fechaCierre?: Date | null;
  /** Sin lectura: undefined (no 0, que se vería como «fuera de rango»). */
  nivelCloro?: number;
  pHAgua?: number;
  horasFiltracion: number;
  consumoSemanal: number;
  algibonL?: number;
  bajaPHL?: number;
  cif: string;
  tipo: 'comunidad' | 'privada';
  observaciones?: string;
  tecnicosAsignados?: string[];
  clienteId?: string;
  clienteNombre?: string;
  cuota?: number;
  /** Cómo paga la cuota: en mano o por banco. Sin indicar en las piscinas antiguas. */
  formaPago?: FormaPago | null;
  /** Frecuencia de limpieza en temporada de verano */
  frecuenciaVerano?: FrecuenciaLimpieza;
  /** Frecuencia de limpieza en temporada de invierno */
  frecuenciaInvierno?: FrecuenciaLimpieza;
}

/**
 * Clase para trabajar con objetos Piscina
 */
export class PiscinaData implements Piscina {
  id?: string;
  nombre: string;
  ubicacion: string;
  capacidadLitros: number;
  profundidadMaxima: number;
  estado: 'abierta' | 'cerrada';
  fechaCreacion: Date;
  ultimaLimpieza: Date;
  fechaApertura?: Date | null;
  fechaCierre?: Date | null;
  /** Sin lectura: undefined (no 0, que se vería como «fuera de rango»). */
  nivelCloro?: number;
  pHAgua?: number;
  horasFiltracion: number;
  consumoSemanal: number;
  algibonL?: number;
  bajaPHL?: number;
  cif: string;
  tipo: 'comunidad' | 'privada';
  observaciones?: string;
  tecnicosAsignados: string[];
  clienteId?: string;
  clienteNombre?: string;
  cuota?: number;
  formaPago?: FormaPago | null;
  frecuenciaVerano?: FrecuenciaLimpieza;
  frecuenciaInvierno?: FrecuenciaLimpieza;

  constructor(data: Piscina) {
    this.id = data.id;
    this.nombre = data.nombre;
    this.ubicacion = data.ubicacion;
    this.capacidadLitros = data.capacidadLitros;
    this.profundidadMaxima = data.profundidadMaxima;
    this.estado = data.estado;
    this.fechaCreacion = data.fechaCreacion;
    this.ultimaLimpieza = data.ultimaLimpieza;
    this.fechaApertura = data.fechaApertura;
    this.fechaCierre = data.fechaCierre;
    this.nivelCloro = data.nivelCloro;
    this.pHAgua = data.pHAgua;
    this.horasFiltracion = data.horasFiltracion;
    this.consumoSemanal = data.consumoSemanal;
    this.algibonL = data.algibonL ?? 0;
    this.bajaPHL = data.bajaPHL ?? 0;
    this.cif = data.cif;
    this.tipo = data.tipo;
    this.observaciones = data.observaciones;
    this.tecnicosAsignados = data.tecnicosAsignados || [];
    this.clienteId = data.clienteId;
    this.clienteNombre = data.clienteNombre;
    this.cuota = data.cuota;
    this.formaPago = data.formaPago ?? null;
    this.frecuenciaVerano = data.frecuenciaVerano;
    this.frecuenciaInvierno = data.frecuenciaInvierno;
  }

  /**
   * Verifica si la piscina necesita mantenimiento
   */
  necesitaMantenimiento(): boolean {
    // Una lectura que falta no cuenta como mala (mismo criterio que utils/piscina-estado.ts).
    const fuera = (v: number | undefined, min: number, max: number) => v !== undefined && (v < min || v > max);
    return fuera(this.nivelCloro, 0.5, 3.0) || fuera(this.pHAgua, 7.2, 7.8);
  }
}
