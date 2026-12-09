import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UsuariosService } from '../../services/usuarios.service';
import { Usuario } from '../../models/usuario';
import { IconComponent, NombreIcono } from '../../shared/ui/icon.component';

export const ROLES_USUARIO: { valor: Usuario['rol']; etiqueta: string; descripcion: string; icono: NombreIcono }[] = [
  { valor: 'administrador', etiqueta: 'Administrador', descripcion: 'Acceso completo', icono: 'escudo' },
  { valor: 'gestor', etiqueta: 'Gestor', descripcion: 'Tareas y facturación', icono: 'checklist' },
  { valor: 'tecnico', etiqueta: 'Técnico', descripcion: 'Sus piscinas, a pie de agua', icono: 'herramienta' },
  { valor: 'cliente', etiqueta: 'Cliente', descripcion: 'Ve sus piscinas y presupuestos', icono: 'usuario' },
  { valor: 'invitado', etiqueta: 'Invitado', descripcion: 'Sin acceso a datos', icono: 'ver' },
];

/** Alta y edición de usuarios; se usa dentro de un <app-modal>. */
@Component({
  selector: 'app-formulario-usuario',
  standalone: true,
  imports: [FormsModule, IconComponent],
  templateUrl: './formulario-usuario.component.html',
  styleUrls: ['./formulario-usuario.component.css'],
})
export class FormularioUsuarioComponent implements OnInit {
  usuario = input<Usuario | null>(null);
  usuarioGuardado = output<void>();
  cerrar = output<void>();

  private usuariosService = inject(UsuariosService);

  readonly ROLES = ROLES_USUARIO;

  form: { email: string; nombre: string; rol: Usuario['rol']; estado: Usuario['estado'] } = {
    email: '',
    nombre: '',
    rol: 'cliente',
    estado: 'activo',
  };
  guardando = signal(false);
  intentado = signal(false);
  error = signal('');

  get editando(): boolean {
    return !!this.usuario();
  }

  get emailValido(): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.form.email.trim());
  }

  ngOnInit(): void {
    const u = this.usuario();
    if (u) this.form = { email: u.email, nombre: u.nombre, rol: u.rol, estado: u.estado };
  }

  async guardar(): Promise<void> {
    this.intentado.set(true);
    if (!this.emailValido || !this.form.nombre.trim()) return;
    this.guardando.set(true);
    this.error.set('');
    try {
      const u = this.usuario();
      if (u) {
        await this.usuariosService.actualizarUsuario(u.uid, {
          nombre: this.form.nombre.trim(),
          rol: this.form.rol,
          estado: this.form.estado,
        });
      } else {
        await this.usuariosService.crearUsuario({
          email: this.form.email.trim(),
          nombre: this.form.nombre.trim(),
          rol: this.form.rol,
          estado: this.form.estado,
        });
      }
      this.usuarioGuardado.emit();
    } catch {
      this.error.set('No se pudo guardar el usuario. Inténtalo de nuevo.');
    } finally {
      this.guardando.set(false);
    }
  }
}
