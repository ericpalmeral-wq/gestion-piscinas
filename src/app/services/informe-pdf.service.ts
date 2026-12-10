import { Injectable, inject } from '@angular/core';
import { Informe } from '../models/informe';
import { formatearFecha } from '../utils/fechas';
import { COLOR_PDF, PdfService } from './pdf.service';

type Estado = 'bien' | 'regular' | 'mal';

const ETIQUETA: Record<Estado, string> = { bien: 'Bien', regular: 'Regular', mal: 'Mal' };
const FONDO: Record<Estado, [number, number, number]> = {
  bien: COLOR_PDF.ok,
  regular: COLOR_PDF.warn,
  mal: COLOR_PDF.bad,
};
const TEXTO: Record<Estado, [number, number, number]> = {
  bien: COLOR_PDF.okTexto,
  regular: COLOR_PDF.tinta,
  mal: [255, 255, 255],
};

/** PDF del informe técnico de una piscina. */
@Injectable({ providedIn: 'root' })
export class InformePdfService {
  private pdf = inject(PdfService);

  async descargar(informe: Informe, piscina: { nombre: string; ubicacion?: string }): Promise<void> {
    const d = await this.pdf.crearDocumento('Informe técnico', piscina.nombre);
    const { doc } = d;
    const lineas = informe.lineas ?? [];
    const cuenta = {
      bien: lineas.filter(l => l.estado === 'bien').length,
      regular: lineas.filter(l => l.estado === 'regular').length,
      mal: lineas.filter(l => l.estado === 'mal').length,
    };

    // Estado general: tesela grande + recuento
    const estado = (informe.estadoGeneral ?? 'bien') as Estado;
    const anchoUtil = d.ancho - d.margen * 2;
    doc.setFillColor(...COLOR_PDF.suelo);
    doc.roundedRect(d.margen, d.y, anchoUtil, 20, 1.5, 1.5, 'F');
    doc.setFillColor(...FONDO[estado]);
    doc.roundedRect(d.margen + 4, d.y + 4, 12, 12, 0.8, 0.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR_PDF.tinta3);
    doc.text('ESTADO GENERAL', d.margen + 21, d.y + 8.5);
    doc.setFontSize(14);
    doc.setTextColor(...COLOR_PDF.tinta);
    doc.text(ETIQUETA[estado], d.margen + 21, d.y + 15);

    const recuento: [Estado, number][] = [
      ['bien', cuenta.bien],
      ['regular', cuenta.regular],
      ['mal', cuenta.mal],
    ];
    let x = d.ancho - d.margen - 4;
    for (const [e, n] of [...recuento].reverse()) {
      const w = 28;
      x -= w;
      doc.setFillColor(...FONDO[e]);
      doc.roundedRect(x, d.y + 4, w - 2, 12, 0.8, 0.8, 'F');
      doc.setTextColor(...TEXTO[e]);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(`${n} ${ETIQUETA[e].toLowerCase()}`, x + (w - 2) / 2, d.y + 11.4, { align: 'center' });
    }
    d.y += 28;

    this.pdf.pares(
      d,
      [
        ['Piscina', piscina.nombre],
        ['Ubicación', piscina.ubicacion ?? ''],
        ['Fecha del informe', formatearFecha(informe.fechaCreacion)],
        ['Última actualización', formatearFecha(informe.fechaActualizacion)],
      ],
      2,
    );

    if (informe.observacion?.trim()) {
      this.pdf.seccion(d, 'Observaciones');
      this.pdf.parrafo(d, informe.observacion.trim());
    }

    this.pdf.seccion(d, `Puntos revisados (${lineas.length})`);
    if (lineas.length === 0) {
      this.pdf.parrafo(d, 'Sin puntos registrados.');
    } else {
      this.pdf.tabla(d, {
        head: [['#', 'Punto revisado', 'Observación', 'Estado']],
        body: lineas.map((l, i) => [
          String(i + 1),
          l.descripcion,
          l.observacion?.trim() ?? '',
          ETIQUETA[(l.estado ?? 'bien') as Estado],
        ]),
        columnStyles: {
          0: { cellWidth: 10, halign: 'center', textColor: COLOR_PDF.tinta3 },
          1: { cellWidth: 62, fontStyle: 'bold' },
          2: { textColor: COLOR_PDF.tinta2 },
          3: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
        },
        didParseCell: data => {
          if (data.section !== 'body') return;
          const e = (lineas[data.row.index]?.estado ?? 'bien') as Estado;
          if (data.column.index === 3) {
            data.cell.styles.fillColor = FONDO[e];
            data.cell.styles.textColor = TEXTO[e];
          }
        },
      });
    }

    this.pdf.guardar(d, this.pdf.nombreArchivo('Informe', piscina.nombre, informe.fechaActualizacion?.slice(0, 10) ?? ''));
  }
}
