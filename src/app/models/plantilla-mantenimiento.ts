/** Textos de un presupuesto de mantenimiento. Pueden llevar variables {{cliente}}, {{cuotaMensual}}… */
export interface TextosMantenimiento {
  introduccion: string;
  servicios: string[];
  condiciones: string;
  formaPago: string;
  duracionContrato: string;
  notas: string;
  pie: string;
}

/** Plantilla reutilizable: colección `plantillas-mantenimiento`. */
export interface PlantillaMantenimiento extends TextosMantenimiento {
  id?: string;
  nombre: string;
  predeterminada: boolean;
  fechaCreacion?: string;
  fechaActualizacion?: string;
}

export const TEXTOS_VACIOS: TextosMantenimiento = {
  introduccion: '',
  servicios: [],
  condiciones: '',
  formaPago: '',
  duracionContrato: '',
  notas: '',
  pie: '',
};

/** Contenido de partida para la primera plantilla. */
export const PLANTILLA_EJEMPLO: Omit<PlantillaMantenimiento, 'id'> = {
  nombre: 'Mantenimiento anual',
  predeterminada: true,
  introduccion:
    'Estimado/a {{cliente}}:\n\nLe presentamos nuestra propuesta de mantenimiento para {{piscina}}. ' +
    'El servicio incluye las visitas periódicas necesarias para mantener el agua en condiciones sanitarias ' +
    'y la instalación en buen estado durante todo el año.',
  servicios: [
    'Visitas de limpieza: {{frecuenciaVerano}} en verano y {{frecuenciaInvierno}} en invierno',
    'Limpieza de fondo, paredes, línea de flotación y skimmers',
    'Control y ajuste de cloro y pH en cada visita',
    'Limpieza de cestos y revisión del filtro; contralavado cuando sea necesario',
    'Revisión de bomba, cuadro eléctrico y equipos de la sala de máquinas',
    'Anotación de los controles en el libro de registro',
  ],
  condiciones:
    'Los productos químicos y las piezas de recambio no están incluidos en la cuota y se facturan aparte ' +
    'previa comunicación. Las averías se presupuestan por separado.',
  formaPago: 'Cuota mensual de {{cuotaMensual}} (IVA no incluido), por domiciliación bancaria los primeros cinco días de cada mes.',
  duracionContrato: 'Un año desde la aceptación, renovable automáticamente salvo aviso con un mes de antelación. Importe anual: {{totalAnual}}.',
  notas: '',
  pie: 'Presupuesto válido durante {{validez}} días desde el {{fecha}}.',
};
