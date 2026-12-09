import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { PresupuestosMantenimientoService } from '../../services/presupuestos-mantenimiento.service';
import { PiscinasService } from '../../services/piscinas.service';
import { AjustesService } from '../../services/ajustes.service';
import { PresupuestoPdfService } from '../../services/presupuesto-pdf.service';
import {
  CLIENTE_VACIO, ESTADOS_PM, EstadoPresupuestoMantenimiento, PresupuestoMantenimiento, totalesMantenimiento,
} from '../../models/presupuesto-mantenimiento';
import { PlantillaMantenimiento, TEXTOS_VACIOS, TextosMantenimiento } from '../../models/plantilla-mantenimiento';
import { FRECUENCIAS_LIMPIEZA, Piscina } from '../../models/piscina';
import { aInputFecha } from '../../utils/fechas';
import { formatearEuros } from '../../utils/piscina-estado';
import { contextoDe, fechaDocumento } from '../../utils/plantilla';
import { IconComponent } from '../../shared/ui/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';
import { VistaMantenimientoComponent } from '../vista-mantenimiento/vista-mantenimiento.component';
import { BLOQUES_TEXTO } from '../formulario-mantenimiento/formulario-mantenimiento.component';

function copiarTextos(t: TextosMantenimiento): TextosMantenimiento {
  return {
    introduccion: t.introduccion,
    servicios: [...t.servicios],
    condiciones: t.condiciones,
    formaPago: t.formaPago,
    duracionContrato: t.duracionContrato,
    notas: t.notas,
    pie: t.pie,
  };
}

@Component({
  selector: 'app-presupuesto-mantenimiento-detalle',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, PageHeaderComponent, VistaMantenimientoComponent],
  templateUrl: './presupuesto-mantenimiento-detalle.component.html',
  styleUrls: ['./presupuesto-mantenimiento-detalle.component.css'],
})
export class PresupuestoMantenimientoDetalleComponent implements OnInit {
  private servicio = inject(PresupuestosMantenimientoService);
  private piscinasService = inject(PiscinasService);
  private ajustesService = inject(AjustesService);
  private pdf = inject(PresupuestoPdfService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly ESTADOS = ESTADOS_PM;
  readonly FRECUENCIAS = FRECUENCIAS_LIMPIEZA;
  readonly BLOQUES = BLOQUES_TEXTO;
  readonly formatearEuros = formatearEuros;
  readonly fechaDocumento = fechaDocumento;

  pm = signal<PresupuestoMantenimiento | null>(null);
  plantillas = signal<PlantillaMantenimiento[]>([]);
  piscinas = signal<Piscina[]>([]);
  empresa = signal('');
  cargando = signal(true);
  error = signal<string | null>(null);
  esNuevo = signal(false);
  guardando = signal(false);
  generando = signal(false);
  intentoGuardar = signal(false);
  textosAbiertos = signal(false);
  vistaMovil = signal<'editar' | 'previa'>('editar');
  /** Los textos se han retocado respecto a la plantilla. */
  private textosTocados = false;
  private cambios = signal(0);

  totales = computed(() => {
    this.cambios();
    const p = this.pm();
    return p ? { ...totalesMantenimiento(p), tipo: p.iva } : null;
  });

  contexto = computed(() => {
    this.cambios();
    const p = this.pm();
    return p ? contextoDe(p) : {};
  });

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    try {
      const { plantillas, piscinas, ajustes } = await firstValueFrom(
        forkJoin({
          plantillas: this.servicio.obtenerPlantillas(),
          piscinas: this.piscinasService.obtenerPiscinas(),
          ajustes: this.ajustesService.obtenerAjustes(),
        }),
      );
      this.plantillas.set(plantillas);
      this.piscinas.set(piscinas.sort((a: Piscina, b: Piscina) => a.nombre.localeCompare(b.nombre, 'es')));
      this.empresa.set(ajustes.empresa.nombre);

      if (!id || id === 'nuevo') {
        this.esNuevo.set(true);
        const q = this.route.snapshot.queryParamMap;
        const plantilla =
          plantillas.find(p => p.id === q.get('plantilla')) ?? plantillas.find(p => p.predeterminada) ?? plantillas[0];
        this.pm.set({
          numero: '',
          plantillaId: plantilla?.id,
          plantillaNombre: plantilla?.nombre,
          cliente: { ...CLIENTE_VACIO },
          cuotaMensual: 0,
          iva: ajustes.iva,
          validezDias: 30,
          textos: copiarTextos(plantilla ?? TEXTOS_VACIOS),
          estado: 'borrador',
          fecha: aInputFecha(new Date()),
        });
        if (!plantilla) this.textosAbiertos.set(true);
        const piscinaId = q.get('piscinaId');
        if (piscinaId) this.elegirPiscina(piscinaId);
      } else {
        const p = await firstValueFrom(this.servicio.obtenerPresupuesto(id));
        if (p) {
          this.pm.set(p);
          this.textosTocados = true;
        } else {
          this.error.set('Este presupuesto no existe o se ha eliminado.');
        }
      }
    } catch {
      this.error.set('No se pudieron cargar los datos.');
    } finally {
      this.cargando.set(false);
    }
  }

  tocar(): void {
    this.cambios.update(n => n + 1);
  }

  tocarTextos(): void {
    this.textosTocados = true;
    this.tocar();
  }

