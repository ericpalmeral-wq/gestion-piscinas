import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PiscinasService } from '../../services/piscinas.service';
import { UsuariosService } from '../../services/usuarios.service';
import { FORMAS_PAGO, FRECUENCIAS_LIMPIEZA, Piscina, TIPOS_PISCINA } from '../../models/piscina';
import { Usuario } from '../../models/usuario';
import { IconComponent } from '../../shared/ui/icon.component';
import { aFecha, aInputFecha } from '../../utils/fechas';

function numeroOpcional(v: unknown): number | undefined {
  return v === null || v === undefined || v === '' || isNaN(Number(v)) ? undefined : Number(v);
}

function piscinaVacia(): Piscina {
  return {
    nombre: '',
    ubicacion: '',
    capacidadLitros: 0,
    profundidadMaxima: 0,
    estado: 'abierta',
    fechaCreacion: new Date(),
    ultimaLimpieza: new Date(),
    fechaApertura: undefined,
    fechaCierre: undefined,
    nivelCloro: 1.5,
    pHAgua: 7.5,
    horasFiltracion: 0,
    consumoSemanal: 0,
    cif: '',
    tipo: 'comunidad',
    observaciones: '',
    tecnicosAsignados: [],
    clienteId: '',
    clienteNombre: '',
    cuota: 0,
    formaPago: null,
    frecuenciaVerano: '1-semana',
    frecuenciaInvierno: '2-mes',
  };
}

@Component({
  selector: 'app-formulario-piscina',
  standalone: true,
  imports: [FormsModule, IconComponent],
  templateUrl: './formulario-piscina.component.html',
  styleUrls: ['./formulario-piscina.component.css'],
})
export class FormularioPiscinaComponent implements OnInit {
  /** Si se pasa una piscina, el formulario la edita en lugar de crear una nueva. */
  piscina = input<Piscina | null>(null);
  piscinaAgregada = output<void>();
  /** Emite los cambios guardados (modo edición). */
  piscinaGuardada = output<Partial<Piscina>>();
  cancelar = output<void>();

  private piscinasService = inject(PiscinasService);
  private usuariosService = inject(UsuariosService);

  protected readonly FRECUENCIAS = FRECUENCIAS_LIMPIEZA;
  protected readonly TIPOS = TIPOS_PISCINA;
  protected readonly FORMAS_PAGO = FORMAS_PAGO;

  form: Piscina = piscinaVacia();
  tecnicos = signal<Usuario[]>([]);
  clientes = signal<Usuario[]>([]);
  tecnicosSeleccionados = signal<string[]>([]);
  clienteSeleccionado = '';
  guardando = signal(false);
  error = signal<string | null>(null);
  intentado = signal(false);

  /** Fecha de última limpieza en formato de input (solo edición). */
  ultimaLimpiezaInput = '';

  get editando(): boolean {
    return !!this.piscina()?.id;
  }

  ngOnInit(): void {
    const p = this.piscina();
    if (p) {
      this.form = {
        ...piscinaVacia(),
        ...p,
        fechaApertura: aInputFecha(p.fechaApertura) as any,
        fechaCierre: aInputFecha(p.fechaCierre) as any,
        frecuenciaVerano: p.frecuenciaVerano ?? '1-semana',
        frecuenciaInvierno: p.frecuenciaInvierno ?? '2-mes',
        algibonL: p.algibonL ?? 0,
        bajaPHL: p.bajaPHL ?? 0,
        cuota: p.cuota ?? 0,
        formaPago: p.formaPago ?? null,
      };
      this.ultimaLimpiezaInput = aInputFecha(p.ultimaLimpieza);
      this.tecnicosSeleccionados.set([...(p.tecnicosAsignados ?? [])]);
      this.clienteSeleccionado = p.clienteId ?? '';
    }
    this.usuariosService.obtenerUsuarios().subscribe({
      next: (usuarios) => {
        const activos = usuarios.filter((u) => u.estado === 'activo');
        this.tecnicos.set(activos.filter((u) => u.rol === 'tecnico'));
        this.clientes.set(activos.filter((u) => u.rol === 'cliente'));
      },
      error: (error) => console.error('Error al cargar usuarios:', error),
    });
  }

