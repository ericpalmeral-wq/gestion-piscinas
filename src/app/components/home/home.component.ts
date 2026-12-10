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
import { Piscina } from '../../models/piscina';
import { Tarea } from '../../models/tarea';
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

  usuarioActual = signal<Usuario | null>(null);
  cargando = signal(true);
  generandoControles = signal(false);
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
  cloroEditado: number | null = null;
  phEditado: number | null = null;

  // Nueva tarea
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
      this.ajustesService.obtenerAjustes().subscribe((a) => this.verano.set(a.temporadaVerano));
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

  private cargarRevisiones(): void {
    // Si las reglas de Firestore aún no permiten la consulta, el aviso no se muestra.
    this.componentesService.obtenerRevisionesPendientes(30).subscribe({
      next: (lista) => this.revisiones.set(lista),
      error: () => this.revisiones.set([]),
    });
  }

  piscinasLimpiezaAtrasada = computed(() =>
    this.teselas().filter((t) => t.estado === 'warn').map((t) => t.piscina),
  );

  private cargarDatosDashboard(usuario: Usuario): void {
    const rol = usuario.rol;
    if (rol === 'administrador' || rol === 'tecnico') this.cargarRevisiones();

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
      this.piscinasService.obtenerPiscinasAsignadasATecnico(usuario.uid).subscribe({
        next: (piscinas) => {
          this.piscinasDelTecnico.set(
            piscinas.sort((a, b) => compararFechas(a.ultimaLimpieza, b.ultimaLimpieza)),
          );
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

  private errorCarga(): void {
    this.cargando.set(false);
    this.toast.error('No se pudieron cargar los datos', 'Revisa la conexión y recarga la página.');
  }

  nombrePiscina(piscinaId: string): string {
    const lista = this.piscinas().length ? this.piscinas() : this.piscinasDelTecnico();
    return lista.find((p) => p.id === piscinaId)?.nombre ?? 'Sin piscina';
  }

  totalLineas(lineas: LineaPresupuesto[]): number {
    return (lineas || []).reduce((acc, l) => acc + (l.total || 0), 0);
  }

  // ---------- Acciones de administrador ----------
  async generarControlesDiarios(): Promise<void> {
    const ok = await this.confirm.confirmar({
      titulo: 'Generar controles diarios',
      mensaje: 'Se añadirá un control con fecha de hoy al libro de registro de cada piscina.',
      confirmar: 'Generar',
    });
    if (!ok) return;

    this.generandoControles.set(true);
    try {
      const libros = await firstValueFrom(this.librosService.obtenerTodosLosLibros());
      if (!libros || libros.length === 0) {
        this.toast.aviso('No hay libros de registro', 'Abre el libro de cada piscina para crearlo.');
        return;
      }

      const fechaStr = hoyISO();
      let controlesAgregados = 0;

      for (const libro of libros) {
        const hora = 7 + Math.floor(Math.random() * 3);
        const minuto = Math.floor(Math.random() * 60);
        const control: ControlDiarioAgua = {
          fecha: fechaStr,
          hora: `${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`,
          idVaso: libro.piscinaId || 'vaso-principal',
          ph: parseFloat((7.2 + Math.random() * 0.6).toFixed(1)),
          desinfectanteResidualLibreMgL: parseFloat((0.5 + Math.random() * 1.5).toFixed(2)),
          desinfectanteResidualCombinadoMgL: parseFloat((Math.random() * 0.6).toFixed(2)),
          turbidezNTU: parseFloat((0.1 + Math.random() * 0.4).toFixed(2)),
          transparenciaCorrecta: true,
          color: 'Cristalino',
          olor: 'Normal',
          temperaturaAguaC: parseFloat((24 + Math.random() * 4).toFixed(1)),
          observaciones: 'Control diario - valores dentro de parámetros normales',
        };
        await this.librosService.agregarControlDiarioAgua(libro.id!, control);
        controlesAgregados++;
      }

      this.toast.ok(`${controlesAgregados} controles añadidos`, `Fecha ${formatearFecha(fechaStr)}.`);
    } catch (error) {
      console.error('Error al generar controles diarios:', error);
      this.toast.error('No se pudieron generar los controles', 'Inténtalo de nuevo.');
    } finally {
      this.generandoControles.set(false);
    }
  }

  async cambiarEstadoPresupuesto(presupuesto: Presupuesto): Promise<void> {
    if (!presupuesto.id) return;
    const nuevoEstado: 'pendiente' | 'aceptado' = presupuesto.estado === 'pendiente' ? 'aceptado' : 'pendiente';
    try {
      await this.presupuestosService.actualizarPresupuesto(presupuesto.id, { estado: nuevoEstado });
      this.presupuestos.update((lista) =>
        lista.map((p) => (p.id === presupuesto.id ? { ...p, estado: nuevoEstado } : p)),
      );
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
        const control: ControlDiarioAgua = {
          fecha: hoyISO(ahora),
          hora: `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`,
          idVaso: piscina.id || 'vaso-principal',
          ph: cambios.pHAgua ?? piscina.pHAgua ?? 7.4,
          desinfectanteResidualLibreMgL: cambios.nivelCloro ?? piscina.nivelCloro ?? 1.0,
          desinfectanteResidualCombinadoMgL: parseFloat((Math.random() * 0.4).toFixed(2)),
          turbidezNTU: parseFloat((0.2 + Math.random() * 0.3).toFixed(2)),
          transparenciaCorrecta: true,
          color: 'Cristalino',
          olor: 'Normal',
          temperaturaAguaC: parseFloat((25 + Math.random() * 3).toFixed(1)),
          observaciones: 'Control registrado por técnico',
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

  async registrarLimpiezaHoy(): Promise<void> {
    const piscina = this.piscinaTecnico();
    if (!piscina?.id) return;
    this.actualizandoPiscina.set(piscina.id);
    try {
      const ahora = new Date();
      await this.piscinasService.actualizarPiscina(piscina.id, { ultimaLimpieza: ahora });
      this.actualizarPiscinaLocal(piscina.id, { ultimaLimpieza: ahora });
      this.toast.ok('Limpieza registrada', piscina.nombre);
    } catch {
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
    };
  }

  abrirModalTarea(piscina: Piscina): void {
    this.nuevaTarea = this.crearTareaVacia();
    this.nuevaTarea.piscinaId = piscina.id || '';
    this.nuevaTarea.responsable = this.usuarioActual()?.nombre || '';
    this.errorModalTarea.set('');
    this.mostrarModalTarea.set(true);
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
      await this.tareasService.agregarTarea(this.nuevaTarea);
      this.cerrarModalTarea();
      this.toast.ok('Tarea creada');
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
      await this.tareasService.actualizarTarea(tarea.id, cambios);
      this.reemplazarTarea(tarea.id, cambios);
      this.cerrarModalResolucion();
      this.toast.ok('Tarea completada');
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
