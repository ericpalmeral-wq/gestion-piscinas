import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { PresupuestosService } from '../../services/presupuestos.service';
import { PiscinasService } from '../../services/piscinas.service';
import { AjustesService } from '../../services/ajustes.service';
import { PresupuestoPdfService, totalesPresupuesto } from '../../services/presupuesto-pdf.service';
import { Presupuesto } from '../../models/presupuesto';
import { LineaPresupuesto } from '../../models/linea-presupuesto';
import { Piscina } from '../../models/piscina';
import { formatearEuros } from '../../utils/piscina-estado';
import { aInputFecha, formatearFecha } from '../../utils/fechas';
import { IconComponent } from '../../shared/ui/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';

@Component({
  selector: 'app-presupuesto-detalle',
  standalone: true,
  imports: [FormsModule, IconComponent, PageHeaderComponent],
  templateUrl: './presupuesto-detalle.component.html',
  styleUrls: ['./presupuesto-detalle.component.css'],
})
export class PresupuestoDetalleComponent implements OnInit {
  private presupuestosService = inject(PresupuestosService);
  private piscinasService = inject(PiscinasService);
  private ajustesService = inject(AjustesService);
  private presupuestoPdf = inject(PresupuestoPdfService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly formatearEuros = formatearEuros;
  readonly formatearFecha = formatearFecha;

  presupuesto = signal<Presupuesto | null>(null);
  piscinas = signal<Piscina[]>([]);
  ivaGlobal = signal(21);
  cargando = signal(true);
  error = signal<string | null>(null);
  esNuevo = signal(false);
  guardando = signal(false);
  generando = signal(false);
  intentoGuardar = signal(false);
  /** Fecha en formato del input (YYYY-MM-DD). */
  fecha = '';
  private cambios = signal(0);

  totales = computed(() => {
    this.cambios();
    const p = this.presupuesto();
    return p ? totalesPresupuesto(p, this.ivaGlobal()) : { base: 0, tipo: this.ivaGlobal(), iva: 0, total: 0 };
  });

  piscinaSeleccionada = computed(() => {
    this.cambios();
    const id = this.presupuesto()?.piscinaId;
    return this.piscinas().find(p => p.id === id) ?? null;
  });

  ngOnInit(): void {
    this.piscinasService.obtenerPiscinas().subscribe({
      next: p => this.piscinas.set(p.sort((a: Piscina, b: Piscina) => a.nombre.localeCompare(b.nombre, 'es'))),
      error: () => this.toast.error('No se pudieron cargar las piscinas'),
    });

    const id = this.route.snapshot.paramMap.get('id');
    if (id === 'nuevo') {
      this.esNuevo.set(true);
      this.fecha = aInputFecha(new Date());
      this.presupuesto.set({
        piscinaId: this.route.snapshot.queryParamMap.get('piscinaId') ?? '',
        fechaCreacion: new Date().toISOString(),
        descripcion: '',
        lineas: [{ descripcion: '', cantidad: 1, precioUnitario: 0, total: 0 }],
        estado: 'pendiente',
      });
      this.cargando.set(false);
      // El IVA por defecto de Ajustes solo se aplica a presupuestos nuevos.
      this.ajustesService.obtenerAjustes().subscribe(a => {
        this.ivaGlobal.set(a.iva);
        const p = this.presupuesto();
        if (p && p.iva === undefined) this.presupuesto.set({ ...p, iva: a.iva });
      });
    } else if (id) {
      this.ajustesService.obtenerAjustes().subscribe(a => this.ivaGlobal.set(a.iva));
      this.presupuestosService.obtenerPresupuesto(id).subscribe({
        next: p => {
          if (p) {
            this.fecha = aInputFecha(p.fechaCreacion);
            this.presupuesto.set({ ...p, lineas: p.lineas.map(l => ({ ...l })) });
          } else {
            this.error.set('Este presupuesto no existe o se ha eliminado.');
          }
          this.cargando.set(false);
        },
        error: () => {
          this.error.set('No se pudo cargar el presupuesto.');
          this.cargando.set(false);
        },
      });
    }
  }

  tocar(): void {
    this.cambios.update(n => n + 1);
  }

  importe(l: LineaPresupuesto): number {
    return (Number(l.cantidad) || 0) * (Number(l.precioUnitario) || 0);
  }

  setEstado(estado: Presupuesto['estado']): void {
    const p = this.presupuesto();
    if (p) this.presupuesto.set({ ...p, estado });
  }

  setIva(valor: number | null): void {
    const p = this.presupuesto();
    if (!p) return;
    const iva = valor === null || isNaN(Number(valor)) ? undefined : Math.min(100, Math.max(0, Number(valor)));
    this.presupuesto.set({ ...p, iva });
  }

  agregarLinea(): void {
    const p = this.presupuesto();
    if (!p) return;
    p.lineas.push({ descripcion: '', cantidad: 1, precioUnitario: 0, total: 0 });
    this.tocar();
    setTimeout(() => document.getElementById(`pl-desc-${p.lineas.length - 1}`)?.focus());
  }

  duplicarLinea(i: number): void {
    const p = this.presupuesto();
    if (!p) return;
    p.lineas.splice(i + 1, 0, { ...p.lineas[i] });
    this.tocar();
  }

  eliminarLinea(i: number): void {
    this.presupuesto()?.lineas.splice(i, 1);
    this.tocar();
  }

  private datos(): Omit<Presupuesto, 'id'> | null {
    const p = this.presupuesto();
    if (!p) return null;
    const { id: _id, ...resto } = p;
    const fecha = this.fecha ? new Date(`${this.fecha}T12:00:00`).toISOString() : p.fechaCreacion;
    return {
      ...resto,
      descripcion: resto.descripcion.trim(),
      fechaCreacion: fecha,
      iva: resto.iva ?? this.ivaGlobal(),
      lineas: resto.lineas
        .filter(l => l.descripcion.trim() || Number(l.precioUnitario))
        .map(l => ({
          descripcion: l.descripcion.trim(),
          cantidad: Number(l.cantidad) || 0,
          precioUnitario: Number(l.precioUnitario) || 0,
          total: this.importe(l),
        })),
    };
  }

  async guardar(): Promise<void> {
    this.intentoGuardar.set(true);
    const datos = this.datos();
    if (!datos) return;
    if (!datos.piscinaId) {
      this.toast.error('Elige la piscina del presupuesto');
      document.getElementById('pp-piscina')?.focus();
      return;
    }
    if (!datos.descripcion) {
      this.toast.error('Escribe el concepto del presupuesto');
      document.getElementById('pp-desc')?.focus();
      return;
    }
    this.guardando.set(true);
    try {
      if (this.esNuevo()) {
        const id = await this.presupuestosService.agregarPresupuesto(datos);
        this.presupuesto.set({ ...datos, id });
        this.esNuevo.set(false);
        this.router.navigate(['/presupuestos', id], { replaceUrl: true });
        this.toast.ok('Presupuesto creado');
      } else {
        const id = this.presupuesto()!.id!;
        await this.presupuestosService.actualizarPresupuesto(id, datos);
        this.presupuesto.set({ ...datos, id });
        this.toast.ok('Presupuesto guardado');
      }
      this.tocar();
    } catch {
      this.toast.error('No se pudo guardar el presupuesto');
    } finally {
      this.guardando.set(false);
    }
  }

  async descargar(): Promise<void> {
    const datos = this.datos();
    if (!datos) return;
    this.generando.set(true);
    try {
      const pis = this.piscinaSeleccionada();
      await this.presupuestoPdf.descargarPresupuesto(
        datos,
        pis ? { nombre: pis.nombre, ubicacion: pis.ubicacion } : null,
        this.ivaGlobal(),
      );
    } catch {
      this.toast.error('No se pudo generar el PDF');
    } finally {
      this.generando.set(false);
    }
  }

  async eliminar(): Promise<void> {
    const id = this.presupuesto()?.id;
    if (!id) return;
    const ok = await this.confirm.confirmar({
      titulo: '¿Eliminar este presupuesto?',
      mensaje: 'Se borrará con todas sus líneas. No se puede deshacer.',
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.presupuestosService.eliminarPresupuesto(id);
      this.toast.ok('Presupuesto eliminado');
      this.router.navigate(['/presupuestos']);
    } catch {
      this.toast.error('No se pudo eliminar el presupuesto');
    }
  }
}
