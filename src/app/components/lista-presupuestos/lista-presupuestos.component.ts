import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { PresupuestosService } from '../../services/presupuestos.service';
import { AjustesService } from '../../services/ajustes.service';
import { PiscinasService } from '../../services/piscinas.service';
import { PresupuestoPdfService, totalesPresupuesto } from '../../services/presupuesto-pdf.service';
import { Presupuesto } from '../../models/presupuesto';
import { Piscina } from '../../models/piscina';
import { compararFechas, formatearFecha } from '../../utils/fechas';
import { formatearEuros } from '../../utils/piscina-estado';
import { IconComponent } from '../../shared/ui/icon.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';

type Filtro = 'todos' | Presupuesto['estado'];

@Component({
  selector: 'app-lista-presupuestos',
  standalone: true,
  imports: [RouterLink, IconComponent, EmptyStateComponent],
  templateUrl: './lista-presupuestos.component.html',
  styleUrls: ['./lista-presupuestos.component.css'],
})
export class ListaPresupuestosComponent implements OnInit {
  private presupuestosService = inject(PresupuestosService);
  private ajustesService = inject(AjustesService);
  private piscinasService = inject(PiscinasService);
  private presupuestoPdf = inject(PresupuestoPdfService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly formatearFecha = formatearFecha;
  readonly formatearEuros = formatearEuros;
  readonly elementosPorPagina = 15;

  presupuestos = signal<Presupuesto[]>([]);
  piscinas = signal<Piscina[]>([]);
  ivaGlobal = signal(21);
  cargando = signal(true);
  error = signal<string | null>(null);
  busqueda = signal('');
  filtro = signal<Filtro>('todos');
  pagina = signal(0);
  generando = signal<string | null>(null);

  private mapaPiscinas = computed(() => new Map(this.piscinas().map(p => [p.id, p])));

  resumen = computed(() => {
    const l = this.presupuestos();
    const suma = (estado: Presupuesto['estado']) =>
      l.filter(p => p.estado === estado).reduce((acc, p) => acc + this.total(p), 0);
    return {
      todos: l.length,
      pendiente: l.filter(p => p.estado === 'pendiente').length,
      aceptado: l.filter(p => p.estado === 'aceptado').length,
      importePendiente: suma('pendiente'),
      importeAceptado: suma('aceptado'),
    };
  });

  filtrados = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    const f = this.filtro();
    return this.presupuestos().filter(
      p =>
        (f === 'todos' || p.estado === f) &&
        (!q || (p.descripcion ?? '').toLowerCase().includes(q) || this.nombrePiscina(p.piscinaId).toLowerCase().includes(q)),
    );
  });

  totalPaginas = computed(() => Math.max(1, Math.ceil(this.filtrados().length / this.elementosPorPagina)));
  paginados = computed(() => {
    const i = this.pagina() * this.elementosPorPagina;
    return this.filtrados().slice(i, i + this.elementosPorPagina);
  });

  ngOnInit(): void {
    this.ajustesService.obtenerAjustes().subscribe(a => this.ivaGlobal.set(a.iva));
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    forkJoin({
      presupuestos: this.presupuestosService.obtenerTodosLosPresupuestos(),
      piscinas: this.piscinasService.obtenerPiscinas(),
    }).subscribe({
      next: ({ presupuestos, piscinas }) => {
        this.piscinas.set(piscinas);
        this.presupuestos.set(presupuestos.sort((a, b) => compararFechas(b.fechaCreacion, a.fechaCreacion)));
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se pudieron cargar los presupuestos.');
        this.cargando.set(false);
      },
    });
  }

  nombrePiscina(id: string): string {
    return this.mapaPiscinas().get(id)?.nombre ?? 'Sin piscina';
  }

  total(p: Presupuesto): number {
    return totalesPresupuesto(p, this.ivaGlobal()).total;
  }

  buscar(v: string): void {
    this.busqueda.set(v);
    this.pagina.set(0);
  }

  setFiltro(f: Filtro): void {
    this.filtro.set(f);
    this.pagina.set(0);
  }

  irAPagina(n: number): void {
    if (n >= 0 && n < this.totalPaginas()) this.pagina.set(n);
  }

  nuevo(): void {
    this.router.navigate(['/presupuestos', 'nuevo']);
  }

  async cambiarEstado(p: Presupuesto): Promise<void> {
    if (!p.id) return;
    const nuevo: Presupuesto['estado'] = p.estado === 'pendiente' ? 'aceptado' : 'pendiente';
    try {
      const tareaId = await this.presupuestosService.actualizarPresupuesto(p.id, { estado: nuevo });
      this.presupuestos.update(l => l.map(x => (x.id === p.id ? { ...x, estado: nuevo, tareaId: tareaId ?? x.tareaId } : x)));
      if (nuevo === 'aceptado') {
        this.toast.ok('Marcado como aceptado', tareaId ? 'Se ha creado una tarea para la piscina.' : undefined);
      } else {
        this.toast.ok('Vuelve a estar pendiente');
      }
    } catch {
      this.toast.error('No se pudo cambiar el estado');
    }
  }

  async descargar(p: Presupuesto): Promise<void> {
    if (!p.id) return;
    this.generando.set(p.id);
    try {
      const piscina = this.mapaPiscinas().get(p.piscinaId);
      await this.presupuestoPdf.descargarPresupuesto(
        p,
        piscina ? { nombre: piscina.nombre, ubicacion: piscina.ubicacion } : null,
        this.ivaGlobal(),
      );
    } catch {
      this.toast.error('No se pudo generar el PDF');
    } finally {
      this.generando.set(null);
    }
  }

  async eliminar(p: Presupuesto): Promise<void> {
    if (!p.id) return;
    const ok = await this.confirm.confirmar({
      titulo: '¿Eliminar este presupuesto?',
      mensaje: `${p.descripcion || 'Presupuesto'} · ${formatearEuros(this.total(p))}. No se puede deshacer.`,
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.presupuestosService.eliminarPresupuesto(p.id);
      this.presupuestos.update(l => l.filter(x => x.id !== p.id));
      this.toast.ok('Presupuesto eliminado');
    } catch {
      this.toast.error('No se pudo eliminar el presupuesto');
    }
  }
}
