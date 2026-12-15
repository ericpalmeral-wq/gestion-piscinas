import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { forkJoin, firstValueFrom } from 'rxjs';
import { PiscinasService } from '../../services/piscinas.service';
import { TareasService } from '../../services/tareas.service';
import { PresupuestosService } from '../../services/presupuestos.service';
import { InformesService } from '../../services/informes.service';
import { LibrosService } from '../../services/libros.service';
import { AJUSTES_POR_DEFECTO, AjustesService } from '../../services/ajustes.service';
import { ComponentesService, RevisionPendiente } from '../../services/componentes.service';
import { limpiezaVencida, temporadaActual } from '../../utils/temporada';
import { ControlDiarioAgua } from '../../models/libro';
import { Limpieza } from '../../models/limpieza';
import { LimpiezasService } from '../../services/limpiezas.service';
import { UsuariosService } from '../../services/usuarios.service';
import { Piscina } from '../../models/piscina';
import { ETIQUETA_RECURRENCIA, RECURRENCIAS, Tarea } from '../../models/tarea';
import { Presupuesto } from '../../models/presupuesto';
import { Informe } from '../../models/informe';
import { Usuario } from '../../models/usuario';
import { LineaPresupuesto } from '../../models/linea-presupuesto';
import { IconComponent } from '../../shared/ui/icon.component';
import { ModalComponent } from '../../shared/ui/modal.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { GaugeComponent } from '../../shared/ui/gauge.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';
import {
  compararFechas,
  diasDesde,
  fechaRelativa,
  formatearFecha,
  formatearFechaLarga,
  hoyISO,
} from '../../utils/fechas';
import {
  ETIQUETA_TESELA,
  EstadoTesela,
  RANGO_CLORO,
  RANGO_PH,
  estadoTesela,
  parametrosFueraDeRango,
} from '../../utils/piscina-estado';

type EstadoTarea = Tarea['estado'];

export const ETIQUETA_ESTADO_TAREA: Record<string, string> = {
  pendiente: 'Pendiente',
  'en progreso': 'En curso',
  completada: 'Completada',
  facturado: 'Facturada',
};

export const CLASE_ESTADO_TAREA: Record<string, string> = {
  pendiente: 'badge-outline',
  'en progreso': 'badge-warn',
  completada: 'badge-ok',
  facturado: 'badge-dark',
};

