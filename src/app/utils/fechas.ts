/** Utilidades de fecha compartidas. Las fechas se guardan como texto ISO o Date. */

export function aFecha(valor: Date | string | null | undefined): Date | null {
  if (!valor) return null;
  // 'YYYY-MM-DD' se interpreta en hora local (new Date() lo leería como UTC).
  const soloFecha = typeof valor === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor) : null;
  const d = soloFecha
    ? new Date(+soloFecha[1], +soloFecha[2] - 1, +soloFecha[3])
    : valor instanceof Date ? valor : new Date(valor);
  return isNaN(d.getTime()) ? null : d;
}

export function formatearFecha(valor: Date | string | null | undefined, vacio = '—'): string {
  const d = aFecha(valor);
  if (!d) return vacio;
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatearFechaLarga(valor: Date | string | null | undefined): string {
  const d = aFecha(valor);
  if (!d) return '—';
  return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Días completos transcurridos desde la fecha (negativo si es futura). */
export function diasDesde(valor: Date | string | null | undefined, hoy = new Date()): number | null {
  const d = aFecha(valor);
  if (!d) return null;
  const a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const b = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((b - a) / 86_400_000);
}

/** "hoy", "ayer", "hace 5 días", "en 3 días"… */
export function fechaRelativa(valor: Date | string | null | undefined, vacio = 'Sin registro'): string {
  const dias = diasDesde(valor);
  if (dias === null) return vacio;
  if (dias === 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias === -1) return 'mañana';
  if (dias > 1) return `hace ${dias} días`;
  return `en ${-dias} días`;
}

/** YYYY-MM-DD en hora local (para <input type="date">). */
export function hoyISO(fecha = new Date()): string {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Suma días o meses a una fecha; con meses, el 31 pasa al último día del mes si no existe. */
export function sumarPeriodo(fecha: Date, cantidad: number, unidad: 'dias' | 'meses'): Date {
  if (unidad === 'dias') return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + cantidad);
  const destino = new Date(fecha.getFullYear(), fecha.getMonth() + cantidad, 1);
  const ultimoDia = new Date(destino.getFullYear(), destino.getMonth() + 1, 0).getDate();
  destino.setDate(Math.min(fecha.getDate(), ultimoDia));
  return destino;
}

export function aInputFecha(valor: Date | string | null | undefined): string {
  const d = aFecha(valor);
  return d ? hoyISO(d) : '';
}

export function compararFechas(a: Date | string | null | undefined, b: Date | string | null | undefined): number {
  return (aFecha(a)?.getTime() ?? 0) - (aFecha(b)?.getTime() ?? 0);
}
