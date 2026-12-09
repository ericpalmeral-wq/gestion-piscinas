import { Injectable, inject } from '@angular/core';
import { COLOR_PDF, DocPdf, PdfService } from './pdf.service';
import { Presupuesto } from '../models/presupuesto';
import { PresupuestoMantenimiento, totalesMantenimiento } from '../models/presupuesto-mantenimiento';
import { formatearEuros } from '../utils/piscina-estado';
import { formatearFecha } from '../utils/fechas';
import { contextoDe, fechaDocumento, resolverTexto } from '../utils/plantilla';
import { etiquetaFrecuencia } from '../utils/temporada';

/** Totales de un presupuesto por líneas. */
export function totalesPresupuesto(p: Pick<Presupuesto, 'lineas' | 'iva'>, ivaPorDefecto: number) {
  const base = (p.lineas ?? []).reduce((acc, l) => acc + (Number(l.cantidad) || 0) * (Number(l.precioUnitario) || 0), 0);
  const tipo = p.iva ?? ivaPorDefecto;
  const iva = base * (tipo / 100);
  return { base, tipo, iva, total: base + iva };
}

@Injectable({ providedIn: 'root' })
export class PresupuestoPdfService {
  private pdf = inject(PdfService);

  /** Presupuesto por líneas (obra, reparación, material). */
  async descargarPresupuesto(
    p: Presupuesto,
    piscina: { nombre: string; ubicacion?: string } | null,
    ivaPorDefecto: number,
  ): Promise<void> {
    const d = await this.pdf.crearDocumento('Presupuesto', formatearFecha(p.fechaCreacion));
    const t = totalesPresupuesto(p, ivaPorDefecto);

    this.pdf.pares(d, [
      ['Piscina', piscina?.nombre ?? '—'],
      ['Ubicación', piscina?.ubicacion ?? '—'],
      ['Fecha', formatearFecha(p.fechaCreacion)],
      ['Estado', p.estado === 'aceptado' ? 'Aceptado' : 'Pendiente de aceptación'],
    ]);

    if (p.descripcion) {
      this.pdf.seccion(d, 'Descripción');
      this.pdf.parrafo(d, p.descripcion);
    }

    this.pdf.seccion(d, 'Detalle');
    this.pdf.tabla(d, {
      head: [['Concepto', 'Cant.', 'Precio', 'Importe']],
      body: (p.lineas ?? []).map(l => [
        l.descripcion || '—',
        String(l.cantidad ?? ''),
        formatearEuros(l.precioUnitario),
        formatearEuros((Number(l.cantidad) || 0) * (Number(l.precioUnitario) || 0)),
      ]),
      columnStyles: {
        1: { halign: 'right', cellWidth: 18 },
        2: { halign: 'right', cellWidth: 30 },
        3: { halign: 'right', cellWidth: 32 },
      },
      didParseCell: c => {
        if (c.section === 'head' && c.column.index > 0) c.cell.styles.halign = 'right';
      },
    });

    this.totales(d, [
      ['Base imponible', formatearEuros(t.base)],
      [`IVA (${t.tipo} %)`, formatearEuros(t.iva)],
    ], ['Total', formatearEuros(t.total)]);

    this.pdf.guardar(d, this.pdf.nombreArchivo('Presupuesto', piscina?.nombre ?? '', p.fechaCreacion?.slice(0, 10) ?? ''));
  }

