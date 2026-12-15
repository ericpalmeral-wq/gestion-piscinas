import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TareasService } from '../../services/tareas.service';
import { PiscinasService } from '../../services/piscinas.service';
import { Tarea } from '../../models/tarea';
import { Piscina } from '../../models/piscina';
import { compararFechas, formatearFecha } from '../../utils/fechas';
import { IconComponent } from '../../shared/ui/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';
import { AuthService } from '../../services/auth.service';
import { Observable } from 'rxjs';
import { CLASE_PRIORIDAD } from '../home/home.component';

@Component({
  selector: 'app-lista-tareas-facturadas',
  standalone: true,
  imports: [RouterLink, IconComponent, PageHeaderComponent, EmptyStateComponent],
  templateUrl: './lista-tareas-facturadas.component.html',
  styleUrls: ['./lista-tareas-facturadas.component.css'],
})
export class ListaTareasFacturadasComponent implements OnInit {
  private tareasService = inject(TareasService);
  private piscinasService = inject(PiscinasService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  /** El gestor puede devolver una tarea facturada por error, pero no borrarla. */
  readonly esGestor = inject(AuthService).obtenerUsuarioActual()?.rol === 'gestor';

  readonly CLASE_PRIORIDAD = CLASE_PRIORIDAD;
  readonly formatearFecha = formatearFecha;
  readonly elementosPorPagina = 15;

  tareas = signal<Tarea[]>([]);
  piscinas = signal<Piscina[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);
  busqueda = signal('');
  pagina = signal(0);

  private nombres = computed(() => new Map(this.piscinas().map(p => [p.id, p.nombre])));

  filtradas = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    if (!q) return this.tareas();
    return this.tareas().filter(
      t =>
        t.descripcion.toLowerCase().includes(q) ||
        this.nombrePiscina(t.piscinaId).toLowerCase().includes(q) ||
        (t.responsable ?? '').toLowerCase().includes(q),
    );
  });

  totalPaginas = computed(() => Math.max(1, Math.ceil(this.filtradas().length / this.elementosPorPagina)));
  paginadas = computed(() => {
    const inicio = this.pagina() * this.elementosPorPagina;
    return this.filtradas().slice(inicio, inicio + this.elementosPorPagina);
  });

  ngOnInit(): void {
    const piscinas$ = this.esGestor
      ? (this.piscinasService.obtenerNombresPiscinas() as unknown as Observable<Piscina[]>)
      : this.piscinasService.obtenerPiscinas();
    piscinas$.subscribe({
      next: p => this.piscinas.set(p),
      error: () => {},
    });
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.tareasService.obtenerTareasFacturadas().subscribe({
      next: t => {
        this.tareas.set(t.sort((a, b) => compararFechas(b.fechaVencimiento, a.fechaVencimiento)));
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se pudieron cargar las tareas facturadas.');
        this.cargando.set(false);
      },
    });
  }

  nombrePiscina(id: string): string {
    return this.nombres().get(id) ?? this.tareas().find(t => t.piscinaId === id)?.piscinaNombre ?? 'Sin piscina';
  }

  buscar(v: string): void {
    this.busqueda.set(v);
    this.pagina.set(0);
  }

  irAPagina(n: number): void {
    if (n >= 0 && n < this.totalPaginas()) this.pagina.set(n);
  }

  async devolver(t: Tarea): Promise<void> {
    if (!t.id) return;
    const ok = await this.confirm.confirmar({
      titulo: '¿Devolver a tareas?',
      mensaje: 'Volverá a aparecer como completada, pendiente de facturar.',
      confirmar: 'Devolver',
    });
    if (!ok) return;
    try {
      await this.tareasService.actualizarTarea(t.id, { estado: 'completada' });
      this.tareas.update(l => l.filter(x => x.id !== t.id));
      this.toast.ok('Tarea devuelta a la lista');
    } catch {
      this.toast.error('No se pudo cambiar la tarea');
    }
  }

  async eliminar(t: Tarea): Promise<void> {
    if (!t.id || this.esGestor) return;
    const ok = await this.confirm.confirmar({
      titulo: '¿Eliminar esta tarea facturada?',
      mensaje: t.descripcion,
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.tareasService.eliminarTarea(t.id);
      this.tareas.update(l => l.filter(x => x.id !== t.id));
      this.toast.ok('Tarea eliminada');
    } catch {
      this.toast.error('No se pudo eliminar la tarea');
    }
  }
}
