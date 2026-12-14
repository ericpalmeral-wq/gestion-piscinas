// Carga datos de prueba en los emuladores locales de Firebase (nunca en la nube).
// Uso: npm run emuladores   (en otra terminal)  y después  npm run sembrar
//
// Usuarios creados (contraseña: prueba123):
//   admin@gestipool.test    administrador
//   tecnico@gestipool.test  técnico (asignado a 3 piscinas)
//   cliente@gestipool.test  cliente (dueño de «Chalet Martínez»)

const PROYECTO = 'demo-gestipool';
const AUTH = 'http://127.0.0.1:9099';
const FS = 'http://127.0.0.1:8080';
const BASE = `${FS}/v1/projects/${PROYECTO}/databases/(default)/documents`;
const CLAVE = 'prueba123';

// ---------- utilidades ----------

const hoy = new Date();
/** Fecha ISO desplazada `dias` respecto a hoy (negativo = pasado). */
const iso = (dias = 0, hora = 10) => {
  const d = new Date(hoy);
  d.setDate(d.getDate() + dias);
  d.setHours(hora, 0, 0, 0);
  return d.toISOString();
};
/** YYYY-MM-DD local. */
const dia = (dias = 0) => {
  const d = new Date(hoy);
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function valor(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: v.length ? { values: v.map(valor) } : {} };
  return { mapValue: { fields: campos(v) } };
}
const campos = obj =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined).map(([k, v]) => [k, valor(v)]));

async function pedir(url, opciones = {}) {
  const r = await fetch(url, opciones);
  if (!r.ok) throw new Error(`${opciones.method ?? 'GET'} ${url} → ${r.status} ${await r.text()}`);
  return r.status === 204 ? null : r.json().catch(() => null);
}

