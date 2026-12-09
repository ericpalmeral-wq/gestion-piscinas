import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ComponentesService } from '../../services/componentes.service';
import { AuthService } from '../../services/auth.service';
import {
  Componente,
  ESTADOS_COMPONENTE,
  EstadoComponente,
  Intervencion,
  TIPOS_COMPONENTE,
  TIPOS_INTERVENCION,
  TipoIntervencion,
  etiquetaIntervencion,
  infoEstadoComponente,
  infoTipoComponente,
} from '../../models/componente';
import { diasDesde, formatearFecha, hoyISO } from '../../utils/fechas';
import { formatearEuros } from '../../utils/piscina-estado';
import { IconComponent } from '../../shared/ui/icon.component';
import { ModalComponent } from '../../shared/ui/modal.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';

type FormComponente = Omit<Componente, 'id' | 'piscinaId' | 'fechaCreacion' | 'fechaActualizacion' | 'ultimaIntervencion'>;

interface FormIntervencion {
  fecha: string;
  tipo: TipoIntervencion;
  descripcion: string;
  estadoResultante: EstadoComponente;
  coste: number | null;
  proximaRevision: string;
}

/** Equipos de una piscina con su historial de intervenciones. */
@Component({
  selector: 'app-componentes-piscina',
  standalone: true,
  imports: [FormsModule, IconComponent, ModalComponent, EmptyStateComponent],
  templateUrl: './componentes-piscina.component.html',
  styleUrl: './componentes-piscina.component.css',
})
export class ComponentesPiscinaComponent implements OnInit {
  piscinaId = input.required<string>();
  /** Admin y técnicos pueden crear, editar y registrar; el cliente solo ve. */
  puedeGestionar = input<boolean>(false);

  private servicio = inject(ComponentesService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly tipos = TIPOS_COMPONENTE;
  readonly estados = ESTADOS_COMPONENTE;
  readonly tiposIntervencion = TIPOS_INTERVENCION;
  readonly formatearFecha = formatearFecha;
  readonly formatearEuros = formatearEuros;
  readonly infoTipo = infoTipoComponente;
  readonly infoEstado = infoEstadoComponente;
  readonly etiquetaIntervencion = etiquetaIntervencion;

  componentes = signal<Componente[]>([]);
  cargando = signal(true);
  guardando = signal(false);

  /** Activos primero; los sustituidos al final. */
  ordenados = computed(() =>
    [...this.componentes()].sort((a, b) => {
      const sa = a.estado === 'sustituido' ? 1 : 0;
      const sb = b.estado === 'sustituido' ? 1 : 0;
      return sa - sb || this.prioridad(a) - this.prioridad(b);
    }),
  );

  resumen = computed(() => {
    const lista = this.componentes().filter(c => c.estado !== 'sustituido');
    return {
      total: lista.length,
      averiados: lista.filter(c => c.estado === 'averiado').length,
      revisar: lista.filter(c => c.estado === 'revisar' || this.revisionVencida(c)).length,
    };
  });

  // --- Alta / edición ---
  modalForm = signal(false);
  editandoId = signal<string | null>(null);
  form: FormComponente = this.formVacio();

  // --- Intervención ---
  modalIntervencion = signal(false);
  objetivo = signal<Componente | null>(null);
  formInt: FormIntervencion = this.intervencionVacia();

  // --- Detalle ---
  detalle = signal<Componente | null>(null);
  intervenciones = signal<Intervencion[]>([]);
  cargandoHistorial = signal(false);

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.servicio.obtenerComponentes(this.piscinaId()).subscribe({
      next: lista => {
        this.componentes.set(lista);
        this.cargando.set(false);
        const abierto = this.detalle();
        if (abierto) this.detalle.set(lista.find(c => c.id === abierto.id) ?? null);
      },
      error: () => {
        this.cargando.set(false);
        this.toast.error('No se pudieron cargar los componentes');
      },
    });
  }

  // ---------- Presentación ----------

  /** Días hasta la próxima revisión (negativo = vencida). */
  diasRevision(c: Componente): number | null {
    const d = diasDesde(c.proximaRevision);
    return d === null ? null : -d;
  }

