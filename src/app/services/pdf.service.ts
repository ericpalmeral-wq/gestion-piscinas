import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import jsPDF from 'jspdf';
import autoTable, { UserOptions } from 'jspdf-autotable';
import { AJUSTES_POR_DEFECTO, AjustesService, DatosEmpresa } from './ajustes.service';

type RGB = [number, number, number];

/** Paleta Gresite para documentos impresos. */
export const COLOR_PDF = {
  marca: [14, 110, 120] as RGB,
  carril: [11, 31, 36] as RGB,
  tinta: [11, 31, 36] as RGB,
  tinta2: [62, 84, 90] as RGB,
  tinta3: [104, 122, 128] as RGB,
  linea: [214, 226, 228] as RGB,
  suelo: [240, 247, 247] as RGB,
  ok: [127, 209, 216] as RGB,
  okTexto: [11, 76, 83] as RGB,
  warn: [224, 161, 0] as RGB,
  bad: [201, 58, 58] as RGB,
  off: [169, 182, 186] as RGB,
};

/** Documento en curso: el cursor vertical `y` avanza con cada bloque. */
export interface DocPdf {
  doc: jsPDF;
  y: number;
  ancho: number;
  alto: number;
  margen: number;
  empresa: DatosEmpresa;
}

const PIE = 18;

/**
 * Generación de PDF con la cabecera, el pie y la tipografía comunes
 * a informes y presupuestos.
 */
@Injectable({ providedIn: 'root' })
export class PdfService {
  private ajustes = inject(AjustesService);
  private logo: Promise<{ dataUrl: string; ratio: number } | null> | null = null;

