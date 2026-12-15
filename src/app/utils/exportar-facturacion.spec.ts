import { Tarea } from '../models/tarea';
import { COLUMNAS_FACTURACION, csvFacturacion, DatosFacturacion, fechaDeFacturacion, filaFacturacion } from './exportar-facturacion';

const base: Tarea = {
  id: 't-1',
  piscinaId: 'p-1',
  descripcion: 'Presupuesto aceptado: Cambio de bomba\n- 1 × Bomba (300,00 €)',
  estado: 'facturado',
  prioridad: 'media',
  fechaCreacion: '2026-12-01T10:00:00.000Z',
  fechaVencimiento: '2026-12-05',
  fechaFacturacion: '2026-12-10',
  tecnicoId: 'tec@x.es',
  presupuestoId: 'pr-1',
};

const datos: DatosFacturacion = {
  piscinas: new Map([['p-1', { nombre: 'Chalet; Martínez', ubicacion: 'C/ Mar 1', cif: '48123456Z', clienteNombre: 'Ana "La jefa"', formaPago: 'banco' as const }]]),
  presupuestos: new Map([['pr-1', {
    descripcion: 'Cambio de bomba',
    lineas: [
      { descripcion: 'Bomba', cantidad: 1, precioUnitario: 300, total: 300 },
      { descripcion: 'Mano de obra', cantidad: 1.5, precioUnitario: 40, total: 60 },
    ],
    iva: undefined,
  }]]),
  ivaPorDefecto: 21,
  nombreTecnico: () => 'Laura',
};

describe('filaFacturacion', () => {
  it('rellena cliente, fechas en español e importes del presupuesto con el IVA por defecto', () => {
    const fila = filaFacturacion(base, datos);
    const col = (n: (typeof COLUMNAS_FACTURACION)[number]) => fila[COLUMNAS_FACTURACION.indexOf(n)];
    expect(col('Fecha facturación')).toBe('10/12/2026');
    expect(col('Fecha trabajo')).toBe('05/12/2026');
    expect(col('CIF/NIF')).toBe('48123456Z');
    expect(col('Forma de pago')).toBe('Bancario');
    expect(col('Concepto')).toBe('Cambio de bomba');
    expect(col('Detalle')).toBe('1 x Bomba / 1,5 x Mano de obra');
    expect(col('Técnico')).toBe('Laura');
    expect(col('Base imponible')).toBe('360,00');
    expect(col('IVA %')).toBe('21');
    expect(col('Cuota IVA')).toBe('75,60');
    expect(col('Total')).toBe('435,60');
  });

  it('sin presupuesto deja los importes vacíos y pone la descripción en una línea', () => {
    const fila = filaFacturacion({ ...base, presupuestoId: undefined, descripcion: 'Limpiar\nfondo', resolucion: 'Hecho' }, datos);
    expect(fila[COLUMNAS_FACTURACION.indexOf('Concepto')]).toBe('Limpiar / fondo');
    expect(fila[COLUMNAS_FACTURACION.indexOf('Detalle')]).toBe('Hecho');
    expect(fila[COLUMNAS_FACTURACION.indexOf('Total')]).toBe('');
  });
});

describe('fechaDeFacturacion', () => {
  it('usa la fecha del trabajo en las facturadas antiguas', () => {
    expect(fechaDeFacturacion({ ...base, fechaFacturacion: undefined })).toBe('2026-12-05');
  });
});

describe('csvFacturacion', () => {
  it('lleva BOM, separador ; y comillas donde hace falta', () => {
    const csv = csvFacturacion([base], datos);
    expect(csv.startsWith('﻿Fecha facturación;Fecha trabajo;')).toBe(true);
    expect(csv).toContain(';"Ana ""La jefa""";48123456Z;"Chalet; Martínez";');
    expect(csv.split('\r\n').length).toBe(3);
  });

  it('neutraliza textos que Excel tomaría por fórmulas', () => {
    const csv = csvFacturacion([{ ...base, presupuestoId: undefined, descripcion: '=HIPERVINCULO("x")' }], datos);
    expect(csv).toContain(`;"'=HIPERVINCULO(""x"")";`);
  });
});
