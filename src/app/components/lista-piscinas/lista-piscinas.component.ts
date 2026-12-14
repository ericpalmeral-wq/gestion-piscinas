import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { PiscinasService } from '../../services/piscinas.service';
import { AuthService } from '../../services/auth.service';
import { UsuariosService } from '../../services/usuarios.service';
import { AJUSTES_POR_DEFECTO, AjustesService, TemporadaVerano } from '../../services/ajustes.service';
import { ETIQUETA_FORMA_PAGO, FORMAS_PAGO, FRECUENCIAS_LIMPIEZA, FormaPago, FrecuenciaLimpieza, Piscina } from '../../models/piscina';
import { Usuario } from '../../models/usuario';
import { FormularioPiscinaComponent } from '../formulario-piscina/formulario-piscina.component';
import { IconComponent } from '../../shared/ui/icon.component';
import { ModalComponent } from '../../shared/ui/modal.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';
import {
  EstadoTesela, ETIQUETA_TESELA, RANGO_CLORO, RANGO_PH, estadoTesela, formatearNumero, fueraDeRango,
} from '../../utils/piscina-estado';
import { etiquetaFrecuencia, frecuenciaActual, limpiezaVencida, temporadaActual } from '../../utils/temporada';
import { fechaRelativa } from '../../utils/fechas';

type FiltroEstado = 'todas' | EstadoTesela;

@Component({
  selector: 'app-lista-piscinas',
  standalone: true,
  imports: [
    FormularioPiscinaComponent,
    FormsModule,
    RouterLink,
    IconComponent,
    ModalComponent,
    PageHeaderComponent,
    EmptyStateComponent,
  ],
  templateUrl: './lista-piscinas.component.html',
  styleUrls: ['./lista-piscinas.component.css'],
})
export class ListaPiscinasComponent implements OnInit {
  private piscinasService = inject(PiscinasService);
  private authService = inject(AuthService);
  private usuariosService = inject(UsuariosService);
  private ajustesService = inject(AjustesService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  protected readonly FRECUENCIAS = FRECUENCIAS_LIMPIEZA;
  protected readonly FORMAS_PAGO = FORMAS_PAGO;
  protected readonly ETIQUETA_FORMA_PAGO = ETIQUETA_FORMA_PAGO;
  protected readonly ETIQUETA_TESELA = ETIQUETA_TESELA;
  protected readonly fechaRelativa = fechaRelativa;
  protected readonly formatearNumero = formatearNumero;
  protected readonly fueraDeRango = fueraDeRango;
  protected readonly RANGO_PH = RANGO_PH;
  protected readonly RANGO_CLORO = RANGO_CLORO;
  protected readonly etiquetaFrecuencia = etiquetaFrecuencia;

  piscinas = signal<Piscina[]>([]);
  tecnicos = signal<Usuario[]>([]);
  verano = signal<TemporadaVerano>(AJUSTES_POR_DEFECTO.temporadaVerano);
  mostrarModal = signal(false);
  cargando = signal(true);
  error = signal<string | null>(null);

  terminoBuscador = signal('');
  filtroEstado = signal<FiltroEstado>('todas');
  filtroTipo = signal<'todas' | 'comunidad' | 'privada'>('todas');
  filtroFrecuencia = signal<'todas' | FrecuenciaLimpieza>('todas');
  filtroPago = signal<'todas' | FormaPago | 'sin'>('todas');
  paginaActual = signal(0);
  readonly elementosPorPagina = 20;

  temporada = computed(() => temporadaActual(this.verano()));

  filas = computed(() =>
    this.piscinas().map((p) => {
      const vencida = limpiezaVencida(p, this.verano());
      return {
        piscina: p,
        estado: estadoTesela(p, vencida),
        frecuencia: frecuenciaActual(p, this.verano()),
        vencida,
      };
    }),
  );

  conteo = computed(() => {
    const c: Record<FiltroEstado, number> = { todas: 0, ok: 0, warn: 0, bad: 0, off: 0 };
    for (const f of this.filas()) {
      c.todas++;
      c[f.estado]++;
    }
    return c;
  });

  filtradas = computed(() => {
    const termino = this.terminoBuscador().toLowerCase().trim();
    const estado = this.filtroEstado();
    const tipo = this.filtroTipo();
    const frec = this.filtroFrecuencia();
    const pago = this.filtroPago();
    return this.filas()
      .filter((f) => estado === 'todas' || f.estado === estado)
      .filter((f) => tipo === 'todas' || f.piscina.tipo === tipo)
      .filter((f) => frec === 'todas' || f.frecuencia === frec)
      .filter((f) => pago === 'todas' || (pago === 'sin' ? !f.piscina.formaPago : f.piscina.formaPago === pago))
      .filter(
        (f) =>
          !termino ||
          f.piscina.nombre.toLowerCase().includes(termino) ||
          (f.piscina.ubicacion || '').toLowerCase().includes(termino) ||
          (f.piscina.clienteNombre || '').toLowerCase().includes(termino),
      )
      .sort((a, b) => a.piscina.nombre.localeCompare(b.piscina.nombre, 'es'));
  });

  totalPaginas = computed(() => Math.max(1, Math.ceil(this.filtradas().length / this.elementosPorPagina)));
  paginadas = computed(() => {
    const inicio = this.paginaActual() * this.elementosPorPagina;
    return this.filtradas().slice(inicio, inicio + this.elementosPorPagina);
  });

  hayFiltros = computed(
    () =>
      !!this.terminoBuscador() ||
      this.filtroEstado() !== 'todas' ||
      this.filtroTipo() !== 'todas' ||
      this.filtroFrecuencia() !== 'todas' ||
      this.filtroPago() !== 'todas',
  );

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    if (qp.get('nueva')) this.mostrarModal.set(true);
    const estado = qp.get('estado') as FiltroEstado | null;
    if (estado && ['ok', 'warn', 'bad', 'off'].includes(estado)) this.filtroEstado.set(estado);
    const pago = qp.get('pago');
    if (pago === 'mano' || pago === 'banco' || pago === 'sin') this.filtroPago.set(pago);

    this.ajustesService.obtenerAjustes().subscribe((a) => this.verano.set(a.temporadaVerano));
    this.cargarPiscinas();
    this.usuariosService.obtenerUsuarios().subscribe({
      next: (usuarios) => this.tecnicos.set(usuarios.filter((u) => u.rol === 'tecnico')),
    });
  }

