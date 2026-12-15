import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { TareasService } from '../../services/tareas.service';
import { PiscinasService } from '../../services/piscinas.service';
import { ETIQUETA_RECURRENCIA, RECURRENCIAS, Tarea } from '../../models/tarea';
import { Usuario } from '../../models/usuario';
import { UsuariosService } from '../../services/usuarios.service';
import { Piscina } from '../../models/piscina';
import { compararFechas, diasDesde, formatearFecha, hoyISO } from '../../utils/fechas';
import { IconComponent } from '../../shared/ui/icon.component';
import { ModalComponent } from '../../shared/ui/modal.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';
import { AuthService } from '../../services/auth.service';
import { CLASE_ESTADO_TAREA, CLASE_PRIORIDAD, ETIQUETA_ESTADO_TAREA } from '../home/home.component';

type FiltroEstado = 'activas' | 'pendiente' | 'en progreso' | 'completada';

const SIGUIENTE_ESTADO: Record<string, Tarea['estado']> = {
  pendiente: 'en progreso',
  'en progreso': 'completada',
  completada: 'pendiente',
};

@Component({
  selector: 'app-lista-tareas',
  standalone: true,
  imports: [RouterLink, FormsModule, IconComponent, ModalComponent, PageHeaderComponent, EmptyStateComponent],
  templateUrl: './lista-tareas.component.html',
  styleUrls: ['./lista-tareas.component.css'],
})
export class ListaTareasComponent implements OnInit {
  private tareasService = inject(TareasService);
  private piscinasService = inject(PiscinasService);
  private usuariosService = inject(UsuariosService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  /** El gestor solo ve las tareas y factura las completadas. */
  readonly esGestor = inject(AuthService).obtenerUsuarioActual()?.rol === 'gestor';

  readonly ETIQUETA_ESTADO = ETIQUETA_ESTADO_TAREA;
  readonly CLASE_ESTADO = CLASE_ESTADO_TAREA;
  readonly CLASE_PRIORIDAD = CLASE_PRIORIDAD;
  readonly formatearFecha = formatearFecha;
  readonly elementosPorPagina = 12;
  readonly prioridades: Tarea['prioridad'][] = ['baja', 'media', 'alta'];
  readonly RECURRENCIAS = RECURRENCIAS;
  readonly ETIQUETA_RECURRENCIA = ETIQUETA_RECURRENCIA;

  tareas = signal<Tarea[]>([]);
  piscinas = signal<Piscina[]>([]);
  tecnicos = signal<Usuario[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);

  busqueda = signal('');
  filtro = signal<FiltroEstado>('activas');
  pagina = signal(0);

  // Nueva tarea
  modalNueva = signal(false);
  guardando = signal(false);
  intentado = signal(false);
  nueva: Tarea = this.tareaVacia();

  // Completar
  aCompletar = signal<Tarea | null>(null);
  resolucion = '';

  private nombres = computed(() => new Map(this.piscinas().map(p => [p.id, p.nombre])));

  conteo = computed(() => {
    const t = this.tareas();
    return {
      activas: t.filter(x => x.estado !== 'completada').length,
      pendiente: t.filter(x => x.estado === 'pendiente').length,
      'en progreso': t.filter(x => x.estado === 'en progreso').length,
      completada: t.filter(x => x.estado === 'completada').length,
    };
  });

  filtradas = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    const f = this.filtro();
    return this.tareas().filter(t => {
      const pasaEstado = f === 'activas' ? t.estado !== 'completada' : t.estado === f;
      if (!pasaEstado) return false;
      if (!q) return true;
      return (
        t.descripcion.toLowerCase().includes(q) ||
        this.nombrePiscina(t.piscinaId).toLowerCase().includes(q) ||
        (t.responsable ?? '').toLowerCase().includes(q) ||
        (t.tecnicoId ?? '').toLowerCase().includes(q)
      );
    });
  });

  totalPaginas = computed(() => Math.max(1, Math.ceil(this.filtradas().length / this.elementosPorPagina)));

  paginadas = computed(() => {
    const inicio = this.pagina() * this.elementosPorPagina;
    return this.filtradas().slice(inicio, inicio + this.elementosPorPagina);
  });

  ngOnInit(): void {
    const estado = this.route.snapshot.queryParamMap.get('estado') as FiltroEstado | null;
    if (estado && ['activas', 'pendiente', 'en progreso', 'completada'].includes(estado)) this.filtro.set(estado);
    const piscinas$ = this.esGestor
      ? (this.piscinasService.obtenerNombresPiscinas() as unknown as Observable<Piscina[]>)
      : this.piscinasService.obtenerPiscinas();
    piscinas$.subscribe({
      next: p => this.piscinas.set(p.sort((a: Piscina, b: Piscina) => a.nombre.localeCompare(b.nombre, 'es'))),
      error: () => {},
    });
    this.usuariosService.obtenerTecnicos().subscribe({
      next: t => this.tecnicos.set(t.filter(u => u.estado !== 'inactivo').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))),
      error: () => {},
    });
    this.cargarTareas();
  }

  /** Técnicos para el desplegable: primero los asignados a la piscina elegida. */
  tecnicosPara(piscinaId: string): { dePiscina: Usuario[]; otros: Usuario[] } {
    const asignados = this.piscinas().find(p => p.id === piscinaId)?.tecnicosAsignados ?? [];
    const todos = this.tecnicos();
    return {
      dePiscina: todos.filter(t => asignados.includes(t.uid)),
      otros: todos.filter(t => !asignados.includes(t.uid)),
    };
  }

  nombreTecnico(email: string | undefined): string {
    if (!email) return '';
    return this.tecnicos().find(t => t.uid === email)?.nombre ?? email;
  }

  cargarTareas(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.tareasService.obtenerTodasLasTareas().subscribe({
      next: tareas => {
        this.tareas.set(
          tareas.filter(t => t.estado !== 'facturado').sort((a, b) => compararFechas(b.fechaCreacion, a.fechaCreacion)),
        );
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se pudieron cargar las tareas.');
        this.cargando.set(false);
      },
    });
  }

  nombrePiscina(id: string): string {
    return this.nombres().get(id) ?? this.tareas().find(t => t.piscinaId === id)?.piscinaNombre ?? 'Sin piscina';
  }

  /** Días hasta el vencimiento; negativo si ya ha vencido. Solo para tareas abiertas. */
  diasVencimiento(t: Tarea): number | null {
    if (t.estado === 'completada') return null;
    const d = diasDesde(t.fechaVencimiento);
    return d === null ? null : -d;
  }

  textoVencimiento(t: Tarea): string {
    const d = this.diasVencimiento(t);
    if (t.estado === 'completada') return `Hecha el ${formatearFecha(t.fechaVencimiento)}`;
    if (d === null) return 'Sin fecha';
    if (d < 0) return `Vencida hace ${-d} ${d === -1 ? 'día' : 'días'}`;
    if (d === 0) return 'Vence hoy';
    if (d === 1) return 'Vence mañana';
    return `Vence el ${formatearFecha(t.fechaVencimiento)}`;
  }

  // ---------- Filtros ----------

  buscar(valor: string): void {
    this.busqueda.set(valor);
    this.pagina.set(0);
  }

  setFiltro(f: FiltroEstado): void {
    this.filtro.set(f);
    this.pagina.set(0);
  }

  irAPagina(n: number): void {
    if (n >= 0 && n < this.totalPaginas()) this.pagina.set(n);
  }

  // ---------- Acciones ----------

  async avanzarEstado(t: Tarea): Promise<void> {
    if (!t.id || this.esGestor) return;
    const siguiente = SIGUIENTE_ESTADO[t.estado];
    if (siguiente === 'completada') {
      this.resolucion = t.resolucion ?? '';
      this.aCompletar.set(t);
      return;
    }
    if (t.estado === 'completada') {
      const ok = await this.confirm.confirmar({
        titulo: '¿Reabrir la tarea?',
        mensaje: 'Volverá a estar pendiente.',
        confirmar: 'Reabrir',
      });
      if (!ok) return;
    }
    try {
      await this.tareasService.actualizarTarea(t.id, { estado: siguiente });
      this.actualizarLocal(t.id, { estado: siguiente });
    } catch {
      this.toast.error('No se pudo cambiar el estado');
    }
  }

  async completar(): Promise<void> {
    const t = this.aCompletar();
    if (!t?.id) return;
    const cambios: Partial<Tarea> = {
      estado: 'completada',
      resolucion: this.resolucion.trim(),
      fechaVencimiento: hoyISO(),
    };
    this.guardando.set(true);
    try {
      const siguiente = await this.tareasService.completarTarea(t, cambios);
      this.actualizarLocal(t.id, { ...cambios, siguienteId: siguiente?.id ?? t.siguienteId });
      if (siguiente) this.tareas.update(lista => [siguiente, ...lista]);
      this.aCompletar.set(null);
      this.toast.ok(
        'Tarea completada',
        siguiente ? `La siguiente vence el ${formatearFecha(siguiente.fechaVencimiento)}.` : undefined,
      );
    } catch {
      this.toast.error('No se pudo completar la tarea');
    } finally {
      this.guardando.set(false);
    }
  }

  async facturar(t: Tarea): Promise<void> {
    if (!t.id) return;
    const ok = await this.confirm.confirmar({
      titulo: '¿Marcar como facturada?',
      mensaje: 'La tarea pasará a «Tareas facturadas» y dejará de aparecer aquí.',
      confirmar: 'Facturar',
    });
    if (!ok) return;
    try {
      await this.tareasService.actualizarTarea(t.id, { estado: 'facturado' });
      this.tareas.update(lista => lista.filter(x => x.id !== t.id));
      this.toast.ok('Tarea facturada');
    } catch {
      this.toast.error('No se pudo facturar la tarea');
    }
  }

  async eliminar(t: Tarea): Promise<void> {
    if (!t.id) return;
    const ok = await this.confirm.confirmar({
      titulo: '¿Eliminar esta tarea?',
      mensaje: t.descripcion,
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.tareasService.eliminarTarea(t.id);
      this.tareas.update(lista => lista.filter(x => x.id !== t.id));
      this.toast.ok('Tarea eliminada');
    } catch {
      this.toast.error('No se pudo eliminar la tarea');
    }
  }

  ver(t: Tarea): void {
    if (t.id) this.router.navigate(['/tareas', t.id]);
  }

  private actualizarLocal(id: string, cambios: Partial<Tarea>): void {
    this.tareas.update(lista => lista.map(x => (x.id === id ? { ...x, ...cambios } : x)));
  }

  // ---------- Nueva tarea ----------

  private tareaVacia(): Tarea {
    return {
      piscinaId: '',
      descripcion: '',
      estado: 'pendiente',
      prioridad: 'media',
      fechaCreacion: new Date().toISOString(),
      fechaVencimiento: hoyISO(),
      responsable: '',
      tecnicoId: '',
      recurrencia: null,
    };
  }

  abrirNueva(): void {
    this.nueva = this.tareaVacia();
    this.intentado.set(false);
    this.modalNueva.set(true);
  }

  async guardarNueva(): Promise<void> {
    this.intentado.set(true);
    if (!this.nueva.piscinaId || !this.nueva.descripcion.trim() || !this.nueva.fechaVencimiento) return;
    this.guardando.set(true);
    try {
      const tecnicoId = this.nueva.tecnicoId || undefined;
      await this.tareasService.agregarTarea({
        ...this.nueva,
        descripcion: this.nueva.descripcion.trim(),
        piscinaNombre: this.nombrePiscina(this.nueva.piscinaId),
        tecnicoId,
        // Si hay técnico asignado, el responsable es él.
        responsable: tecnicoId ? this.nombreTecnico(tecnicoId) : this.nueva.responsable?.trim() || undefined,
        recurrencia: this.nueva.recurrencia || undefined,
        fechaCreacion: new Date().toISOString(),
      });
      this.modalNueva.set(false);
      this.toast.ok('Tarea creada');
      this.cargarTareas();
    } catch {
      this.toast.error('No se pudo crear la tarea');
    } finally {
      this.guardando.set(false);
    }
  }
}
