import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Tarea } from '../../models/tarea';
import { Piscina } from '../../models/piscina';
import { TareasService } from '../../services/tareas.service';
import { PiscinasService } from '../../services/piscinas.service';
import { aInputFecha, formatearFecha, hoyISO } from '../../utils/fechas';
import { IconComponent } from '../../shared/ui/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';
import { CLASE_ESTADO_TAREA, CLASE_PRIORIDAD, ETIQUETA_ESTADO_TAREA } from '../home/home.component';

@Component({
  selector: 'app-tarea-detalle',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, PageHeaderComponent],
  templateUrl: './tarea-detalle.component.html',
  styleUrls: ['./tarea-detalle.component.css'],
})
export class TareaDetalleComponent implements OnInit {
  private tareasService = inject(TareasService);
  private piscinasService = inject(PiscinasService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly ETIQUETA_ESTADO = ETIQUETA_ESTADO_TAREA;
  readonly CLASE_ESTADO = CLASE_ESTADO_TAREA;
  readonly CLASE_PRIORIDAD = CLASE_PRIORIDAD;
  readonly formatearFecha = formatearFecha;

  readonly estados: { valor: Tarea['estado']; etiqueta: string }[] = [
    { valor: 'pendiente', etiqueta: 'Pendiente' },
    { valor: 'en progreso', etiqueta: 'En curso' },
    { valor: 'completada', etiqueta: 'Completada' },
  ];
  readonly prioridades: Tarea['prioridad'][] = ['baja', 'media', 'alta'];

  tarea: Tarea = {
    piscinaId: '',
    descripcion: '',
    estado: 'pendiente',
    prioridad: 'media',
    fechaCreacion: new Date().toISOString(),
    fechaVencimiento: hoyISO(),
    responsable: '',
    resolucion: '',
  };

  piscinas = signal<Piscina[]>([]);
  cargando = signal(false);
  guardando = signal(false);
  intentado = signal(false);
  noEncontrada = signal(false);

  tareaId: string | null = null;
  esEdicion = false;
  soloLectura = false;

  get titulo(): string {
    if (this.soloLectura) return 'Tarea facturada';
    return this.esEdicion ? 'Editar tarea' : 'Nueva tarea';
  }

  get volverA(): string {
    return this.soloLectura || this.tarea.estado === 'facturado' ? '/tareas-facturadas' : '/tareas';
  }

  ngOnInit(): void {
    this.tareaId = this.route.snapshot.paramMap.get('id');
    this.soloLectura = this.route.snapshot.queryParamMap.get('modo') === 'ver';

    this.piscinasService.obtenerPiscinas().subscribe({
      next: p => this.piscinas.set(p.sort((a: Piscina, b: Piscina) => a.nombre.localeCompare(b.nombre, 'es'))),
      error: () => this.toast.error('No se pudieron cargar las piscinas'),
    });

    if (this.tareaId && this.tareaId !== 'nuevo') {
      this.esEdicion = true;
      this.cargarTarea(this.tareaId);
    } else {
      const piscinaId = this.route.snapshot.queryParamMap.get('piscinaId');
      if (piscinaId) this.tarea.piscinaId = piscinaId;
    }
  }

  private cargarTarea(id: string): void {
    this.cargando.set(true);
    this.tareasService.obtenerTarea(id).subscribe({
      next: tarea => {
        if (tarea) {
          this.tarea = {
            ...tarea,
            fechaVencimiento: aInputFecha(tarea.fechaVencimiento) || tarea.fechaVencimiento,
            responsable: tarea.responsable ?? '',
            resolucion: tarea.resolucion ?? '',
          };
          if (tarea.estado === 'facturado') this.soloLectura = true;
        } else {
          this.noEncontrada.set(true);
        }
        this.cargando.set(false);
      },
      error: () => {
        this.noEncontrada.set(true);
        this.cargando.set(false);
      },
    });
  }

  nombrePiscina(id: string): string {
    return this.piscinas().find(p => p.id === id)?.nombre ?? '—';
  }

  get valida(): boolean {
    return !!this.tarea.piscinaId && !!this.tarea.descripcion.trim() && !!this.tarea.fechaVencimiento;
  }

  async guardar(): Promise<void> {
    this.intentado.set(true);
    if (!this.valida || this.soloLectura) return;
    this.guardando.set(true);
    const datos: Tarea = {
      ...this.tarea,
      descripcion: this.tarea.descripcion.trim(),
      resolucion: (this.tarea.resolucion ?? '').trim(),
    };
    try {
      if (this.esEdicion && this.tareaId) {
        const { id, ...cambios } = datos;
        await this.tareasService.actualizarTarea(this.tareaId, cambios);
        this.toast.ok('Tarea guardada');
      } else {
        await this.tareasService.agregarTarea({ ...datos, fechaCreacion: new Date().toISOString() });
        this.toast.ok('Tarea creada');
      }
      this.router.navigate(['/tareas']);
    } catch {
      this.toast.error('No se pudo guardar la tarea');
    } finally {
      this.guardando.set(false);
    }
  }

  async facturar(): Promise<void> {
    if (!this.tareaId) return;
    const ok = await this.confirm.confirmar({
      titulo: '¿Marcar como facturada?',
      mensaje: 'La tarea pasará a «Tareas facturadas».',
      confirmar: 'Facturar',
    });
    if (!ok) return;
    this.guardando.set(true);
    try {
      await this.tareasService.actualizarTarea(this.tareaId, { estado: 'facturado' });
      this.toast.ok('Tarea facturada');
      this.router.navigate(['/tareas-facturadas']);
    } catch {
      this.toast.error('No se pudo facturar la tarea');
    } finally {
      this.guardando.set(false);
    }
  }

  async eliminar(): Promise<void> {
    if (!this.tareaId) return;
    const ok = await this.confirm.confirmar({
      titulo: '¿Eliminar esta tarea?',
      mensaje: this.tarea.descripcion,
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.tareasService.eliminarTarea(this.tareaId);
      this.toast.ok('Tarea eliminada');
      this.router.navigate([this.volverA]);
    } catch {
      this.toast.error('No se pudo eliminar la tarea');
    }
  }
}