  cargarPiscinas(): void {
    this.cargando.set(true);
    this.error.set(null);

    const usuario = this.authService.obtenerUsuarioActual();
    const obs =
      usuario?.rol === 'tecnico'
        ? this.piscinasService.obtenerPiscinasAsignadasATecnico(usuario.uid)
        : this.piscinasService.obtenerPiscinas();

    obs.subscribe({
      next: (piscinas: Piscina[]) => {
        this.piscinas.set(piscinas);
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se pudieron cargar las piscinas. Revisa la conexión y vuelve a intentarlo.');
        this.cargando.set(false);
      },
    });
  }

  nombresTecnicos(ids: string[] | undefined): string {
    if (!ids?.length) return '—';
    const nombres = ids.map((id) => this.tecnicos().find((t) => t.uid === id)?.nombre).filter(Boolean);
    return nombres.length ? nombres.join(', ') : '—';
  }

  cerrarModal(): void {
    this.mostrarModal.set(false);
    if (this.route.snapshot.queryParamMap.get('nueva')) {
      this.router.navigate([], { queryParams: { nueva: null }, queryParamsHandling: 'merge', replaceUrl: true });
    }
  }

  onPiscinaAgregada(): void {
    this.cerrarModal();
    this.toast.ok('Piscina creada');
    this.cargarPiscinas();
  }

  async eliminarPiscina(p: Piscina): Promise<void> {
    if (!p.id) return;
    const ok = await this.confirm.confirmar({
      titulo: `Eliminar «${p.nombre}»`,
      mensaje: 'Se borrará la ficha de la piscina. Sus informes, tareas y presupuestos no se eliminan.',
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;

    try {
      await this.piscinasService.eliminarPiscina(p.id);
      this.piscinas.update((lista) => lista.filter((x) => x.id !== p.id));
      this.toast.ok('Piscina eliminada');
    } catch (error) {
      console.error('Error al eliminar piscina:', error);
      this.toast.error('No se pudo eliminar la piscina');
    }
  }

  verDetalle(id: string | undefined): void {
    if (id) this.router.navigate(['/piscinas', id]);
  }

  setFiltroEstado(v: FiltroEstado): void {
    this.filtroEstado.set(v);
    this.paginaActual.set(0);
  }

  setFiltroTipo(v: 'todas' | 'comunidad' | 'privada'): void {
    this.filtroTipo.set(v);
    this.paginaActual.set(0);
  }

  setFiltroFrecuencia(v: 'todas' | FrecuenciaLimpieza): void {
    this.filtroFrecuencia.set(v);
    this.paginaActual.set(0);
  }

  setFiltroPago(v: 'todas' | FormaPago | 'sin'): void {
    this.filtroPago.set(v);
    this.paginaActual.set(0);
  }

  buscar(termino: string): void {
    this.terminoBuscador.set(termino);
    this.paginaActual.set(0);
  }

  limpiarFiltros(): void {
    this.terminoBuscador.set('');
    this.filtroEstado.set('todas');
    this.filtroTipo.set('todas');
    this.filtroFrecuencia.set('todas');
    this.filtroPago.set('todas');
    this.paginaActual.set(0);
  }
}
