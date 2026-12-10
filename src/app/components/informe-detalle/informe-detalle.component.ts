import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { InformesService } from '../../services/informes.service';
import { PiscinasService } from '../../services/piscinas.service';
import { InformePdfService } from '../../services/informe-pdf.service';
import { Informe } from '../../models/informe';
import { LineaInforme } from '../../models/linea-informe';
import { Piscina } from '../../models/piscina';
import { formatearFecha } from '../../utils/fechas';
import { IconComponent } from '../../shared/ui/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';

type Estado = LineaInforme['estado'];

export const PUNTOS_PREDEFINIDOS = [
  'Motor', 'Filtro', 'Tubería sala máquinas', 'Cuadro eléctrico',
  'Ventilación', 'Acceso sala máquinas', 'Fichas de datos de seguridad',
  'Valla de acceso', 'Tablón de anuncios', 'Marcas de profundidad',
  'Flotadores', 'Duchas', 'Juntas piscina', 'Botiquín',
  'Libro de registro', 'Protocolo de autocontrol', 'Skimmers',
];

const PESO: Record<Estado, number> = { bien: 0, regular: 1, mal: 2 };

@Component({
  selector: 'app-informe-detalle',
  standalone: true,
  imports: [FormsModule, IconComponent, PageHeaderComponent],
  templateUrl: './informe-detalle.component.html',
  styleUrls: ['./informe-detalle.component.css'],
})
export class InformeDetalleComponent implements OnInit {
  private informesService = inject(InformesService);
  private piscinasService = inject(PiscinasService);
  private informePdf = inject(InformePdfService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly estados: { valor: Estado; etiqueta: string; clase: string }[] = [
    { valor: 'bien', etiqueta: 'Bien', clase: 'seg-ok' },
    { valor: 'regular', etiqueta: 'Regular', clase: 'seg-warn' },
    { valor: 'mal', etiqueta: 'Mal', clase: 'seg-bad' },
  ];
  readonly formatearFecha = formatearFecha;

  informe = signal<Informe | null>(null);
  piscinas = signal<Piscina[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);
  esNuevo = signal(false);
  guardando = signal(false);
  generando = signal(false);
  intentoGuardar = signal(false);
  /** Se incrementa en cada cambio de líneas para recalcular lo derivado. */
  private cambios = signal(0);

  nombrePiscina = computed(() => {
    const id = this.informe()?.piscinaId;
    return this.piscinas().find(p => p.id === id)?.nombre ?? '';
  });

  recuento = computed(() => {
    this.cambios();
    const l = this.informe()?.lineas ?? [];
    return {
      bien: l.filter(x => x.estado === 'bien').length,
      regular: l.filter(x => x.estado === 'regular').length,
      mal: l.filter(x => x.estado === 'mal').length,
    };
  });

  /** Estado general sugerido: el peor estado entre los puntos revisados. */
  sugerido = computed<Estado | null>(() => {
    const r = this.recuento();
    if (r.mal) return 'mal';
    if (r.regular) return 'regular';
    if (r.bien) return 'bien';
    return null;
  });

  puntosDisponibles = computed(() => {
    this.cambios();
    const usados = new Set((this.informe()?.lineas ?? []).map(l => l.descripcion.trim().toLowerCase()));
    return PUNTOS_PREDEFINIDOS.filter(p => !usados.has(p.toLowerCase()));
  });

  ngOnInit(): void {
    this.piscinasService.obtenerPiscinas().subscribe({
      next: p => this.piscinas.set(p.sort((a: Piscina, b: Piscina) => a.nombre.localeCompare(b.nombre, 'es'))),
      error: () => this.toast.error('No se pudieron cargar las piscinas'),
    });

    const id = this.route.snapshot.paramMap.get('id');
    if (id === 'nuevo') {
      const hoy = new Date().toISOString();
      this.esNuevo.set(true);
      this.informe.set({
        piscinaId: this.route.snapshot.queryParamMap.get('piscinaId') ?? '',
        fechaCreacion: hoy,
        fechaActualizacion: hoy,
        estadoGeneral: 'bien',
        observacion: '',
        lineas: PUNTOS_PREDEFINIDOS.map(descripcion => ({ descripcion, estado: 'bien' as const, observacion: '' })),
      });
      this.cargando.set(false);
    } else if (id) {
      this.cargarInforme(id);
    }
  }

  cargarInforme(id: string): void {
    this.cargando.set(true);
    this.error.set(null);
    this.informesService.obtenerInforme(id).subscribe({
      next: informe => {
        if (informe) this.informe.set({ ...informe, lineas: informe.lineas.map(l => ({ ...l })) });
        else this.error.set('Este informe no existe o se ha eliminado.');
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se pudo cargar el informe.');
        this.cargando.set(false);
      },
    });
  }

  tocar(): void {
    this.cambios.update(n => n + 1);
  }

  setEstadoLinea(linea: LineaInforme, estado: Estado): void {
    linea.estado = estado;
    this.tocar();
  }

  setEstadoGeneral(estado: Estado): void {
    const i = this.informe();
    if (i) this.informe.set({ ...i, estadoGeneral: estado });
  }

  agregarLinea(descripcion = ''): void {
    const i = this.informe();
    if (!i) return;
    i.lineas.push({ descripcion, estado: 'bien', observacion: '' });
    this.tocar();
    if (!descripcion) {
      // Lleva el foco a la línea nueva para escribir su descripción.
      setTimeout(() => document.getElementById(`desc-${i.lineas.length - 1}`)?.focus());
    }
  }

  agregarTodos(): void {
    this.puntosDisponibles().forEach(p => this.informe()?.lineas.push({ descripcion: p, estado: 'bien', observacion: '' }));
    this.tocar();
  }

  eliminarLinea(index: number): void {
    this.informe()?.lineas.splice(index, 1);
    this.tocar();
  }

  marcarTodosBien(): void {
    this.informe()?.lineas.forEach(l => (l.estado = 'bien'));
    this.tocar();
  }

  private datosParaGuardar(): Omit<Informe, 'id'> | null {
    const i = this.informe();
    if (!i) return null;
    const { id: _id, ...resto } = i;
    return {
      ...resto,
      observacion: (resto.observacion ?? '').trim(),
      lineas: resto.lineas
        .filter(l => l.descripcion.trim())
        .map(l => ({ descripcion: l.descripcion.trim(), estado: l.estado, observacion: (l.observacion ?? '').trim() })),
    };
  }

  async guardar(): Promise<void> {
    this.intentoGuardar.set(true);
    const datos = this.datosParaGuardar();
    if (!datos) return;
    if (!datos.piscinaId) {
      this.toast.error('Elige la piscina del informe');
      document.getElementById('inf-piscina')?.focus();
      return;
    }
    this.guardando.set(true);
    try {
      const ahora = new Date().toISOString();
      if (this.esNuevo()) {
        const id = await this.informesService.agregarInforme({ ...datos, fechaCreacion: ahora, fechaActualizacion: ahora });
        this.informe.set({ ...datos, id, fechaCreacion: ahora, fechaActualizacion: ahora });
        this.esNuevo.set(false);
        this.router.navigate(['/informes', id], { replaceUrl: true });
        this.toast.ok('Informe creado');
      } else {
        const id = this.informe()!.id!;
        const { fechaCreacion: _fc, ...cambios } = datos;
        await this.informesService.actualizarInforme(id, cambios);
        this.informe.set({ ...datos, id, fechaActualizacion: ahora });
        this.toast.ok('Informe guardado');
      }
      this.tocar();
    } catch {
      this.toast.error('No se pudo guardar el informe');
    } finally {
      this.guardando.set(false);
    }
  }

  async descargar(): Promise<void> {
    const datos = this.datosParaGuardar();
    if (!datos) return;
    this.generando.set(true);
    try {
      const p = this.piscinas().find(x => x.id === datos.piscinaId);
      await this.informePdf.descargar(datos as Informe, { nombre: p?.nombre ?? 'Piscina', ubicacion: p?.ubicacion });
    } catch {
      this.toast.error('No se pudo generar el PDF');
    } finally {
      this.generando.set(false);
    }
  }

  async eliminar(): Promise<void> {
    const id = this.informe()?.id;
    if (!id) return;
    const ok = await this.confirm.confirmar({
      titulo: '¿Eliminar este informe?',
      mensaje: 'Se borrará con todos sus puntos revisados. No se puede deshacer.',
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.informesService.eliminarInforme(id);
      this.toast.ok('Informe eliminado');
      this.router.navigate(['/informes']);
    } catch {
      this.toast.error('No se pudo eliminar el informe');
    }
  }
}
