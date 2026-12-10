import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { PresupuestosMantenimientoService } from '../../services/presupuestos-mantenimiento.service';
import { AjustesService } from '../../services/ajustes.service';
import {
  PLANTILLA_EJEMPLO, PlantillaMantenimiento, TEXTOS_VACIOS, TextosMantenimiento,
} from '../../models/plantilla-mantenimiento';
import { CONTEXTO_EJEMPLO, VARIABLES_PLANTILLA } from '../../utils/plantilla';
import { IconComponent } from '../../shared/ui/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';
import { VistaMantenimientoComponent } from '../vista-mantenimiento/vista-mantenimiento.component';

type CampoTexto = Exclude<keyof TextosMantenimiento, 'servicios'>;

/** Bloques de texto editables, en el orden del documento. */
export const BLOQUES_TEXTO: { campo: CampoTexto; etiqueta: string; ayuda: string; filas: number }[] = [
  { campo: 'introduccion', etiqueta: 'Introducción', ayuda: 'Saludo y presentación de la propuesta.', filas: 5 },
  { campo: 'condiciones', etiqueta: 'Condiciones', ayuda: 'Qué no incluye la cuota, productos, averías…', filas: 4 },
  { campo: 'formaPago', etiqueta: 'Forma de pago', ayuda: '', filas: 2 },
  { campo: 'duracionContrato', etiqueta: 'Duración del contrato', ayuda: '', filas: 2 },
  { campo: 'notas', etiqueta: 'Observaciones', ayuda: 'Opcional.', filas: 2 },
  { campo: 'pie', etiqueta: 'Pie', ayuda: 'Texto pequeño al final, como la validez.', filas: 2 },
];