/** Escribe un documento saltándose las reglas (token «owner» del emulador). */
const escribir = (ruta, datos) =>
  pedir(`${BASE}/${ruta}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: campos(datos) }),
  });

async function crearCuenta(email, nombre) {
  await pedir(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: CLAVE, displayName: nombre, returnSecureToken: false }),
  });
}

// ---------- datos ----------

const USUARIOS = [
  { id: 'admin@gestipool.test', email: 'admin@gestipool.test', nombre: 'Eric Administrador', rol: 'administrador' },
  { id: 'tecnico@gestipool.test', email: 'tecnico@gestipool.test', nombre: 'Laura Técnica', rol: 'tecnico' },
  { id: 'tecnico2@gestipool.test', email: 'tecnico2@gestipool.test', nombre: 'Marcos Ruiz', rol: 'tecnico' },
  { id: 'cliente@gestipool.test', email: 'cliente@gestipool.test', nombre: 'Ana Martínez', rol: 'cliente' },
  { id: 'gestor@gestipool.test', email: 'gestor@gestipool.test', nombre: 'Pablo Gestor', rol: 'gestor' },
];

const PISCINAS = [
  {
    id: 'p-pinos', nombre: 'Comunidad Los Pinos', ubicacion: 'C/ Pinar 12, Alicante', tipo: 'comunidad',
    estado: 'abierta', capacidadLitros: 180000, profundidadMaxima: 2.2, nivelCloro: 1.2, pHAgua: 7.4,
    horasFiltracion: 8, consumoSemanal: 12, algibonL: 5, bajaPHL: 3, cif: 'H03123456', cuota: 220, formaPago: 'banco',
    frecuenciaVerano: '2-semana', frecuenciaInvierno: '2-mes', ultimaLimpieza: iso(-2),
    tecnicosAsignados: ['tecnico@gestipool.test'], clienteNombre: 'Comunidad de Propietarios Los Pinos',
    observaciones: 'Llave del cuarto de máquinas en conserjería.',
  },
  {
    id: 'p-martinez', nombre: 'Chalet Martínez', ubicacion: 'Urb. El Faro 4, San Juan', tipo: 'privada',
    estado: 'abierta', capacidadLitros: 45000, profundidadMaxima: 1.6, nivelCloro: 0.3, pHAgua: 8.1,
    horasFiltracion: 6, consumoSemanal: 4, algibonL: 1, bajaPHL: 2, cif: '48123456Z', cuota: 95, formaPago: 'mano',
    frecuenciaVerano: '1-semana', frecuenciaInvierno: '1-mes', ultimaLimpieza: iso(-9),
    tecnicosAsignados: ['tecnico@gestipool.test'], clienteId: 'cliente@gestipool.test', clienteNombre: 'Ana Martínez',
  },
  {
    id: 'p-residencial', nombre: 'Residencial Mediterráneo — Piscina grande de adultos con zona de hidromasaje',
    ubicacion: 'Av. de la Costa Blanca 145, bloque C, 03540 Playa de San Juan, Alicante', tipo: 'comunidad',
    estado: 'abierta', capacidadLitros: 420000, profundidadMaxima: 2.8, nivelCloro: 3.6, pHAgua: 7.0,
    horasFiltracion: 12, consumoSemanal: 30, algibonL: 10, bajaPHL: 6, cif: 'H03999888', cuota: 480, formaPago: 'banco',
    frecuenciaVerano: '2-semana', frecuenciaInvierno: '1-semana', ultimaLimpieza: iso(-1),
    tecnicosAsignados: ['tecnico@gestipool.test', 'tecnico2@gestipool.test'], clienteNombre: 'Residencial Mediterráneo',
  },
  {
    id: 'p-hotel', nombre: 'Hotel Albufereta', ubicacion: 'Albufereta 30, Alicante', tipo: 'comunidad',
    estado: 'cerrada', capacidadLitros: 250000, profundidadMaxima: 2, nivelCloro: 0, pHAgua: 7.2,
    horasFiltracion: 4, consumoSemanal: 0, cif: 'B03111222', cuota: 300,
    frecuenciaVerano: '2-semana', frecuenciaInvierno: '2-mes', ultimaLimpieza: iso(-40),
    fechaCierre: iso(-60), tecnicosAsignados: ['tecnico2@gestipool.test'],
  },
  {
    id: 'p-garcia', nombre: 'Casa García', ubicacion: 'Mutxamel', tipo: 'privada',
    estado: 'abierta', capacidadLitros: 30000, profundidadMaxima: 1.5, nivelCloro: 1.0, pHAgua: 7.6,
    horasFiltracion: 6, consumoSemanal: 3, cif: '', ultimaLimpieza: iso(-20),
  },
].map(p => ({ fechaCreacion: iso(-200), ...p }));

const COMPONENTES = [
  ['p-pinos', 'c-filtro', { tipo: 'filtro', nombre: 'Filtro de arena', marca: 'AstralPool', modelo: 'Aster 750', estado: 'ok', fechaInstalacion: dia(-900), proximaRevision: dia(12), ultimaIntervencion: dia(-30) },
    [{ id: 'i1', fecha: dia(-30), tipo: 'limpieza', descripcion: 'Contralavado y cambio de juntas de la válvula selectora.', tecnicoId: 'tecnico@gestipool.test', tecnicoNombre: 'Laura Técnica', coste: 35, estadoResultante: 'ok' }]],
  ['p-pinos', 'c-bomba', { tipo: 'bomba', nombre: 'Bomba de filtración', marca: 'Espa', modelo: 'Silen S 150', numeroSerie: 'ES-88231', estado: 'revisar', fechaInstalacion: dia(-1500), garantiaHasta: dia(-400), proximaRevision: dia(-5), notas: 'Hace ruido al arrancar.' },
    [{ id: 'i1', fecha: dia(-60), tipo: 'revision', descripcion: 'Ruido en rodamientos. Vigilar.', tecnicoNombre: 'Laura Técnica', estadoResultante: 'revisar' }]],
  ['p-martinez', 'c-clorador', { tipo: 'clorador', nombre: 'Clorador salino', marca: 'Zodiac', modelo: 'Ei2 18', estado: 'averiado', proximaRevision: dia(2), notas: 'Célula sin producción.' }, []],
  ['p-residencial', 'c-dosif', { tipo: 'dosificador', nombre: 'Dosificador de pH', marca: 'Seko', estado: 'ok', proximaRevision: dia(25) }, []],
  ['p-residencial', 'c-foco', { tipo: 'foco', nombre: 'Focos LED (6 uds.)', estado: 'sustituido' }, []],
];

const TAREAS = [
  { piscinaId: 'p-pinos', descripcion: 'Revisar ruido de la bomba de filtración', estado: 'pendiente', prioridad: 'alta', fechaVencimiento: dia(1), responsable: 'Laura Técnica' },
  { piscinaId: 'p-martinez', descripcion: 'Sustituir célula del clorador salino', estado: 'en progreso', prioridad: 'alta', fechaVencimiento: dia(-2), responsable: 'Laura Técnica' },
  { piscinaId: 'p-residencial', descripcion: 'Reponer flotadores rotos en la corchera', estado: 'pendiente', prioridad: 'baja', fechaVencimiento: dia(10) },
  { piscinaId: 'p-garcia', descripcion: 'Limpieza de fondo tras tormenta', estado: 'completada', prioridad: 'media', fechaVencimiento: dia(-5), responsable: 'Marcos Ruiz', resolucion: 'Fondo aspirado y skimmers limpios.' },
  { piscinaId: 'p-pinos', descripcion: 'Cambio de arena del filtro', estado: 'facturado', prioridad: 'media', fechaVencimiento: dia(-40), responsable: 'Laura Técnica', resolucion: 'Arena sustituida (150 kg).' },
  // Recurrentes y asignadas: Marcos no lleva Los Pinos, pero ve la suya en «Mis tareas».
  { piscinaId: 'p-pinos', piscinaNombre: 'Comunidad Los Pinos', descripcion: 'Contralavado del filtro', estado: 'pendiente', prioridad: 'media', fechaVencimiento: dia(2), responsable: 'Marcos Ruiz', tecnicoId: 'tecnico2@gestipool.test', recurrencia: 'semanal' },
  { piscinaId: 'p-martinez', descripcion: 'Revisión mensual del clorador', estado: 'pendiente', prioridad: 'baja', fechaVencimiento: dia(-1), responsable: 'Laura Técnica', tecnicoId: 'tecnico@gestipool.test', recurrencia: 'mensual' },
].map((t, i) => ({ fechaCreacion: iso(-15 + i), ...t }));

const lineasInforme = estados =>
  ['Motor', 'Filtro', 'Cuadro eléctrico', 'Valla de acceso', 'Botiquín', 'Libro de registro', 'Skimmers'].map((d, i) => ({
    descripcion: d,
    estado: estados[i] ?? 'bien',
    observacion: estados[i] === 'mal' ? 'Requiere reparación inmediata.' : estados[i] === 'regular' ? 'Revisar en la próxima visita.' : '',
  }));

const INFORMES = [
  { id: 'inf-pinos', piscinaId: 'p-pinos', estadoGeneral: 'regular', observacion: 'Instalación en buen estado general. La bomba presenta ruido.', lineas: lineasInforme(['regular', 'bien', 'bien', 'bien', 'regular']) },
  { id: 'inf-martinez', piscinaId: 'p-martinez', estadoGeneral: 'mal', observacion: 'Clorador averiado: el agua no mantiene el cloro.', lineas: lineasInforme(['bien', 'bien', 'mal', 'bien', 'bien', 'regular']) },
].map(i => ({ fechaCreacion: iso(-20), fechaActualizacion: iso(-3), ...i }));

const PRESUPUESTOS = [
  { piscinaId: 'p-martinez', descripcion: 'Sustitución de la célula del clorador salino', estado: 'pendiente', iva: 21,
    lineas: [{ descripcion: 'Célula Zodiac Ei2 18', cantidad: 1, precioUnitario: 389, total: 389 }, { descripcion: 'Mano de obra', cantidad: 1.5, precioUnitario: 40, total: 60 }] },
  { piscinaId: 'p-pinos', descripcion: 'Cambio de rodamientos de la bomba', estado: 'aceptado', iva: 21,
    lineas: [{ descripcion: 'Kit de rodamientos', cantidad: 1, precioUnitario: 85, total: 85 }, { descripcion: 'Mano de obra', cantidad: 2, precioUnitario: 40, total: 80 }] },
  { piscinaId: 'p-hotel', descripcion: 'Puesta en marcha de temporada', estado: 'pendiente',
    lineas: [{ descripcion: 'Limpieza de vaso vacío', cantidad: 1, precioUnitario: 450, total: 450 }] },
].map((p, i) => ({ fechaCreacion: iso(-10 + i * 3), ...p }));

// ---------- ejecución ----------

async function main() {
  try {
    await fetch(`${FS}/`);
  } catch {
    console.error('No responde el emulador de Firestore en 127.0.0.1:8080. Arranca antes: npm run emuladores');
    process.exit(1);
  }

  console.log('Vaciando emuladores…');
  await pedir(`${FS}/emulator/v1/projects/${PROYECTO}/databases/(default)/documents`, { method: 'DELETE' });
  await pedir(`${AUTH}/emulator/v1/projects/${PROYECTO}/accounts`, { method: 'DELETE' });

  console.log('Usuarios…');
  for (const u of USUARIOS) {
    await crearCuenta(u.email, u.nombre);
    // La ficha se guarda con el email como id (las reglas leen ahí el rol).
    await escribir(`usuarios/${u.email}`, { email: u.email, nombre: u.nombre, rol: u.rol, estado: 'activo', fechaCreacion: iso(-300) });
    // Las reglas reconocen a los administradores por esta lista, no por el rol de usuarios.
    if (u.rol === 'administrador') await escribir(`administradores/${u.email}`, { nombre: u.nombre });
  }

  await escribir('configuracion/global', {
    iva: 21,
    temporadaVerano: { mesInicio: 5, mesFin: 9 },
    empresa: { nombre: 'EJL Piscinas (pruebas)', cif: 'B00000000', direccion: 'C/ Prueba 1, Alicante', telefono: '600 000 000', email: 'pruebas@gestipool.test', web: '' },
  });

  console.log('Piscinas y componentes…');
  const PUBLICOS = ['nombre', 'ubicacion', 'estado', 'pHAgua', 'nivelCloro', 'ultimaLimpieza', 'fechaApertura', 'fechaCierre'];
  for (const { id, ...p } of PISCINAS) {
    await escribir(`piscinas/${id}`, p);
    // Copia para la página pública del QR (se lee sin sesión).
    await escribir(`piscinas-publicas/${id}`, Object.fromEntries(Object.entries(p).filter(([k]) => PUBLICOS.includes(k))));
  }
  for (const [pid, cid, c, intervenciones] of COMPONENTES) {
    await escribir(`piscinas/${pid}/componentes/${cid}`, { piscinaId: pid, ...c, fechaCreacion: iso(-100), fechaActualizacion: iso(-10) });
    for (const { id, ...i } of intervenciones) await escribir(`piscinas/${pid}/componentes/${cid}/intervenciones/${id}`, i);
  }

  console.log('Libro de registro…');
  // Un libro para Los Pinos con un control antiguo; los nuevos se prueban desde la app.
  await escribir('libros/l-pinos', {
    piscinaId: 'p-pinos',
    identificacionPiscina: {
      nombrePiscina: 'Comunidad Los Pinos', direccion: 'C/ Los Pinos 12', municipio: 'Alicante', codigoPostal: '03001',
      provincia: 'Alicante', titular: { nombre: 'Comunidad de Propietarios Los Pinos', nifCif: 'H00000000', telefono: '', email: '' },
      tipoPiscina: 'Comunidad', uso: 'Uso colectivo', fechaAperturaTemporada: '', fechaCierreTemporada: '',
    },
    datosVasos: [],
    controlesDiariosAgua: [
      { fecha: dia(-1), hora: '09:15', idVaso: 'vaso-principal', ph: 7.4, desinfectanteResidualLibreMgL: 1.1, observaciones: 'Control de ejemplo' },
    ],
    controlesAirePiscinaCubierta: [], controlesPeriodicosAgua: [], incidencias: [], tratamientosAgua: [], mantenimientoInstalaciones: [],
    resumenAnualSILOE: { anio: String(hoy.getFullYear()), numeroTotalMuestreos: 0, numeroMuestreosConformes: 0, numeroIncidencias: 0,
      valorMedioPh: 0, valorMinimoPh: 0, valorMaximoPh: 0, valorMedioDesinfectante: 0, valorMinimoDesinfectante: 0, valorMaximoDesinfectante: 0 },
    fechaCreacion: iso(-30), fechaActualizacion: iso(-1),
  });

  console.log('Historial de limpiezas…');
  const PASOS = ['Limpiar los cestillos de los skimmers', 'Limpiar el prefiltro de la bomba', 'Pasar el recogehojas por la superficie',
    'Cepillar paredes y línea de flotación', 'Aspirar el fondo', 'Contralavado y enjuague del filtro', 'Medir y ajustar cloro y pH',
    'Limpiar el borde y la playa'];
  const limpieza = (dias, tecnicoId, tecnicoNombre, sinHacer = []) => ({
    fecha: iso(dias, 9), tecnicoId, tecnicoNombre,
    hecho: PASOS.filter(p => !sinHacer.includes(p)), sinHacer,
  });
  const LIMPIEZAS = {
    'p-pinos': [limpieza(-2, 'tecnico@gestipool.test', 'Laura Técnica'),
      limpieza(-16, 'tecnico@gestipool.test', 'Laura Técnica', ['Contralavado y enjuague del filtro']),
      limpieza(-30, 'tecnico2@gestipool.test', 'Marcos Ruiz')],
    'p-martinez': [limpieza(-9, 'tecnico@gestipool.test', 'Laura Técnica', ['Aspirar el fondo', 'Limpiar el borde y la playa'])],
  };
  for (const [piscinaId, lista] of Object.entries(LIMPIEZAS)) {
    for (const [i, l] of lista.entries()) await escribir(`piscinas/${piscinaId}/limpiezas/l-${i + 1}`, l);
  }

  console.log('Tareas, informes y presupuestos…');
  for (const [i, t] of TAREAS.entries()) await escribir(`tareas/t-${i + 1}`, t);
  for (const { id, ...inf } of INFORMES) await escribir(`informes/${id}`, inf);
  for (const [i, p] of PRESUPUESTOS.entries()) await escribir(`presupuestos/pr-${i + 1}`, p);

  console.log(`\nListo. Entra en http://localhost:4200 con (contraseña ${CLAVE}):`);
  USUARIOS.forEach(u => console.log(`  ${u.email.padEnd(26)} ${u.rol}`));
  console.log('Panel de los emuladores: http://127.0.0.1:4000');
}

main().catch(e => {
  console.error(e.message);
  process.exit(1);
});