  revisionVencida(c: Componente): boolean {
    const d = this.diasRevision(c);
    return c.estado !== 'sustituido' && d !== null && d < 0;
  }

  textoRevision(c: Componente): string {
    const d = this.diasRevision(c);
    if (d === null) return 'Sin revisión programada';
    if (d === 0) return 'Revisión hoy';
    if (d < 0) return `Revisión vencida hace ${-d} ${-d === 1 ? 'día' : 'días'}`;
    if (d === 1) return 'Revisión mañana';
    return `Revisión en ${d} días`;
  }

  claseRevision(c: Componente): string {
    const d = this.diasRevision(c);
    if (d === null || c.estado === 'sustituido') return '';
    if (d < 0) return 'is-bad';
    if (d <= 30) return 'is-warn';
    return '';
  }

  /** Clase de tesela según el estado del equipo. */
  claseTesela(c: Componente): string {
    if (c.estado === 'averiado') return 'tile-bad';
    if (c.estado === 'sustituido') return 'tile-off';
    if (c.estado === 'revisar' || this.revisionVencida(c)) return 'tile-warn';
    return '';
  }

  enGarantia(c: Componente): boolean {
    const d = diasDesde(c.garantiaHasta);
    return d !== null && d <= 0;
  }

  marcaModelo(c: Componente): string {
    return [c.marca, c.modelo].filter(Boolean).join(' · ');
  }

  private prioridad(c: Componente): number {
    if (c.estado === 'averiado') return 0;
    if (this.revisionVencida(c)) return 1;
    if (c.estado === 'revisar') return 2;
    return 3;
  }

  // ---------- Alta / edición ----------

  private formVacio(): FormComponente {
    return {
      tipo: 'filtro',
      nombre: '',
      marca: '',
      modelo: '',
      numeroSerie: '',
      fechaInstalacion: '',
      garantiaHasta: '',
      proximaRevision: '',
      estado: 'ok',
      notas: '',
    };
  }

  abrirNuevo(): void {
    this.editandoId.set(null);
    this.form = this.formVacio();
    this.modalForm.set(true);
  }

  abrirEdicion(c: Componente): void {
    this.editandoId.set(c.id ?? null);
    this.form = {
      tipo: c.tipo,
      nombre: c.nombre,
      marca: c.marca ?? '',
      modelo: c.modelo ?? '',
      numeroSerie: c.numeroSerie ?? '',
      fechaInstalacion: c.fechaInstalacion ?? '',
      garantiaHasta: c.garantiaHasta ?? '',
      proximaRevision: c.proximaRevision ?? '',
      estado: c.estado,
      notas: c.notas ?? '',
    };
    this.modalForm.set(true);
  }

  /** Si el nombre está vacío, se propone el del tipo. */
  alCambiarTipo(): void {
    const etiquetas = this.tipos.map(t => t.etiqueta);
    if (!this.form.nombre.trim() || etiquetas.includes(this.form.nombre)) {
      this.form.nombre = this.infoTipo(this.form.tipo).etiqueta;
    }
  }

  async guardarComponente(): Promise<void> {
    if (!this.form.nombre.trim()) {
      this.toast.aviso('Indica un nombre para el componente');
      return;
    }
    const datos: FormComponente = {
      ...this.form,
      nombre: this.form.nombre.trim(),
      fechaInstalacion: this.form.fechaInstalacion || null,
      garantiaHasta: this.form.garantiaHasta || null,
      proximaRevision: this.form.proximaRevision || null,
    };
    this.guardando.set(true);
    try {
      const id = this.editandoId();
      if (id) {
        await this.servicio.actualizarComponente(this.piscinaId(), id, datos);
        this.toast.ok('Componente actualizado');
      } else {
        await this.servicio.agregarComponente({ ...datos, piscinaId: this.piscinaId(), ultimaIntervencion: null });
        this.toast.ok('Componente añadido');
      }
      this.modalForm.set(false);
      this.cargar();
    } catch {
      this.toast.error('No se pudo guardar el componente');
    } finally {
      this.guardando.set(false);
    }
  }