@Component({
  selector: 'app-formulario-mantenimiento',
  standalone: true,
  imports: [FormsModule, IconComponent, PageHeaderComponent, VistaMantenimientoComponent],
  templateUrl: './formulario-mantenimiento.component.html',
  styleUrls: ['./formulario-mantenimiento.component.css'],
})
export class FormularioMantenimientoComponent implements OnInit {
  private servicio = inject(PresupuestosMantenimientoService);
  private ajustesService = inject(AjustesService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly BLOQUES = BLOQUES_TEXTO;
  readonly VARIABLES = VARIABLES_PLANTILLA;
  readonly CONTEXTO_EJEMPLO = CONTEXTO_EJEMPLO;

  plantilla = signal<PlantillaMantenimiento | null>(null);
  esNueva = signal(false);
  cargando = signal(true);
  error = signal<string | null>(null);
  guardando = signal(false);
  intentoGuardar = signal(false);
  vistaMovil = signal<'editar' | 'previa'>('editar');
  empresa = signal('');

  /** Último campo de texto enfocado, para insertar variables donde está el cursor. */
  private ultimoCampo: { el: HTMLInputElement | HTMLTextAreaElement; asignar: (v: string) => void } | null = null;

  ngOnInit(): void {
    this.ajustesService.obtenerAjustes().subscribe(a => this.empresa.set(a.empresa.nombre));
    const id = this.route.snapshot.paramMap.get('id');
    if (!id || id === 'nueva') {
      this.esNueva.set(true);
      const ejemplo = this.route.snapshot.queryParamMap.get('ejemplo') === '1';
      this.plantilla.set(
        ejemplo
          ? { ...PLANTILLA_EJEMPLO, servicios: [...PLANTILLA_EJEMPLO.servicios] }
          : { ...TEXTOS_VACIOS, servicios: [''], nombre: '', predeterminada: false },
      );
      this.cargando.set(false);
      return;
    }
    this.servicio.obtenerPlantilla(id).subscribe({
      next: p => {
        if (p) this.plantilla.set({ ...p, servicios: p.servicios.length ? [...p.servicios] : [''] });
        else this.error.set('Esta plantilla no existe o se ha eliminado.');
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se pudo cargar la plantilla.');
        this.cargando.set(false);
      },
    });
  }

  enfocar(ev: FocusEvent, asignar: (v: string) => void): void {
    this.ultimoCampo = { el: ev.target as HTMLInputElement | HTMLTextAreaElement, asignar };
  }

  asignadorTexto(campo: CampoTexto) {
    return (v: string) => {
      const p = this.plantilla();
      if (p) p[campo] = v;
    };
  }

  asignadorServicio(i: number) {
    return (v: string) => {
      const p = this.plantilla();
      if (p) p.servicios[i] = v;
    };
  }

  insertarVariable(clave: string): void {
    const c = this.ultimoCampo;
    const token = `{{${clave}}}`;
    if (!c || !document.body.contains(c.el)) {
      this.toast.info('Pon el cursor en un texto', 'La variable se inserta donde esté el cursor.');
      return;
    }
    const inicio = c.el.selectionStart ?? c.el.value.length;
    const fin = c.el.selectionEnd ?? inicio;
    const valor = c.el.value.slice(0, inicio) + token + c.el.value.slice(fin);
    c.asignar(valor);
    c.el.value = valor;
    c.el.focus();
    c.el.setSelectionRange(inicio + token.length, inicio + token.length);
  }

  agregarServicio(): void {
    const p = this.plantilla();
    if (!p) return;
    p.servicios.push('');
    setTimeout(() => document.getElementById(`pm-serv-${p.servicios.length - 1}`)?.focus());
  }

  moverServicio(i: number, delta: -1 | 1): void {
    const s = this.plantilla()?.servicios;
    const j = i + delta;
    if (!s || j < 0 || j >= s.length) return;
    [s[i], s[j]] = [s[j], s[i]];
  }

  quitarServicio(i: number): void {
    this.plantilla()?.servicios.splice(i, 1);
  }

  async guardar(): Promise<void> {
    this.intentoGuardar.set(true);
    const p = this.plantilla();
    if (!p) return;
    if (!p.nombre.trim()) {
      this.toast.error('Ponle un nombre a la plantilla');
      document.getElementById('pm-nombre')?.focus();
      return;
    }
    const datos: Omit<PlantillaMantenimiento, 'id'> = {
      ...p,
      nombre: p.nombre.trim(),
      servicios: p.servicios.map(s => s.trim()).filter(Boolean),
    };
    delete (datos as PlantillaMantenimiento).id;
    this.guardando.set(true);
    try {
      if (this.esNueva()) {
        const id = await this.servicio.crearPlantilla(datos);
        this.plantilla.set({ ...p, id });
        this.esNueva.set(false);
        this.router.navigate(['/presupuestos', 'plantillas', id], { replaceUrl: true });
        this.toast.ok('Plantilla creada', 'Ya puedes usarla para nuevos presupuestos de mantenimiento.');
      } else {
        await this.servicio.actualizarPlantilla(p.id!, datos);
        this.toast.ok('Plantilla guardada', 'Los presupuestos ya hechos no cambian.');
      }
    } catch {
      this.toast.error('No se pudo guardar la plantilla');
    } finally {
      this.guardando.set(false);
    }
  }

  usar(): void {
    const id = this.plantilla()?.id;
    if (id) this.router.navigate(['/presupuestos', 'mantenimiento', 'nuevo'], { queryParams: { plantilla: id } });
  }

  async eliminar(): Promise<void> {
    const p = this.plantilla();
    if (!p?.id) return;
    const ok = await this.confirm.confirmar({
      titulo: `¿Eliminar «${p.nombre}»?`,
      mensaje: 'Los presupuestos hechos con ella se conservan tal cual.',
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.servicio.eliminarPlantilla(p.id);
      this.toast.ok('Plantilla eliminada');
      this.router.navigate(['/presupuestos'], { queryParams: { tab: 'mantenimiento', vista: 'plantillas' } });
    } catch {
      this.toast.error('No se pudo eliminar la plantilla');
    }
  }
}