  async elegirPlantilla(id: string): Promise<void> {
    const p = this.pm();
    const plantilla = this.plantillas().find(x => x.id === id);
    if (!p || !plantilla) return;
    if (this.textosTocados) {
      const ok = await this.confirm.confirmar({
        titulo: 'Cambiar de plantilla',
        mensaje: `Los textos de este presupuesto se sustituirán por los de «${plantilla.nombre}».`,
        confirmar: 'Cambiar textos',
      });
      if (!ok) {
        // Devuelve el select a la plantilla actual.
        this.pm.set({ ...p });
        return;
      }
    }
    this.pm.set({ ...p, plantillaId: plantilla.id, plantillaNombre: plantilla.nombre, textos: copiarTextos(plantilla) });
    this.textosTocados = false;
    this.tocar();
  }

  /** Rellena cliente, frecuencias y cuota desde la piscina. Vacío = cliente sin piscina. */
  elegirPiscina(id: string): void {
    const p = this.pm();
    if (!p) return;
    const pis = this.piscinas().find(x => x.id === id);
    if (!pis) {
      this.pm.set({ ...p, piscinaId: undefined, piscinaNombre: undefined });
      this.tocar();
      return;
    }
    this.pm.set({
      ...p,
      piscinaId: pis.id,
      piscinaNombre: pis.nombre,
      cliente: {
        ...p.cliente,
        nombre: pis.clienteNombre || p.cliente.nombre || pis.nombre,
        nif: pis.cif || p.cliente.nif,
        direccion: pis.ubicacion || p.cliente.direccion,
      },
      frecuenciaVerano: pis.frecuenciaVerano ?? p.frecuenciaVerano,
      frecuenciaInvierno: pis.frecuenciaInvierno ?? p.frecuenciaInvierno,
      cuotaMensual: p.cuotaMensual || Number(pis.cuota) || 0,
    });
    this.tocar();
  }

  setEstado(estado: EstadoPresupuestoMantenimiento): void {
    const p = this.pm();
    if (p) this.pm.set({ ...p, estado });
  }

  agregarServicio(): void {
    this.pm()?.textos.servicios.push('');
    this.tocarTextos();
  }

  quitarServicio(i: number): void {
    this.pm()?.textos.servicios.splice(i, 1);
    this.tocarTextos();
  }

  private datos(): Omit<PresupuestoMantenimiento, 'id' | 'numero'> | null {
    const p = this.pm();
    if (!p) return null;
    const { id: _id, numero: _n, ...resto } = p;
    return {
      ...resto,
      cliente: {
        nombre: p.cliente.nombre.trim(),
        nif: p.cliente.nif.trim(),
        direccion: p.cliente.direccion.trim(),
        telefono: p.cliente.telefono.trim(),
        email: p.cliente.email.trim(),
      },
      iva: Math.min(100, Math.max(0, Number(p.iva) || 0)),
      validezDias: Math.min(365, Math.max(1, Math.round(Number(p.validezDias) || 30))),
      cuotaMensual: Math.min(100000, Math.max(0, Number(p.cuotaMensual) || 0)),
      textos: { ...p.textos, servicios: p.textos.servicios.map(s => s.trim()).filter(Boolean) },
    };
  }

  private validar(): boolean {
    this.intentoGuardar.set(true);
    const p = this.pm();
    if (!p) return false;
    if (!p.cliente.nombre.trim()) {
      this.toast.error('Falta el nombre del cliente');
      document.getElementById('pmd-cliente')?.focus();
      return false;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.fecha ?? '')) {
      this.toast.error('Pon la fecha del presupuesto');
      document.getElementById('pmd-fecha')?.focus();
      return false;
    }
    if (!(Number(p.cuotaMensual) > 0)) {
      this.toast.error('Pon la cuota mensual');
      document.getElementById('pmd-cuota')?.focus();
      return false;
    }
    return true;
  }

  async guardar(): Promise<void> {
    if (!this.validar()) return;
    const datos = this.datos()!;
    this.guardando.set(true);
    try {
      if (this.esNuevo()) {
        const creado = await this.servicio.crearPresupuesto(datos);
        this.pm.set(creado);
        this.esNuevo.set(false);
        this.textosTocados = true;
        this.router.navigate(['/presupuestos', 'mantenimiento', creado.id], { replaceUrl: true });
        this.toast.ok(`Presupuesto ${creado.numero} creado`);
      } else {
        const p = this.pm()!;
        await this.servicio.actualizarPresupuesto(p.id!, datos);
        this.pm.set({ ...p, ...datos });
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
    if (!this.validar()) return;
    const p = this.pm()!;
    this.generando.set(true);
    try {
      await this.pdf.descargarMantenimiento({ ...p, ...this.datos()!, numero: p.numero || 'Borrador' });
    } catch {
      this.toast.error('No se pudo generar el PDF');
    } finally {
      this.generando.set(false);
    }
  }

  async duplicar(): Promise<void> {
    const p = this.pm();
    if (!p?.id) return;
    try {
      const copia = await this.servicio.duplicarPresupuesto({ ...p, ...this.datos()! });
      this.toast.ok(`Copia creada: ${copia.numero}`, 'Cambia el cliente y la cuota.');
      this.router.navigate(['/presupuestos', 'mantenimiento', copia.id]).then(() => {
        this.pm.set(copia);
        this.tocar();
      });
    } catch {
      this.toast.error('No se pudo duplicar el presupuesto');
    }
  }

  async eliminar(): Promise<void> {
    const p = this.pm();
    if (!p?.id) return;
    const ok = await this.confirm.confirmar({
      titulo: `¿Eliminar ${p.numero}?`,
      mensaje: `Presupuesto de ${p.cliente.nombre || 'cliente sin nombre'}. No se puede deshacer.`,
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.servicio.eliminarPresupuesto(p.id);
      this.toast.ok('Presupuesto eliminado');
      this.router.navigate(['/presupuestos'], { queryParams: { tab: 'mantenimiento' } });
    } catch {
      this.toast.error('No se pudo eliminar el presupuesto');
    }
  }
}