  /** Crea el documento con cabecera de empresa y título. */
  async crearDocumento(titulo: string, subtitulo = ''): Promise<DocPdf> {
    const [ajustes, logo] = await Promise.all([
      firstValueFrom(this.ajustes.obtenerAjustes()).catch(() => AJUSTES_POR_DEFECTO),
      this.cargarLogo(),
    ]);
    const doc = new jsPDF();
    const d: DocPdf = {
      doc,
      y: 0,
      ancho: doc.internal.pageSize.getWidth(),
      alto: doc.internal.pageSize.getHeight(),
      margen: 18,
      empresa: ajustes.empresa,
    };

    // Banda de marca con línea de carril
    doc.setFillColor(...COLOR_PDF.marca);
    doc.rect(0, 0, d.ancho, 4, 'F');
    doc.setFillColor(...COLOR_PDF.carril);
    doc.rect(0, 4, d.ancho, 1.2, 'F');

    // Logo a la izquierda
    let altoCabecera = 30;
    if (logo) {
      const h = 22;
      const w = Math.min(h * logo.ratio, 70);
      doc.addImage(logo.dataUrl, 'PNG', d.margen, 10, w, w / logo.ratio);
      altoCabecera = Math.max(altoCabecera, 10 + w / logo.ratio);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(...COLOR_PDF.marca);
      doc.text(d.empresa.nombre || 'GestiPool', d.margen, 20);
    }

    // Datos de empresa a la derecha
    const lineas = [
      d.empresa.nombre,
      d.empresa.cif ? `CIF ${d.empresa.cif}` : '',
      d.empresa.direccion,
      [d.empresa.telefono, d.empresa.email].filter(Boolean).join(' · '),
      d.empresa.web,
    ].filter(Boolean);
    doc.setFontSize(8.5);
    let yEmp = 13;
    lineas.forEach((l, i) => {
      doc.setFont('helvetica', i === 0 ? 'bold' : 'normal');
      doc.setTextColor(...(i === 0 ? COLOR_PDF.tinta : COLOR_PDF.tinta3));
      doc.text(l, d.ancho - d.margen, yEmp, { align: 'right' });
      yEmp += 4.2;
    });

    d.y = Math.max(altoCabecera, yEmp) + 8;

    // Título del documento
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(...COLOR_PDF.tinta);
    doc.text(titulo, d.margen, d.y);
    d.y += 6;
    if (subtitulo) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(...COLOR_PDF.tinta3);
      doc.text(subtitulo, d.margen, d.y);
      d.y += 4;
    }
    d.y += 6;
    return d;
  }

  /** Salta de página si no caben `alto` mm. */
  asegurarEspacio(d: DocPdf, alto: number): void {
    if (d.y + alto > d.alto - PIE - 6) {
      d.doc.addPage();
      d.y = 20;
    }
  }

  /** Título de sección con una tesela de marca. */
  seccion(d: DocPdf, titulo: string): void {
    this.asegurarEspacio(d, 16);
    d.doc.setFillColor(...COLOR_PDF.marca);
    d.doc.rect(d.margen, d.y - 3.4, 3.4, 3.4, 'F');
    d.doc.setFont('helvetica', 'bold');
    d.doc.setFontSize(11);
    d.doc.setTextColor(...COLOR_PDF.tinta);
    d.doc.text(titulo, d.margen + 6, d.y);
    d.y += 6;
  }

  /** Pares etiqueta/valor en columnas. */
  pares(d: DocPdf, pares: [string, string][], columnas = 2): void {
    const anchoCol = (d.ancho - d.margen * 2) / columnas;
    for (let i = 0; i < pares.length; i += columnas) {
      this.asegurarEspacio(d, 12);
      let altoFila = 0;
      pares.slice(i, i + columnas).forEach(([etiqueta, valor], c) => {
        const x = d.margen + c * anchoCol;
        d.doc.setFont('helvetica', 'bold');
        d.doc.setFontSize(7.5);
        d.doc.setTextColor(...COLOR_PDF.tinta3);
        d.doc.text(etiqueta.toUpperCase(), x, d.y);
        d.doc.setFont('helvetica', 'normal');
        d.doc.setFontSize(10);
        d.doc.setTextColor(...COLOR_PDF.tinta);
        const lineas = d.doc.splitTextToSize(valor || '—', anchoCol - 4);
        d.doc.text(lineas, x, d.y + 4.6);
        altoFila = Math.max(altoFila, 4.6 + lineas.length * 4.4);
      });
      d.y += altoFila + 3;
    }
    d.y += 2;
  }

  /** Párrafo de texto corrido, con salto de página si hace falta. */
  parrafo(d: DocPdf, texto: string, tamano = 10): void {
    if (!texto) return;
    d.doc.setFont('helvetica', 'normal');
    d.doc.setFontSize(tamano);
    d.doc.setTextColor(...COLOR_PDF.tinta2);
    const lineas: string[] = d.doc.splitTextToSize(texto, d.ancho - d.margen * 2);
    const interlinea = tamano * 0.45;
    for (const linea of lineas) {
      this.asegurarEspacio(d, interlinea + 1);
      d.doc.text(linea, d.margen, d.y);
      d.y += interlinea;
    }
    d.y += 4;
  }

  /** Tabla con el estilo común; deja el cursor tras la tabla. */
  tabla(d: DocPdf, opciones: UserOptions): void {
    autoTable(d.doc, {
      startY: d.y,
      margin: { left: d.margen, right: d.margen, bottom: PIE + 6 },
      theme: 'plain',
      styles: {
        font: 'helvetica',
        fontSize: 9,
        textColor: COLOR_PDF.tinta,
        cellPadding: { top: 2.6, bottom: 2.6, left: 3, right: 3 },
        lineColor: COLOR_PDF.linea,
        lineWidth: { bottom: 0.2 },
        valign: 'middle',
      },
      headStyles: {
        fillColor: COLOR_PDF.suelo,
        textColor: COLOR_PDF.tinta3,
        fontStyle: 'bold',
        fontSize: 7.5,
      },
      ...opciones,
    });
    d.y = (d.doc as any).lastAutoTable.finalY + 8;
  }

  /** Añade el pie a todas las páginas y descarga el archivo. */
  guardar(d: DocPdf, nombreArchivo: string): void {
    const total = d.doc.getNumberOfPages();
    const generado = new Date().toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
    for (let p = 1; p <= total; p++) {
      d.doc.setPage(p);
      const y = d.alto - PIE + 8;
      d.doc.setDrawColor(...COLOR_PDF.linea);
      d.doc.setLineWidth(0.3);
      d.doc.line(d.margen, y - 5, d.ancho - d.margen, y - 5);
      d.doc.setFont('helvetica', 'normal');
      d.doc.setFontSize(7.5);
      d.doc.setTextColor(...COLOR_PDF.tinta3);
      d.doc.text([d.empresa.nombre, d.empresa.email].filter(Boolean).join(' · '), d.margen, y);
      d.doc.text(`Generado el ${generado}`, d.ancho / 2, y, { align: 'center' });
      d.doc.text(`Página ${p} de ${total}`, d.ancho - d.margen, y, { align: 'right' });
    }
    d.doc.save(nombreArchivo);
  }

  /** Nombre de archivo seguro a partir de un texto. */
  nombreArchivo(...partes: string[]): string {
    return (
      partes
        .filter(Boolean)
        .join('_')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^\w-]+/g, '_')
        .replace(/_+/g, '_')
        .slice(0, 80) + '.pdf'
    );
  }

  private cargarLogo(): Promise<{ dataUrl: string; ratio: number } | null> {
    this.logo ??= new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        // Se reduce a 600 px de ancho: en el PDF ocupa ~6 cm y así el archivo no pesa megas.
        const escala = Math.min(1, 600 / img.naturalWidth);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * escala);
        canvas.height = Math.round(img.naturalHeight * escala);
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({ dataUrl: canvas.toDataURL('image/png'), ratio: img.naturalWidth / img.naturalHeight });
      };
      img.onerror = () => resolve(null);
      img.src = 'assets/images/logo-ejl.png';
    });
    return this.logo;
  }
}
