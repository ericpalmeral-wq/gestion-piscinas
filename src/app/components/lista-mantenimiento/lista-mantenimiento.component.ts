import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { PresupuestosMantenimientoService } from '../../services/presupuestos-mantenimiento.service';
import { PresupuestoPdfService } from '../../services/presupuesto-pdf.service';
import {
  ESTADOS_PM, EstadoPresupuestoMantenimiento, PresupuestoMantenimiento, totalesMantenimiento,
} from '../../models/presupuesto-mantenimiento';
import { PlantillaMantenimiento } from '../../models/plantilla-mantenimiento';
import { compararFechas, formatearFecha } from '../../utils/fechas';
import { formatearEuros } from '../../utils/piscina-estado';
import { IconComponent } from '../../shared/ui/icon.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';

type Filtro = 'todos' | EstadoPresupuestoMantenimiento;

@Component({
  selector: 'app-lista-mantenimiento',
  standalone: true,
  imports: [RouterLink, IconComponent, EmptyStateComponent],
  templateUrl: './lista-mantenimiento.component.html',
  styleUrls: ['./lista-mantenimiento.component.css'],
})
export class ListaMantenimientoComponent implements OnInit {
  private servicio = inject(PresupuestosMantenimientoService);
  private pdf = inject(PresupuestoPdfService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  vista = input<'presupuestos' | 'plantillas'>('presupuestos');

  readonly ESTADOS = ESTADOS_PM;
  readonly formatearFecha = formatearFecha;
  readonly formatearEuros = formatearEuros;

  presupuestos = signal<PresupuestoMantenimiento[]>([]);
  plantillas = signal<PlantillaMantenimiento[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);
  busqueda = signal('');
  filtro = signal<Filtro>('todos');
  ocupado = signal<string | null>(null);

  conteo = computed(() => {
    const l = this.presupuestos();
    const c: Record<string, number> = { todos: l.length };
    ESTADOS_PM.forEach(e => (c[e.valor] = l.filter(p => p.estado === e.valor).length));
    return c;
  });

  /** Ingreso mensual sin IVA de los presupuestos aceptados. */
  cuotaAceptada = computed(() =>
    this.presupuestos().filter(p => p.estado === 'aceptado').reduce((acc, p) => acc + p.cuotaMensual, 0),
  );

  filtrados = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    const f = this.filtro();
    return this.presupuestos().filter(
      p =>
        (f === 'todos' || p.estado === f) &&
        (!q ||
          p.numero.toLowerCase().includes(q) ||
          p.cliente.nombre.toLowerCase().includes(q) ||
          (p.piscinaNombre ?? '').toLowerCase().includes(q)),
    );
  });

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    forkJoin({
      presupuestos: this.servicio.obtenerPresupuestos(),
      plantillas: this.servicio.obtenerPlantillas(),
    }).subscribe({
      next: ({ presupuestos, plantillas }) => {
        this.presupuestos.set(
          presupuestos.sort((a, b) => compararFechas(b.fechaCreacion ?? b.fecha, a.fechaCreacion ?? a.fecha)),
        );
        this.plantillas.set(plantillas);
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se pudieron cargar los presupuestos de mantenimiento.');
        this.cargando.set(false);
      },
    });
  }

  infoEstado(e: EstadoPresupuestoMantenimiento) {
    return ESTADOS_PM.find(x => x.valor === e) ?? ESTADOS_PM[0];
  }

  mensualConIva(p: PresupuestoMantenimiento): number {
    return totalesMantenimiento(p).mensual;
  }

  usosDe(plantillaId: string | undefined): number {
    return this.presupuestos().filter(p => p.plantillaId === plantillaId).length;
  }

  nuevo(plantillaId?: string): void {
    this.router.navigate(['/presupuestos', 'mantenimiento', 'nuevo'], {
      queryParams: plantillaId ? { plantilla: plantillaId } : {},
    });
  }

  // ---------- Presupuestos ----------

  async descargar(p: PresupuestoMantenimiento): Promise<void> {
    if (!p.id) return;
    this.ocupado.set(p.id);
    try {
      await this.pdf.descargarMantenimiento(p);
    } catch {
      this.toast.error('No se pudo generar el PDF');
    } finally {
      this.ocupado.set(null);
    }
  }

  async duplicar(p: PresupuestoMantenimiento): Promise<void> {
    if (!p.id) return;
    this.ocupado.set(p.id);
    try {
      const copia = await this.servicio.duplicarPresupuesto(p);
      this.toast.ok(`Copia creada: ${copia.numero}`, 'Cambia el cliente y la cuota.');
      this.router.navigate(['/presupuestos', 'mantenimiento', copia.id]);
    } catch {
      this.toast.error('No se pudo duplicar el presupuesto');
    } finally {
      this.ocupado.set(null);
    }
  }

  async eliminar(p: PresupuestoMantenimiento): Promise<void> {
    if (!p.id) return;
    const ok = await this.confirm.confirmar({
      titulo: `¿Eliminar ${p.numero}?`,
      mensaje: `Presupuesto de ${p.cliente.nombre || 'cliente sin nombre'}. No se puede deshacer.`,
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.servicio.eliminarPresupuesto(p.id);
      this.presupuestos.update(l => l.filter(x => x.id !== p.id));
      this.toast.ok('Presupuesto eliminado');
    } catch {
      this.toast.error('No se pudo eliminar el presupuesto');
    }
  }

  // ---------- Plantillas ----------

  async predeterminar(pl: PlantillaMantenimiento): Promise<void> {
    if (!pl.id || pl.predeterminada) return;
    try {
      await this.servicio.marcarPredeterminada(pl.id);
      this.plantillas.update(l =>
        l.map(x => ({ ...x, predeterminada: x.id === pl.id }))
          .sort((a, b) => Number(b.predeterminada) - Number(a.predeterminada) || a.nombre.localeCompare(b.nombre, 'es')),
      );
      this.toast.ok(`«${pl.nombre}» se usará por defecto`);
    } catch {
      this.toast.error('No se pudo cambiar la plantilla por defecto');
    }
  }

  async duplicarPlantilla(pl: PlantillaMantenimiento): Promise<void> {
    const { id: _id, fechaCreacion: _fc, fechaActualizacion: _fa, ...resto } = pl;
    try {
      const id = await this.servicio.crearPlantilla({
        ...resto,
        nombre: `${pl.nombre} (copia)`.slice(0, 120),
        predeterminada: false,
        servicios: [...pl.servicios],
      });
      this.router.navigate(['/presupuestos', 'plantillas', id]);
    } catch {
      this.toast.error('No se pudo duplicar la plantilla');
    }
  }

  async eliminarPlantilla(pl: PlantillaMantenimiento): Promise<void> {
    if (!pl.id) return;
    const ok = await this.confirm.confirmar({
      titulo: `¿Eliminar «${pl.nombre}»?`,
      mensaje: 'Los presupuestos hechos con ella se conservan tal cual.',
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.servicio.eliminarPlantilla(pl.id);
      this.plantillas.update(l => l.filter(x => x.id !== pl.id));
      this.toast.ok('Plantilla eliminada');
    } catch {
      this.toast.error('No se pudo eliminar la plantilla');
    }
  }
}