  async eliminar(c: Componente): Promise<void> {
    if (!c.id) return;
    const ok = await this.confirm.confirmar({
      titulo: `¿Eliminar «${c.nombre}»?`,
      mensaje: 'Se borrará también su historial de intervenciones. Si solo lo has cambiado por otro, márcalo como «Sustituido».',
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.servicio.eliminarComponente(this.piscinaId(), c.id);
      this.toast.ok('Componente eliminado');
      if (this.detalle()?.id === c.id) this.detalle.set(null);
      this.cargar();
    } catch {
      this.toast.error('No se pudo eliminar el componente');
    }
  }

  // ---------- Intervenciones ----------

  private intervencionVacia(c?: Componente): FormIntervencion {
    return {
      fecha: hoyISO(),
      tipo: 'revision',
      descripcion: '',
      estadoResultante: c && c.estado !== 'sustituido' ? 'ok' : (c?.estado ?? 'ok'),
      coste: null,
      // Una revisión ya vencida no sirve de propuesta: tras intervenir hay que fijar la siguiente.
      proximaRevision: c?.proximaRevision && (diasDesde(c.proximaRevision) ?? 0) < 0 ? c.proximaRevision : '',
    };
  }

  abrirIntervencion(c: Componente): void {
    this.objetivo.set(c);
    this.formInt = this.intervencionVacia(c);
    this.modalIntervencion.set(true);
  }

  /** Una sustitución deja el equipo como nuevo; una avería registrada lo marca averiado. */
  alCambiarTipoIntervencion(): void {
    if (this.formInt.tipo === 'sustitucion' || this.formInt.tipo === 'instalacion') {
      this.formInt.estadoResultante = 'ok';
    }
  }

  async guardarIntervencion(): Promise<void> {
    const c = this.objetivo();
    if (!c?.id) return;
    if (!this.formInt.descripcion.trim()) {
      this.toast.aviso('Describe brevemente qué se ha hecho');
      return;
    }
    const usuario = this.auth.obtenerUsuarioActual();
    this.guardando.set(true);
    try {
      await this.servicio.registrarIntervencion(
        this.piscinaId(),
        c.id,
        {
          fecha: this.formInt.fecha || hoyISO(),
          tipo: this.formInt.tipo,
          descripcion: this.formInt.descripcion.trim(),
          estadoResultante: this.formInt.estadoResultante,
          coste: this.formInt.coste ?? null,
          tecnicoId: usuario?.uid ?? '',
          tecnicoNombre: usuario?.nombre ?? '',
        },
        this.formInt.proximaRevision || null,
      );
      this.toast.ok('Intervención registrada');
      this.modalIntervencion.set(false);
      this.cargar();
      if (this.detalle()?.id === c.id) this.cargarHistorial(c);
    } catch {
      this.toast.error('No se pudo registrar la intervención');
    } finally {
      this.guardando.set(false);
    }
  }

  // ---------- Detalle ----------

  abrirDetalle(c: Componente): void {
    this.detalle.set(c);
    this.cargarHistorial(c);
  }

  cerrarDetalle(): void {
    this.detalle.set(null);
    this.intervenciones.set([]);
  }

  private cargarHistorial(c: Componente): void {
    if (!c.id) return;
    this.cargandoHistorial.set(true);
    this.servicio.obtenerIntervenciones(this.piscinaId(), c.id).subscribe({
      next: lista => {
        this.intervenciones.set(lista);
        this.cargandoHistorial.set(false);
      },
      error: () => {
        this.cargandoHistorial.set(false);
        this.toast.error('No se pudo cargar el historial');
      },
    });
  }

  async eliminarIntervencion(i: Intervencion): Promise<void> {
    const c = this.detalle();
    if (!c?.id || !i.id) return;
    const ok = await this.confirm.confirmar({
      titulo: '¿Eliminar esta intervención?',
      mensaje: 'El estado actual del componente no cambia.',
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.servicio.eliminarIntervencion(this.piscinaId(), c.id, i.id);
      this.cargarHistorial(c);
    } catch {
      this.toast.error('No se pudo eliminar la intervención');
    }
  }

  editarDesdeDetalle(c: Componente): void {
    this.cerrarDetalle();
    this.abrirEdicion(c);
  }

  intervenirDesdeDetalle(c: Componente): void {
    this.abrirIntervencion(c);
  }
}