  async enviarFormulario(): Promise<void> {
    this.intentado.set(true);
    if (!this.validarFormulario()) return;

    this.guardando.set(true);
    this.error.set(null);

    try {
      const clienteNombre = this.clientes().find((c) => c.uid === this.clienteSeleccionado)?.nombre || '';
      const original = this.piscina();
      if (original?.id) {
        const cambios = this.cambiosEdicion(original, clienteNombre);
        await this.piscinasService.actualizarPiscina(original.id, cambios);
        this.guardando.set(false);
        this.piscinaGuardada.emit(cambios);
        return;
      }
      await this.piscinasService.agregarPiscina({
        ...this.form,
        capacidadLitros: Number(this.form.capacidadLitros) || 0,
        profundidadMaxima: Number(this.form.profundidadMaxima) || 0,
        horasFiltracion: Number(this.form.horasFiltracion) || 0,
        consumoSemanal: Number(this.form.consumoSemanal) || 0,
        cuota: Number(this.form.cuota) || 0,
        formaPago: this.form.formaPago ?? null,
        tecnicosAsignados: this.tecnicosSeleccionados(),
        clienteId: this.clienteSeleccionado,
        clienteNombre,
      });
      this.piscinaAgregada.emit();
      this.limpiarFormulario();
    } catch (err) {
      console.error('Error al guardar piscina:', err);
      this.error.set('No se pudo guardar la piscina. Inténtalo de nuevo.');
      this.guardando.set(false);
    }
  }

  /** Campos editables; las fechas vacías se guardan como null. */
  private cambiosEdicion(original: Piscina, clienteNombre: string): Partial<Piscina> {
    const f = this.form;
    const cambios: Partial<Piscina> = {
      nombre: f.nombre.trim(),
      ubicacion: f.ubicacion.trim(),
      tipo: f.tipo,
      cif: f.cif ?? '',
      frecuenciaVerano: f.frecuenciaVerano,
      frecuenciaInvierno: f.frecuenciaInvierno,
      cuota: Number(f.cuota) || 0,
      formaPago: f.formaPago ?? null,
      clienteId: this.clienteSeleccionado,
      clienteNombre,
      tecnicosAsignados: this.tecnicosSeleccionados(),
      capacidadLitros: Number(f.capacidadLitros) || 0,
      profundidadMaxima: Number(f.profundidadMaxima) || 0,
      horasFiltracion: Number(f.horasFiltracion) || 0,
      consumoSemanal: Number(f.consumoSemanal) || 0,
      algibonL: Number(f.algibonL) || 0,
      bajaPHL: Number(f.bajaPHL) || 0,
      // Sin lectura se deja vacío: 0 se mostraría como «fuera de rango».
      pHAgua: numeroOpcional(f.pHAgua),
      nivelCloro: numeroOpcional(f.nivelCloro),
      fechaApertura: (f.fechaApertura as any) || null,
      fechaCierre: (f.fechaCierre as any) || null,
      observaciones: f.observaciones ?? '',
    };
    // La última limpieza solo se reescribe si se ha cambiado (conserva la hora original).
    if (this.ultimaLimpiezaInput && this.ultimaLimpiezaInput !== aInputFecha(original.ultimaLimpieza)) {
      const d = aFecha(this.ultimaLimpiezaInput)!;
      d.setHours(12);
      cambios.ultimaLimpieza = d;
    }
    return cambios;
  }

  validarFormulario(): boolean {
    if (!this.form.nombre.trim()) {
      this.error.set('Pon un nombre a la piscina.');
      return false;
    }
    if (!this.form.ubicacion.trim()) {
      this.error.set('Indica la ubicación de la piscina.');
      return false;
    }
    this.error.set(null);
    return true;
  }

  limpiarFormulario(): void {
    this.form = piscinaVacia();
    this.tecnicosSeleccionados.set([]);
    this.clienteSeleccionado = '';
    this.guardando.set(false);
    this.intentado.set(false);
  }

  toggleTecnico(uid: string): void {
    this.tecnicosSeleccionados.update((sel) => (sel.includes(uid) ? sel.filter((u) => u !== uid) : [...sel, uid]));
  }
}
