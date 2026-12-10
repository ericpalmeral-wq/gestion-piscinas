import { FRECUENCIAS_LIMPIEZA, FrecuenciaLimpieza, Piscina } from '../models/piscina';
import { TemporadaVerano } from '../services/ajustes.service';
import { diasDesde } from './fechas';

export type Temporada = 'verano' | 'invierno';

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export function nombreMes(mes: number): string {
  return MESES[(mes - 1 + 12) % 12];
}

export const OPCIONES_MESES = MESES.map((nombre, i) => ({ valor: i + 1, nombre }));

/** Temporada en una fecha. Admite veranos que cruzan el año (p. ej. noviembre–marzo). */
export function temporadaActual(verano: TemporadaVerano, fecha = new Date()): Temporada {
  const mes = fecha.getMonth() + 1;
  const { mesInicio, mesFin } = verano;
  const enVerano = mesInicio <= mesFin ? mes >= mesInicio && mes <= mesFin : mes >= mesInicio || mes <= mesFin;
  return enVerano ? 'verano' : 'invierno';
}

export function descripcionTemporada(verano: TemporadaVerano): string {
  return `Verano de ${nombreMes(verano.mesInicio)} a ${nombreMes(verano.mesFin)}`;
}

export function infoFrecuencia(valor: FrecuenciaLimpieza | undefined | null) {
  return FRECUENCIAS_LIMPIEZA.find((f) => f.valor === valor) ?? null;
}

export function etiquetaFrecuencia(valor: FrecuenciaLimpieza | undefined | null, corta = false): string {
  const f = infoFrecuencia(valor);
  if (!f) return 'Sin definir';
  return corta ? f.corta : f.etiqueta;
}

/** Frecuencia que aplica hoy a la piscina. */
export function frecuenciaActual(
  piscina: Pick<Piscina, 'frecuenciaVerano' | 'frecuenciaInvierno'>,
  verano: TemporadaVerano,
  fecha = new Date(),
): FrecuenciaLimpieza | undefined {
  return temporadaActual(verano, fecha) === 'verano' ? piscina.frecuenciaVerano : piscina.frecuenciaInvierno;
}

/** Días que faltan (negativo = retraso) para la próxima limpieza según la frecuencia vigente. */
export function diasParaLimpieza(piscina: Piscina, verano: TemporadaVerano, hoy = new Date()): number | null {
  const f = infoFrecuencia(frecuenciaActual(piscina, verano, hoy));
  const transcurridos = diasDesde(piscina.ultimaLimpieza, hoy);
  if (!f || transcurridos === null) return null;
  return f.dias - transcurridos;
}

/** La limpieza va con retraso respecto a la frecuencia de la temporada actual. */
export function limpiezaVencida(piscina: Piscina, verano: TemporadaVerano, hoy = new Date()): boolean {
  if (piscina.estado === 'cerrada') return false;
  const dias = diasParaLimpieza(piscina, verano, hoy);
  return dias !== null && dias < 0;
}
