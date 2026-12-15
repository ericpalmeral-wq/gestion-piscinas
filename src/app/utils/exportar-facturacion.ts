import { Tarea } from '../models/tarea';
import { Piscina, ETIQUETA_FORMA_PAGO } from '../models/piscina';
import { Presupuesto } from '../models/presupuesto';
import { totalesPresupuesto } from '../services/presupuesto-pdf.service';
import { aFecha } from './fechas';

/**
 * CSV de tareas facturadas para importarlo en un programa de facturas.
 * Formato pensado para Excel y los programas españoles: separador «;», decimales con coma,
 * fechas DD/MM/AAAA, UTF-8 con BOM (para que Excel lea bien los acentos) y saltos CRLF.
 * Una fila por tarea; los importes solo salen si la tarea viene de un presupuesto aceptado.
 */

export const COLUMNAS_FACTURACION = [
  'Fecha facturación',
  'Fecha trabajo',
  'Cliente',
  'CIF/NIF',
  'Piscina',
  'Dirección',
  'Forma de pago',
  'Concepto',
  'Detalle',
  'Técnico',
  'Base imponible',
  'IVA %',
  'Cuota IVA',
  'Total',
  'Id tarea',
] as const;

export interface DatosFacturacion {
  piscinas: Map<string, Pick<Piscina, 'nombre' | 'ubicacion' | 'cif' | 'clienteNombre' | 'formaPago'>>;
  presupuestos: Map<string, Pick<Presupuesto, 'descripcion' | 'lineas' | 'iva'>>;
  ivaPorDefecto: number;
  nombreTecnico: (email: string) => string;
}

/** Día en que se facturó; las antiguas no lo guardaban y se usa el del trabajo. */
export function fechaDeFacturacion(t: Tarea): string {
  return t.fechaFacturacion || t.fechaVencimiento || '';
}

function fechaES(valor: string | undefined): string {
  const d = aFecha(valor);
  if (!d) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function importe(n: number | undefined): string {
  if (n === undefined || !isFinite(n)) return '';
  return n.toFixed(2).replace('.', ',');
}

/** Una línea de texto: los programas de facturas no suelen aceptar saltos dentro de un campo. */
function enLinea(texto: string | undefined): string {
  return (texto ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).join(' / ');
}

function celda(valor: string): string {
  // Evita que Excel interprete como fórmula un texto que empiece por = + - @.
  const seguro = /^[=+\-@]/.test(valor) ? `'${valor}` : valor;
  return /[;"\r\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

export function filaFacturacion(t: Tarea, datos: DatosFacturacion): string[] {
  const piscina = datos.piscinas.get(t.piscinaId);
  const presupuesto = t.presupuestoId ? datos.presupuestos.get(t.presupuestoId) : undefined;
  const totales = presupuesto ? totalesPresupuesto(presupuesto, datos.ivaPorDefecto) : null;
  const concepto = presupuesto?.descripcion?.trim() || enLinea(t.descripcion);
  const detalle = presupuesto
    ? (presupuesto.lineas ?? [])
        .filter(l => (l.descripcion ?? '').trim())
        .map(l => `${(Number(l.cantidad) || 0).toLocaleString('es-ES')} x ${l.descripcion.trim()}`)
        .join(' / ')
    : enLinea(t.resolucion);
  return [
    fechaES(fechaDeFacturacion(t)),
    fechaES(t.fechaVencimiento),
    piscina?.clienteNombre ?? '',
    piscina?.cif ?? '',
    piscina?.nombre ?? t.piscinaNombre ?? '',
    piscina?.ubicacion ?? '',
    piscina?.formaPago ? ETIQUETA_FORMA_PAGO[piscina.formaPago] : '',
    concepto,
    detalle,
    t.tecnicoId ? datos.nombreTecnico(t.tecnicoId) : t.responsable ?? '',
    importe(totales?.base),
    totales ? String(totales.tipo).replace('.', ',') : '',
    importe(totales?.iva),
    importe(totales?.total),
    t.id ?? '',
  ];
}

export function csvFacturacion(tareas: Tarea[], datos: DatosFacturacion): string {
  const filas = [Array.from(COLUMNAS_FACTURACION), ...tareas.map(t => filaFacturacion(t, datos))];
  return '﻿' + filas.map(f => f.map(celda).join(';')).join('\r\n') + '\r\n';
}

/** Descarga el texto como archivo .csv en el navegador. */
export function descargarCsv(nombreArchivo: string, contenido: string): void {
  const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
