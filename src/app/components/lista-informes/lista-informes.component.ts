import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { InformesService } from '../../services/informes.service';
import { PiscinasService } from '../../services/piscinas.service';
import { InformePdfService } from '../../services/informe-pdf.service';
import { Informe } from '../../models/informe';
import { Piscina } from '../../models/piscina';
import { compararFechas, formatearFecha } from '../../utils/fechas';
import { IconComponent } from '../../shared/ui/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';

type Estado = Informe['estadoGeneral'];
type Filtro = 'todos' | Estado;

export const ETIQUETA_ESTADO_INFORME: Record<string, string> = { bien: 'Bien', regular: 'Regular', mal: 'Mal' };
export const CLASE_ESTADO_INFORME: Record<string, string> = { bien: 'badge-ok', regular: 'badge-warn', mal: 'badge-bad' };

@Component({
  selector: 'app-lista-informes',
  standalone: true,
  imports: [RouterLink, IconComponent, PageHeaderComponent, EmptyStateComponent],
  templateUrl: './lista-informes.component.html',
  styleUrls: ['./lista-informes.component.css'],
})
export class ListaInformesComponent implements OnInit {
  private informesService = inject(InformesService);
  private piscinasService = inject(PiscinasService);
  private informePdf = inject(InformePdfService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly ETIQUETA = ETIQUETA_ESTADO_INFORME;
  readonly CLASE = CLASE_ESTADO_INFORME;
  readonly formatearFecha = formatearFecha;
  readonly elementosPorPagina = 15;

  informes = signal<Informe[]>([]);
  piscinas = signal<Piscina[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);
  busqueda = signal('');
  filtro = signal<Filtro>('todos');
  pagina = signal(0);
  generando = signal<string | null>(null);

  private mapaPiscinas = computed(() => new Map(this.piscinas().map(p => [p.id, p])));

  conteo = computed(() => {
    const l = this.informes();
    return {
      todos: l.length,
      bien: l.filter(i => i.estadoGeneral === 'bien').length,
      regular: l.filter(i => i.estadoGeneral === 'regular').length,
      mal: l.filter(i => i.estadoGeneral === 'mal').length,
    };
  });

  piscinasSinInforme = computed(() => {
    const con = new Set(this.informes().map(i => i.piscinaId));
    return this.piscinas().filter(p => !!p.id && !con.has(p.id));
  });

  filtrados = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    const f = this.filtro();
    return this.informes().filter(
      i => (f === 'todos' || i.estadoGeneral === f) && (!q || this.nombrePiscina(i.piscinaId).toLowerCase().includes(q)),
    );
  });

  totalPaginas = computed(() => Math.max(1, Math.ceil(this.filtrados().length / this.elementosPorPagina)));
  paginados = computed(() => {
    const inicio = this.pagina() * this.elementosPorPagina;
    return this.filtrados().slice(inicio, inicio + this.elementosPorPagina);
  });

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    forkJoin({
      informes: this.informesService.obtenerTodosLosInformes(),
      piscinas: this.piscinasService.obtenerPiscinas(),
    }).subscribe({
      next: ({ informes, piscinas }) => {
        this.piscinas.set(piscinas.sort((a: Piscina, b: Piscina) => a.nombre.localeCompare(b.nombre, 'es')));
        this.informes.set(informes.sort((a, b) => compararFechas(b.fechaActualizacion, a.fechaActualizacion)));
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se pudieron cargar los informes.');
        this.cargando.set(false);
      },
    });
  }

  nombrePiscina(id: string): string {
    return this.mapaPiscinas().get(id)?.nombre ?? 'Piscina eliminada';
  }

  recuento(i: Informe) {
    const l = i.lineas ?? [];
    return {
      total: l.length,
      bien: l.filter(x => x.estado === 'bien').length,
      regular: l.filter(x => x.estado === 'regular').length,
      mal: l.filter(x => x.estado === 'mal').length,
    };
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

  nuevo(piscinaId?: string): void {
    this.router.navigate(['/informes', 'nuevo'], { queryParams: piscinaId ? { piscinaId } : {} });
  }

  async descargar(i: Informe): Promise<void> {
    if (!i.id) return;
    this.generando.set(i.id);
    try {
      const p = this.mapaPiscinas().get(i.piscinaId);
      await this.informePdf.descargar(i, { nombre: p?.nombre ?? 'Piscina', ubicacion: p?.ubicacion });
    } catch {
      this.toast.error('No se pudo generar el PDF');
    } finally {
      this.generando.set(null);
    }
  }

  async eliminar(i: Informe): Promise<void> {
    if (!i.id) return;
    const ok = await this.confirm.confirmar({
      titulo: '¿Eliminar este informe?',
      mensaje: `Informe de ${this.nombrePiscina(i.piscinaId)}. No se puede deshacer.`,
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.informesService.eliminarInforme(i.id);
      this.informes.update(l => l.filter(x => x.id !== i.id));
      this.toast.ok('Informe eliminado');
    } catch {
      this.toast.error('No se pudo eliminar el informe');
    }
  }
}
