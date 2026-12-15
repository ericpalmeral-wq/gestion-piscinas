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
import { CLASE_PRIORIDAD } from '../home/home.component';
import { PresupuestosService } from '../../services/presupuestos.service';
import { UsuariosService } from '../../services/usuarios.service';
import { AjustesService } from '../../services/ajustes.service';
import { Presupuesto } from '../../models/presupuesto';
import { Usuario } from '../../models/usuario';
import { csvFacturacion, descargarCsv, fechaDeFacturacion } from '../../utils/exportar-facturacion';
import { firstValueFrom } from 'rxjs';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre',
  'octubre', 'noviembre', 'diciembre'];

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
  private presupuestosService = inject(PresupuestosService);
  private usuariosService = inject(UsuariosService);
  private ajustesService = inject(AjustesService);

  /** El gestor puede devolver una tarea facturada por error, pero no borrarla. */
  readonly esGestor = inject(AuthService).obtenerUsuarioActual()?.rol === 'gestor';

  readonly CLASE_PRIORIDAD = CLASE_PRIORIDAD;
  readonly formatearFecha = formatearFecha;
  readonly fechaDeFacturacion = fechaDeFacturacion;
  readonly elementosPorPagina = 15;

  tareas = signal<Tarea[]>([]);
  piscinas = signal<Piscina[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);
  busqueda = signal('');
  /** Mes de facturación 'AAAA-MM', o '' para todos. */
  mes = signal('');
  pagina = signal(0);
  exportando = signal(false);
  private tecnicos = signal<Usuario[]>([]);

  /** Meses con tareas facturadas, del más reciente al más antiguo. */
  meses = computed(() => {
    const claves = new Set(this.tareas().map(t => fechaDeFacturacion(t).slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)));
    return [...claves].sort().reverse().map(m => ({
      valor: m,
      etiqueta: `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`,
    }));
  });

  private nombres = computed(() => new Map(this.piscinas().map(p => [p.id, p.nombre])));

  filtradas = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    const mes = this.mes();
    return this.tareas().filter(
      t =>
        (!mes || fechaDeFacturacion(t).startsWith(mes)) && (
        !q ||
        t.descripcion.toLowerCase().includes(q) ||
        this.nombrePiscina(t.piscinaId).toLowerCase().includes(q) ||
        (t.responsable ?? '').toLowerCase().includes(q)),
    );
  });

  totalPaginas = computed(() => Math.max(1, Math.ceil(this.filtradas().length / this.elementosPorPagina)));
  paginadas = computed(() => {
    const inicio = this.pagina() * this.elementosPorPagina;
    return this.filtradas().slice(inicio, inicio + this.elementosPorPagina);
  });

  ngOnInit(): void {
    this.piscinasService.obtenerPiscinas().subscribe({
      next: p => this.piscinas.set(p),
      error: () => {},
    });
    this.usuariosService.obtenerTecnicos().subscribe({ next: t => this.tecnicos.set(t), error: () => {} });
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.tareasService.obtenerTareasFacturadas().subscribe({
      next: t => {
        this.tareas.set(t.sort((a, b) => compararFechas(fechaDeFacturacion(b), fechaDeFacturacion(a))));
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

  setMes(m: string): void {
    this.mes.set(m);
    this.pagina.set(0);
  }

  /** Descarga en CSV las tareas que se ven (mes y búsqueda), con cliente e importes. */
  async exportar(): Promise<void> {
    const tareas = this.filtradas();
    if (!tareas.length) return;
    this.exportando.set(true);
    try {
      const ids = [...new Set(tareas.map(t => t.presupuestoId).filter((id): id is string => !!id))];
      const [ajustes, ...presupuestos] = await Promise.all([
        firstValueFrom(this.ajustesService.obtenerAjustes()),
        ...ids.map(id => firstValueFrom(this.presupuestosService.obtenerPresupuesto(id))),
      ]);
      const csv = csvFacturacion(tareas, {
        piscinas: new Map(this.piscinas().map(p => [p.id!, p])),
        presupuestos: new Map(
          presupuestos.filter((p): p is Presupuesto => !!p).map(p => [p.id!, p]),
        ),
        ivaPorDefecto: ajustes.iva,
        nombreTecnico: email => this.tecnicos().find(t => t.uid === email)?.nombre ?? email,
      });
      descargarCsv(`tareas-facturadas-${this.mes() || 'todas'}.csv`, csv);
      this.toast.ok('CSV descargado', `${tareas.length} ${tareas.length === 1 ? 'tarea' : 'tareas'}.`);
    } catch {
      this.toast.error('No se pudo generar el CSV');
    } finally {
      this.exportando.set(false);
    }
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
      await this.tareasService.devolverTareaFacturada(t.id);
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