export const CLASE_PRIORIDAD: Record<string, string> = {
  alta: 'badge-bad',
  media: 'badge-brand',
  baja: 'badge-off',
};

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    DecimalPipe,
    IconComponent,
    ModalComponent,
    PageHeaderComponent,
    EmptyStateComponent,
    GaugeComponent,
  ],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css'],
})
export class HomeComponent implements OnInit {
  private piscinasService = inject(PiscinasService);
  private tareasService = inject(TareasService);
  private presupuestosService = inject(PresupuestosService);
  private informesService = inject(InformesService);
  private librosService = inject(LibrosService);
  private ajustesService = inject(AjustesService);
  private limpiezasService = inject(LimpiezasService);
  private usuariosService = inject(UsuariosService);
  private componentesService = inject(ComponentesService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  protected readonly RANGO_PH = RANGO_PH;
  protected readonly RANGO_CLORO = RANGO_CLORO;
  protected readonly ETIQUETA_TESELA = ETIQUETA_TESELA;
  protected readonly ETIQUETA_ESTADO_TAREA = ETIQUETA_ESTADO_TAREA;
  protected readonly CLASE_ESTADO_TAREA = CLASE_ESTADO_TAREA;
  protected readonly CLASE_PRIORIDAD = CLASE_PRIORIDAD;
  protected readonly formatearFecha = formatearFecha;
  protected readonly fechaRelativa = fechaRelativa;
  protected readonly RECURRENCIAS = RECURRENCIAS;
  protected readonly ETIQUETA_RECURRENCIA = ETIQUETA_RECURRENCIA;

  usuarioActual = signal<Usuario | null>(null);
  cargando = signal(true);
  hoyTexto = formatearFechaLarga(new Date());
  verano = signal(AJUSTES_POR_DEFECTO.temporadaVerano);
  temporada = computed(() => temporadaActual(this.verano()));
  subtitulo = computed(() => `${this.hoyTexto} · temporada de ${this.temporada()}`);

  // Administrador / gestor
  piscinas = signal<Piscina[]>([]);
  informes = signal<Informe[]>([]);
  presupuestos = signal<Presupuesto[]>([]);
  tareas = signal<Tarea[]>([]);

  // Gestor
  terminoBuscadorGestor = signal('');
  paginaActualGestor = signal(0);
  tabGestor = signal<'activas' | 'facturadas'>('activas');
  readonly elementosPorPaginaGestor = 10;

  // Cliente / técnico
  piscinasDelCliente = signal<Piscina[]>([]);
  piscinasDelTecnico = signal<Piscina[]>([]);
  actualizandoPiscina = signal<string | null>(null);

  // Hoja de piscina (técnico)
  piscinaTecnico = signal<Piscina | null>(null);
  pestanaTecnico = signal<'parametros' | 'tareas' | 'limpieza'>('parametros');
  tareasDePiscina = signal<Tarea[]>([]);
  cargandoTareasPiscina = signal(false);
  /** Tareas asignadas al técnico, de cualquier piscina. */
  misTareas = signal<Tarea[]>([]);
  misTareasAbiertas = computed(() =>
    this.misTareas()
      .filter((t) => t.estado === 'pendiente' || t.estado === 'en progreso')
      .sort((a, b) => compararFechas(a.fechaVencimiento, b.fechaVencimiento)),
  );
  /** Pasos de la lista de limpieza (Ajustes) y los que el técnico ha marcado como hechos. */
  checklistLimpieza = signal<string[]>(AJUSTES_POR_DEFECTO.checklistLimpieza);
  pasosHechos = signal<Set<string>>(new Set());
  ultimaLimpiezaRegistrada = signal<Limpieza | null>(null);
  cargandoUltimaLimpieza = signal(false);
  cloroEditado: number | null = null;
  phEditado: number | null = null;

  // Nueva tarea
  /** Técnicos activos, para asignar tareas desde el inicio (solo personal). */
  tecnicos = signal<Usuario[]>([]);
  mostrarModalTarea = signal(false);
  guardandoTarea = signal(false);
  errorModalTarea = signal('');
  nuevaTarea: Tarea = this.crearTareaVacia();

  // Resolución
  tareaACompletar = signal<Tarea | null>(null);
  resolucionTexto = '';
  guardandoResolucion = signal(false);

  // Detalle de tarea
  tareaSeleccionada = signal<Tarea | null>(null);

  estados = [
    { valor: 'pendiente', etiqueta: 'Pendiente' },
    { valor: 'en progreso', etiqueta: 'En curso' },
    { valor: 'completada', etiqueta: 'Completada' },
  ];

  prioridades = [
    { valor: 'baja', etiqueta: 'Baja' },
    { valor: 'media', etiqueta: 'Media' },
    { valor: 'alta', etiqueta: 'Alta' },
  ];

  rol = computed(() => this.usuarioActual()?.rol);
  primerNombre = computed(() => (this.usuarioActual()?.nombre || '').split(' ')[0]);

  // ---------- Derivados del panel de administración ----------
  mapaPiscinas = computed(() => new Map(this.piscinas().map((p) => [p.id, p])));

  teselas = computed(() => this.ordenarPorEstado(this.piscinas()));
  teselasTecnico = computed(() => this.ordenarPorEstado(this.piscinasDelTecnico()));

  conteoEstados = computed(() => {
    const c: Record<EstadoTesela, number> = { ok: 0, warn: 0, bad: 0, off: 0 };
    for (const t of this.teselas()) c[t.estado]++;
    return c;
  });

  piscinasFueraDeRango = computed(() =>
    this.piscinas().filter((p) => p.estado !== 'cerrada' && parametrosFueraDeRango(p)),
  );

  tareasAbiertas = computed(() =>
    this.tareas()
      .filter((t) => t.estado === 'pendiente' || t.estado === 'en progreso')
      .sort((a, b) => compararFechas(a.fechaVencimiento, b.fechaVencimiento)),
  );

  ultimosPresupuestos = computed(() =>
    [...this.presupuestos()].sort((a, b) => compararFechas(b.fechaCreacion, a.fechaCreacion)).slice(0, 5),
  );

  ultimosInformes = computed(() =>
    [...this.informes()].sort((a, b) => compararFechas(b.fechaActualizacion, a.fechaActualizacion)).slice(0, 5),
  );

  totalCuotas = computed(() => this.piscinas().reduce((acc, p) => acc + (Number(p.cuota) || 0), 0));

  /** Cuotas del mes según cómo se cobran; «sin indicar» son las piscinas sin forma de pago. */
  cuotasPorPago = computed(() => {
    const suma = { banco: 0, mano: 0, sin: 0 };
    for (const p of this.piscinas()) {
      const cuota = Number(p.cuota) || 0;
      suma[p.formaPago === 'banco' || p.formaPago === 'mano' ? p.formaPago : 'sin'] += cuota;
    }
    return suma;
  });
  abiertas = computed(() => this.piscinas().filter((p) => p.estado === 'abierta').length);

  productos = computed(() => {
    const ps = this.piscinas();
    const filas = [
      {
        clave: 'consumo',
        etiqueta: 'Consumo semanal',
        valor: ps.reduce((a, p) => a + (Number(p.consumoSemanal) || 0), 0),
        piscinas: ps.filter((p) => (Number(p.consumoSemanal) || 0) > 0).length,
      },
      {
        clave: 'algibon',
        etiqueta: 'Algibón',
        valor: ps.reduce((a, p) => a + (Number(p.algibonL) || 0), 0),
        piscinas: ps.filter((p) => (Number(p.algibonL) || 0) > 0).length,
      },
      {
        clave: 'bajaph',
        etiqueta: 'Baja pH',
        valor: ps.reduce((a, p) => a + (Number(p.bajaPHL) || 0), 0),
        piscinas: ps.filter((p) => (Number(p.bajaPHL) || 0) > 0).length,
      },
    ];
    const max = Math.max(...filas.map((f) => f.valor), 1);
    return filas.map((f) => ({ ...f, porcentaje: (f.valor / max) * 100 }));
  });

  // ---------- Gestor ----------
  tareasActivasGestor = computed(() => this.tareas().filter((t) => t.estado !== 'facturado'));
  tareasFacturadasGestor = computed(() => this.tareas().filter((t) => t.estado === 'facturado'));

  tareasFiltradas = computed(() => {
    const termino = this.terminoBuscadorGestor().toLowerCase().trim();
    const activas = this.tareasActivasGestor();
    if (!termino) return activas;
    return activas.filter(
      (t) =>
        t.descripcion.toLowerCase().includes(termino) ||
        this.nombrePiscina(t.piscinaId).toLowerCase().includes(termino),
    );
  });

  totalPaginasGestor = computed(() =>
    Math.max(1, Math.ceil(this.tareasFiltradas().length / this.elementosPorPaginaGestor)),
  );

  tareasPaginadasGestor = computed(() => {
    const inicio = this.paginaActualGestor() * this.elementosPorPaginaGestor;
    return this.tareasFiltradas().slice(inicio, inicio + this.elementosPorPaginaGestor);
  });

  ngOnInit(): void {
    const usuarioGuardado = localStorage.getItem('usuarioActual');
    if (!usuarioGuardado) {
      this.cargando.set(false);
      return;
    }
    try {
      const usuario = JSON.parse(usuarioGuardado) as Usuario;
      this.usuarioActual.set(usuario);
      this.ajustesService.obtenerAjustes().subscribe((a) => {
        this.verano.set(a.temporadaVerano);
        this.checklistLimpieza.set(a.checklistLimpieza);
        this.marcarTodosLosPasos();
      });
      this.cargarDatosDashboard(usuario);
    } catch {
      this.cargando.set(false);
    }
  }

  private ordenarPorEstado(piscinas: Piscina[]) {
    const orden: Record<EstadoTesela, number> = { bad: 0, warn: 1, ok: 2, off: 3 };
    return piscinas
      .map((p) => ({ piscina: p, estado: this.estadoDe(p) }))
      .sort(
        (a, b) =>
          orden[a.estado] - orden[b.estado] || a.piscina.nombre.localeCompare(b.piscina.nombre, 'es'),
      );
  }

  estadoDe(p: Piscina): EstadoTesela {
    return estadoTesela(p, limpiezaVencida(p, this.verano()));
  }

  /** Revisiones de componentes vencidas o en los próximos 30 días. */
  private revisiones = signal<RevisionPendiente[]>([]);

  /** Para el técnico, solo las de sus piscinas. */
  revisionesVisibles = computed(() => {
    // Solo piscinas que existen (y, para el técnico, las suyas).
    const lista = this.rol() === 'tecnico' ? this.piscinasDelTecnico() : this.piscinas();
    const ids = new Set(lista.map((p) => p.id));
    return this.revisiones().filter((r) => ids.has(r.componente.piscinaId));
  });

  textoRevision(r: RevisionPendiente): string {
    if (r.dias < 0) return `Revisión vencida hace ${-r.dias} ${r.dias === -1 ? 'día' : 'días'}`;
    if (r.dias === 0) return 'Revisión hoy';
    if (r.dias === 1) return 'Revisión mañana';
    return `Revisión en ${r.dias} días`;
  }

  private cargarRevisiones(piscinaIds?: string[]): void {
    // Si las reglas de Firestore aún no permiten la consulta, el aviso no se muestra.
    this.componentesService.obtenerRevisionesPendientes(30, piscinaIds).subscribe({
      next: (lista) => this.revisiones.set(lista),
      error: () => this.revisiones.set([]),
    });
  }

  piscinasLimpiezaAtrasada = computed(() =>
    this.teselas().filter((t) => t.estado === 'warn').map((t) => t.piscina),
  );

  private cargarDatosDashboard(usuario: Usuario): void {
    const rol = usuario.rol;
    // El técnico solo puede leer los componentes de sus piscinas: se cargan al tenerlas.
    if (rol === 'administrador' || rol === 'gestor') {
      this.cargarRevisiones();
      this.usuariosService.obtenerTecnicos().subscribe({
        next: (t) =>
          this.tecnicos.set(
            t.filter((u) => u.estado !== 'inactivo').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
          ),
        error: () => {},
      });
    }

    if (rol === 'cliente') {
      this.piscinasService.obtenerPiscinasDeCliente(usuario.uid).subscribe({
        next: (piscinas) => {
          this.piscinasDelCliente.set(piscinas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
          this.cargando.set(false);
        },
        error: () => this.errorCarga(),
      });
      return;
    }

    if (rol === 'tecnico') {
      this.cargarMisTareas(usuario.uid);
      this.piscinasService.obtenerPiscinasAsignadasATecnico(usuario.uid).subscribe({
        next: (piscinas) => {
          this.piscinasDelTecnico.set(
            piscinas.sort((a, b) => compararFechas(a.ultimaLimpieza, b.ultimaLimpieza)),
          );
          this.cargarRevisiones(piscinas.map((p) => p.id).filter(Boolean));
          this.cargando.set(false);
        },
        error: () => this.errorCarga(),
      });
      return;
    }

    forkJoin({
      piscinas: this.piscinasService.obtenerPiscinas(),
      informes: this.informesService.obtenerTodosLosInformes(),
      presupuestos: this.presupuestosService.obtenerTodosLosPresupuestos(),
      tareas: this.tareasService.obtenerTodasLasTareas(),
    }).subscribe({
      next: ({ piscinas, informes, presupuestos, tareas }) => {
        this.piscinas.set(piscinas);
        this.informes.set(informes);
        this.presupuestos.set(presupuestos);
        this.tareas.set(tareas.sort((a, b) => compararFechas(b.fechaCreacion, a.fechaCreacion)));
        this.cargando.set(false);
      },
      error: () => this.errorCarga(),
    });
  }

  cargarMisTareas(email = this.usuarioActual()?.uid): void {
    if (!email) return;
    this.tareasService.obtenerTareasDeTecnico(email).subscribe({
      next: (tareas) => this.misTareas.set(tareas),
      error: (err) => console.error('Error cargando las tareas asignadas:', err),
    });
  }

  /** Días hasta el vencimiento (negativo si ya venció). */
  diasParaVencer(t: Tarea): number | null {
    const d = diasDesde(t.fechaVencimiento);
    return d === null ? null : -d;
  }

  private errorCarga(): void {
    this.cargando.set(false);
    this.toast.error('No se pudieron cargar los datos', 'Revisa la conexión y recarga la página.');
  }

  nombrePiscina(piscinaId: string): string {
    const lista = this.piscinas().length ? this.piscinas() : this.piscinasDelTecnico();
    return (
      lista.find((p) => p.id === piscinaId)?.nombre ??
      [...this.tareas(), ...this.misTareas()].find((t) => t.piscinaId === piscinaId)?.piscinaNombre ??
      'Sin piscina'
    );
  }

  totalLineas(lineas: LineaPresupuesto[]): number {
    return (lineas || []).reduce((acc, l) => acc + (l.total || 0), 0);
  }

  // ---------- Acciones de administrador ----------
  async cambiarEstadoPresupuesto(presupuesto: Presupuesto): Promise<void> {
    if (!presupuesto.id) return;
    const nuevoEstado: 'pendiente' | 'aceptado' = presupuesto.estado === 'pendiente' ? 'aceptado' : 'pendiente';
    try {
      const tareaId = await this.presupuestosService.actualizarPresupuesto(presupuesto.id, { estado: nuevoEstado });
      this.presupuestos.update((lista) =>
        lista.map((p) => (p.id === presupuesto.id ? { ...p, estado: nuevoEstado, tareaId: tareaId ?? p.tareaId } : p)),
      );
      if (tareaId) {
        this.toast.ok('Presupuesto aceptado', 'Se ha creado una tarea para la piscina.');
        this.tareasService.obtenerTarea(tareaId).subscribe({
          next: (t) => { if (t) this.tareas.update((l) => [t, ...l]); },
          error: () => {},
        });
      }
    } catch (err) {
      console.error('Error al actualizar estado del presupuesto:', err);
      this.toast.error('No se pudo cambiar el estado del presupuesto');
    }
  }

  // ---------- Técnico: hoja de piscina ----------
  abrirPiscinaTecnico(piscina: Piscina): void {
    this.piscinaTecnico.set(piscina);
    this.cloroEditado = piscina.nivelCloro ?? null;
    this.phEditado = piscina.pHAgua ?? null;
    this.pestanaTecnico.set('parametros');
    this.cargarTareasDePiscina(piscina.id!);
    this.marcarTodosLosPasos();
    this.cargarUltimaLimpieza(piscina.id!);
  }

  cerrarPiscinaTecnico(): void {
    this.piscinaTecnico.set(null);
    this.tareasDePiscina.set([]);
  }

  cargarTareasDePiscina(piscinaId: string): void {
    this.cargandoTareasPiscina.set(true);
    this.tareasService.obtenerTareasPorPiscina(piscinaId).subscribe({
      next: (tareas) => {
        this.tareasDePiscina.set(tareas);
        this.cargandoTareasPiscina.set(false);
      },
      error: () => this.cargandoTareasPiscina.set(false),
    });
  }

  private actualizarPiscinaLocal(id: string, cambios: Partial<Piscina>): void {
    const aplicar = (lista: Piscina[]) => lista.map((p) => (p.id === id ? { ...p, ...cambios } : p));
    this.piscinasDelTecnico.update(aplicar);
    const actual = this.piscinaTecnico();
    if (actual?.id === id) this.piscinaTecnico.set({ ...actual, ...cambios });
  }

  async guardarParametrosTecnico(): Promise<void> {
    const piscina = this.piscinaTecnico();
    if (!piscina?.id) return;

    // Un campo vacío no es una lectura de 0: solo se guarda lo que se ha medido.
    const leer = (v: unknown): number | undefined =>
      v === null || v === undefined || v === '' || isNaN(Number(v)) ? undefined : Number(v);
    const cloro = leer(this.cloroEditado);
    const ph = leer(this.phEditado);
    if (cloro === undefined && ph === undefined) {
      this.toast.error('Introduce el cloro o el pH');
      return;
    }
    const cambios: Partial<Piscina> = {};
    if (cloro !== undefined) cambios.nivelCloro = cloro;
    if (ph !== undefined) cambios.pHAgua = ph;

    this.actualizandoPiscina.set(piscina.id);
    try {
      await this.piscinasService.actualizarPiscina(piscina.id, cambios);
      this.actualizarPiscinaLocal(piscina.id, cambios);
    } catch {
      this.toast.error('No se pudieron guardar los parámetros', 'Inténtalo de nuevo.');
      this.actualizandoPiscina.set(null);
      return;
    }

    try {
      const libro = await firstValueFrom(this.librosService.obtenerLibroPorPiscina(piscina.id));
      if (libro && libro.id) {
        const ahora = new Date();
        // Solo lo que ha medido el técnico: nada de valores por defecto ni inventados.
        const control: ControlDiarioAgua = {
          fecha: hoyISO(ahora),
          hora: `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`,
          idVaso: piscina.id || 'vaso-principal',
          ph: cambios.pHAgua,
          desinfectanteResidualLibreMgL: cambios.nivelCloro,
          observaciones: 'Registrado desde el inicio (solo pH y cloro libre)',
        };
        await this.librosService.agregarControlDiarioAgua(libro.id, control);
        this.toast.ok('Parámetros guardados', 'También se ha añadido el control al libro de registro.');
      } else {
        this.toast.ok('Parámetros guardados', 'Esta piscina aún no tiene libro de registro.');
      }
    } catch (error) {
      console.error('Error al añadir registro al libro:', error);
      this.toast.aviso('Parámetros guardados', 'No se pudo añadir el control al libro de registro.');
    } finally {
      this.actualizandoPiscina.set(null);
    }
  }

  // ---------- Limpieza ----------
  /** Por defecto todo está hecho: el técnico desmarca lo que no haya podido hacer. */
  marcarTodosLosPasos(): void {
    this.pasosHechos.set(new Set(this.checklistLimpieza()));
  }

  alternarPaso(paso: string): void {
    this.pasosHechos.update((s) => {
      const nuevo = new Set(s);
      if (nuevo.has(paso)) nuevo.delete(paso);
      else nuevo.add(paso);
      return nuevo;
    });
  }

  numPasosHechos = computed(() => this.checklistLimpieza().filter((p) => this.pasosHechos().has(p)).length);

  private cargarUltimaLimpieza(piscinaId: string): void {
    this.ultimaLimpiezaRegistrada.set(null);
    this.cargandoUltimaLimpieza.set(true);
    this.limpiezasService.obtenerUltimas(piscinaId, 1).subscribe({
      next: (l) => {
        if (this.piscinaTecnico()?.id === piscinaId) this.ultimaLimpiezaRegistrada.set(l[0] ?? null);
        this.cargandoUltimaLimpieza.set(false);
      },
      error: () => this.cargandoUltimaLimpieza.set(false),
    });
  }

  async registrarLimpiezaHoy(): Promise<void> {
    const piscina = this.piscinaTecnico();
    const usuario = this.usuarioActual();
    if (!piscina?.id || !usuario) return;
    const pasos = this.checklistLimpieza();
    const hechos = this.pasosHechos();
    if (pasos.length && !pasos.some((p) => hechos.has(p))) {
      this.toast.error('Marca al menos una cosa hecha', 'Si no has podido limpiar, no registres la limpieza.');
      return;
    }
    this.actualizandoPiscina.set(piscina.id);
    try {
      const ahora = new Date();
      const limpieza = await this.limpiezasService.registrar(piscina.id, {
        fecha: ahora.toISOString(),
        tecnicoId: usuario.uid,
        tecnicoNombre: usuario.nombre || usuario.email,
        hecho: pasos.filter((p) => hechos.has(p)),
        sinHacer: pasos.filter((p) => !hechos.has(p)),
      });
      this.actualizarPiscinaLocal(piscina.id, { ultimaLimpieza: ahora });
      this.ultimaLimpiezaRegistrada.set(limpieza);
      this.marcarTodosLosPasos();
      this.toast.ok(
        'Limpieza registrada',
        limpieza.sinHacer.length
          ? `${piscina.nombre}: ${limpieza.sinHacer.length} ${limpieza.sinHacer.length === 1 ? 'cosa' : 'cosas'} sin hacer.`
          : piscina.nombre,
      );
    } catch (err) {
      console.error('Error al registrar la limpieza:', err);
      this.toast.error('No se pudo registrar la limpieza', 'Inténtalo de nuevo.');
    } finally {
      this.actualizandoPiscina.set(null);
    }
  }

  // ---------- Tareas ----------
  crearTareaVacia(): Tarea {
    return {
      piscinaId: '',
      descripcion: '',
      estado: 'pendiente',
      prioridad: 'media',
      fechaCreacion: new Date().toISOString(),
      fechaVencimiento: hoyISO(),
      responsable: '',
      recurrencia: null,
    };
  }

  abrirModalTarea(piscina: Piscina): void {
    this.nuevaTarea = this.crearTareaVacia();
    this.nuevaTarea.piscinaId = piscina.id || '';
    this.nuevaTarea.piscinaNombre = piscina.nombre;
    if (this.rol() === 'tecnico') {
      // La crea el técnico para sí mismo: le queda asignada.
      this.nuevaTarea.responsable = this.usuarioActual()?.nombre || '';
      this.nuevaTarea.tecnicoId = this.usuarioActual()?.uid;
    } else {
      // El personal elige técnico; por defecto, el de la piscina si solo tiene uno.
      const asignados = piscina.tecnicosAsignados ?? [];
      const unico = asignados.length === 1 ? this.tecnicos().find((t) => t.uid === asignados[0]) : undefined;
      this.nuevaTarea.tecnicoId = unico?.uid ?? '';
      this.nuevaTarea.responsable = '';
    }
    this.errorModalTarea.set('');
    this.mostrarModalTarea.set(true);
  }

  /** Técnicos para el desplegable de nueva tarea: primero los de la piscina. */
  tecnicosParaTarea(): { dePiscina: Usuario[]; otros: Usuario[] } {
    const id = this.nuevaTarea.piscinaId;
    const piscina = [...this.piscinas(), ...this.piscinasDelTecnico()].find((p) => p.id === id);
    const asignados = piscina?.tecnicosAsignados ?? [];
    return {
      dePiscina: this.tecnicos().filter((t) => asignados.includes(t.uid)),
      otros: this.tecnicos().filter((t) => !asignados.includes(t.uid)),
    };
  }

  cerrarModalTarea(): void {
    this.mostrarModalTarea.set(false);
    this.errorModalTarea.set('');
  }

  async guardarNuevaTarea(): Promise<void> {
    if (!this.nuevaTarea.descripcion.trim()) {
      this.errorModalTarea.set('Describe qué hay que hacer.');
      return;
    }
    if (!this.nuevaTarea.fechaVencimiento) {
      this.errorModalTarea.set('Elige una fecha de vencimiento.');
      return;
    }

    this.guardandoTarea.set(true);
    this.errorModalTarea.set('');
    try {
      const tecnicoId = this.nuevaTarea.tecnicoId || undefined;
      const tecnico = this.tecnicos().find((t) => t.uid === tecnicoId);
      const datos: Omit<Tarea, 'id'> = {
        ...this.nuevaTarea,
        descripcion: this.nuevaTarea.descripcion.trim(),
        tecnicoId,
        // Con técnico asignado por el personal, el responsable es él.
        responsable: tecnico?.nombre ?? (this.nuevaTarea.responsable?.trim() || undefined),
        recurrencia: this.nuevaTarea.recurrencia || undefined,
      };
      const id = await this.tareasService.agregarTarea(datos);
      this.cerrarModalTarea();
      this.toast.ok('Tarea creada', this.nombrePiscina(datos.piscinaId));
      // El panel del personal muestra las tareas abiertas: se añade sin recargar.
      if (this.rol() !== 'tecnico') this.tareas.update((l) => [{ ...datos, id }, ...l]);
      if (this.rol() === 'tecnico') this.cargarMisTareas();
      if (this.piscinaTecnico()?.id === this.nuevaTarea.piscinaId) {
        this.cargarTareasDePiscina(this.nuevaTarea.piscinaId);
      }
    } catch (err) {
      console.error('Error creando tarea:', err);
      this.errorModalTarea.set('No se pudo crear la tarea. Inténtalo de nuevo.');
    } finally {
      this.guardandoTarea.set(false);
    }
  }

  /** Avanza el estado: pendiente → en curso → (resolución) completada. */
  async avanzarEstadoTarea(tarea: Tarea): Promise<void> {
    if (!tarea.id) return;
    if (tarea.estado === 'en progreso') {
      this.tareaSeleccionada.set(null);
      this.resolucionTexto = tarea.resolucion || '';
      this.tareaACompletar.set(tarea);
      return;
    }
    const nuevoEstado: EstadoTarea = tarea.estado === 'pendiente' ? 'en progreso' : 'pendiente';
    try {
      await this.tareasService.actualizarTarea(tarea.id, { estado: nuevoEstado });
      this.reemplazarTarea(tarea.id, { estado: nuevoEstado });
    } catch (err) {
      console.error('Error al actualizar estado:', err);
      this.toast.error('No se pudo cambiar el estado de la tarea');
    }
  }

  private reemplazarTarea(id: string, cambios: Partial<Tarea>): void {
    const aplicar = (lista: Tarea[]) => lista.map((t) => (t.id === id ? { ...t, ...cambios } : t));
    this.tareas.update(aplicar);
    this.tareasDePiscina.update(aplicar);
    this.misTareas.update(aplicar);
    const sel = this.tareaSeleccionada();
    if (sel?.id === id) this.tareaSeleccionada.set({ ...sel, ...cambios });
  }

  cerrarModalResolucion(): void {
    this.tareaACompletar.set(null);
    this.resolucionTexto = '';
  }

  async guardarResolucion(): Promise<void> {
    const tarea = this.tareaACompletar();
    if (!tarea?.id) return;

    this.guardandoResolucion.set(true);
    const cambios = {
      estado: 'completada' as const,
      resolucion: this.resolucionTexto,
      fechaVencimiento: hoyISO(),
    };
    try {
      const siguiente = await this.tareasService.completarTarea(tarea, cambios);
      this.reemplazarTarea(tarea.id, { ...cambios, siguienteId: siguiente?.id ?? tarea.siguienteId });
      if (siguiente) {
        this.tareas.update((l) => (l.length ? [siguiente, ...l] : l));
        if (this.piscinaTecnico()?.id === siguiente.piscinaId) this.tareasDePiscina.update((l) => [siguiente, ...l]);
        if (siguiente.tecnicoId && siguiente.tecnicoId === this.usuarioActual()?.uid) {
          this.misTareas.update((l) => [siguiente, ...l]);
        }
      }
      this.cerrarModalResolucion();
      this.toast.ok(
        'Tarea completada',
        siguiente ? `La siguiente vence el ${formatearFecha(siguiente.fechaVencimiento)}.` : undefined,
      );
    } catch (err) {
      console.error('Error al guardar resolución:', err);
      this.toast.error('No se pudo completar la tarea', 'Comprueba que tu sesión sigue activa.');
    } finally {
      this.guardandoResolucion.set(false);
    }
  }

  abrirDetalleTarea(tarea: Tarea): void {
    this.tareaSeleccionada.set(tarea);
  }

  // ---------- Gestor ----------
  buscarGestor(valor: string): void {
    this.terminoBuscadorGestor.set(valor);
    this.paginaActualGestor.set(0);
  }

  paginaAnteriorGestor(): void {
    this.paginaActualGestor.update((p) => Math.max(0, p - 1));
  }

  paginaSiguienteGestor(): void {
    this.paginaActualGestor.update((p) => Math.min(this.totalPaginasGestor() - 1, p + 1));
  }

  verTareaGestor(id: string | undefined): void {
    if (id) this.router.navigate(['/tareas', id]);
  }

  async facturarTareaGestor(tarea: Tarea): Promise<void> {
    if (!tarea.id) return;
    const ok = await this.confirm.confirmar({
      titulo: 'Marcar como facturada',
      mensaje: tarea.descripcion,
      confirmar: 'Facturar',
    });
    if (!ok) return;
    try {
      await this.tareasService.actualizarTarea(tarea.id, { estado: 'facturado' });
      this.reemplazarTarea(tarea.id, { estado: 'facturado' });
      this.toast.ok('Tarea facturada');
    } catch (err) {
      console.error('Error al facturar tarea:', err);
      this.toast.error('No se pudo marcar como facturada');
    }
  }

  async desfacturarTareaGestor(tarea: Tarea): Promise<void> {
    if (!tarea.id) return;
    const ok = await this.confirm.confirmar({
      titulo: 'Quitar de facturadas',
      mensaje: 'La tarea volverá al estado completada.',
      confirmar: 'Quitar',
    });
    if (!ok) return;
    try {
      await this.tareasService.actualizarTarea(tarea.id, { estado: 'completada' });
      this.reemplazarTarea(tarea.id, { estado: 'completada' });
    } catch (err) {
      console.error('Error al desfacturar tarea:', err);
      this.toast.error('No se pudo cambiar el estado de la tarea');
    }
  }

  async eliminarTareaGestor(tarea: Tarea): Promise<void> {
    if (!tarea.id) return;
    const ok = await this.confirm.confirmar({
      titulo: 'Eliminar tarea',
      mensaje: `«${tarea.descripcion}» se eliminará definitivamente.`,
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.tareasService.eliminarTarea(tarea.id);
      this.tareas.update((lista) => lista.filter((t) => t.id !== tarea.id));
      this.toast.ok('Tarea eliminada');
    } catch (err) {
      console.error('Error al eliminar tarea:', err);
      this.toast.error('No se pudo eliminar la tarea');
    }
  }
}