  /** Presupuesto de mantenimiento con cuota mensual, a partir de sus textos. */
  async descargarMantenimiento(p: PresupuestoMantenimiento): Promise<void> {
    const ctx = contextoDe(p);
    const r = (s: string) => resolverTexto(s, ctx);
    const t = totalesMantenimiento(p);

    const d = await this.pdf.crearDocumento(
      'Presupuesto de mantenimiento',
      [p.numero, fechaDocumento(p.fecha)].filter(Boolean).join(' · '),
    );

    this.pdf.seccion(d, 'Cliente');
    this.pdf.pares(d, [
      ['Nombre', p.cliente.nombre],
      ['NIF / CIF', p.cliente.nif],
      ['Dirección', p.cliente.direccion],
      ['Contacto', [p.cliente.telefono, p.cliente.email].filter(Boolean).join(' · ')],
      ...(p.piscinaNombre ? [['Piscina', p.piscinaNombre] as [string, string]] : []),
      ...(p.frecuenciaVerano || p.frecuenciaInvierno
        ? [['Limpiezas', `Verano: ${etiquetaFrecuencia(p.frecuenciaVerano, true)} · Invierno: ${etiquetaFrecuencia(p.frecuenciaInvierno, true)}`] as [string, string]]
        : []),
    ]);

    if (p.textos.introduccion) this.pdf.parrafo(d, r(p.textos.introduccion));

    const servicios = p.textos.servicios.map(r).filter(s => s.trim());
    if (servicios.length) {
      this.pdf.seccion(d, 'Servicios incluidos');
      this.lista(d, servicios);
    }

    this.pdf.seccion(d, 'Importe');
    this.pdf.tabla(d, {
      head: [['Concepto', 'Mensual', 'Anual (12 cuotas)']],
      body: [
        ['Cuota de mantenimiento', formatearEuros(t.base), formatearEuros(t.anualBase)],
        [`IVA (${p.iva} %)`, formatearEuros(t.iva), formatearEuros(t.iva * 12)],
      ],
      foot: [['Total IVA incluido', formatearEuros(t.mensual), formatearEuros(t.anual)]],
      footStyles: { fontStyle: 'bold', fontSize: 10.5, textColor: COLOR_PDF.tinta, fillColor: COLOR_PDF.suelo },
      columnStyles: { 1: { halign: 'right', cellWidth: 36 }, 2: { halign: 'right', cellWidth: 44 } },
      didParseCell: c => {
        if (c.section !== 'body' && c.column.index > 0) c.cell.styles.halign = 'right';
      },
    });

    const bloques: [string, string][] = [
      ['Condiciones', p.textos.condiciones],
      ['Forma de pago', p.textos.formaPago],
      ['Duración del contrato', p.textos.duracionContrato],
      ['Observaciones', p.textos.notas],
    ];
    for (const [titulo, texto] of bloques) {
      if (!texto.trim()) continue;
      this.pdf.seccion(d, titulo);
      this.pdf.parrafo(d, r(texto));
    }

    // Conformidad
    this.pdf.asegurarEspacio(d, 40);
    d.y += 6;
    const mitad = (d.ancho - d.margen * 2) / 2;
    d.doc.setDrawColor(...COLOR_PDF.linea);
    d.doc.setLineWidth(0.3);
    [0, 1].forEach(i => {
      const x = d.margen + i * mitad;
      d.doc.line(x, d.y + 18, x + mitad - 12, d.y + 18);
      d.doc.setFont('helvetica', 'normal');
      d.doc.setFontSize(8);
      d.doc.setTextColor(...COLOR_PDF.tinta3);
      d.doc.text(i === 0 ? `Por ${d.empresa.nombre || 'la empresa'}` : 'Conforme, el cliente', x, d.y + 23);
    });
    d.y += 32;

    if (p.textos.pie) this.pdf.parrafo(d, r(p.textos.pie), 8.5);

    this.pdf.guardar(d, this.pdf.nombreArchivo(p.numero || 'Mantenimiento', p.cliente.nombre));
  }

  private lista(d: DocPdf, items: string[]): void {
    const ancho = d.ancho - d.margen * 2 - 6;
    d.doc.setFont('helvetica', 'normal');
    d.doc.setFontSize(10);
    for (const item of items) {
      const lineas: string[] = d.doc.splitTextToSize(item, ancho);
      this.pdf.asegurarEspacio(d, lineas.length * 4.6 + 2);
      d.doc.setFillColor(...COLOR_PDF.marca);
      d.doc.rect(d.margen + 0.6, d.y - 2.4, 1.8, 1.8, 'F');
      d.doc.setTextColor(...COLOR_PDF.tinta2);
      d.doc.text(lineas, d.margen + 6, d.y);
      d.y += lineas.length * 4.6 + 1.6;
    }
    d.y += 4;
  }

  private totales(d: DocPdf, filas: [string, string][], total: [string, string]): void {
    this.pdf.asegurarEspacio(d, filas.length * 6 + 16);
    const xEtiqueta = d.ancho - d.margen - 40;
    const xValor = d.ancho - d.margen;
    d.doc.setFontSize(9.5);
    for (const [k, v] of filas) {
      d.doc.setFont('helvetica', 'normal');
      d.doc.setTextColor(...COLOR_PDF.tinta2);
      d.doc.text(k, xEtiqueta, d.y, { align: 'right' });
      d.doc.setTextColor(...COLOR_PDF.tinta);
      d.doc.text(v, xValor, d.y, { align: 'right' });
      d.y += 6;
    }
    d.doc.setDrawColor(...COLOR_PDF.marca);
    d.doc.setLineWidth(0.6);
    d.doc.line(xEtiqueta - 30, d.y - 2, xValor, d.y - 2);
    d.y += 4;
    d.doc.setFont('helvetica', 'bold');
    d.doc.setFontSize(12);
    d.doc.setTextColor(...COLOR_PDF.tinta);
    d.doc.text(total[0], xEtiqueta, d.y, { align: 'right' });
    d.doc.text(total[1], xValor, d.y, { align: 'right' });
    d.y += 10;
  }
}
