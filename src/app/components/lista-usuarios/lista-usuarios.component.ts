import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { UsuariosService } from '../../services/usuarios.service';
import { AuthService } from '../../services/auth.service';
import { Usuario } from '../../models/usuario';
import { FormularioUsuarioComponent, ROLES_USUARIO } from '../formulario-usuario/formulario-usuario.component';
import { formatearFecha } from '../../utils/fechas';
import { IconComponent } from '../../shared/ui/icon.component';
import { ModalComponent } from '../../shared/ui/modal.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';

type FiltroRol = 'todos' | Usuario['rol'];

const CLASE_ROL: Record<string, string> = {
  administrador: 'badge-dark',
  gestor: 'badge-brand',
  tecnico: 'badge-ok',
  cliente: 'badge-outline',
  invitado: 'badge-off',
};

@Component({
  selector: 'app-lista-usuarios',
  standalone: true,
  imports: [FormularioUsuarioComponent, IconComponent, ModalComponent, PageHeaderComponent, EmptyStateComponent],
  templateUrl: './lista-usuarios.component.html',
  styleUrls: ['./lista-usuarios.component.css'],
})
export class ListaUsuariosComponent implements OnInit {
  private usuariosService = inject(UsuariosService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly ROLES = ROLES_USUARIO;
  readonly CLASE_ROL = CLASE_ROL;
  readonly formatearFecha = formatearFecha;
  readonly elementosPorPagina = 15;

  usuarios = signal<Usuario[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);
  busqueda = signal('');
  filtroRol = signal<FiltroRol>('todos');
  pagina = signal(0);

  modalAbierto = signal(false);
  editando = signal<Usuario | null>(null);

  private miEmail = (this.auth.obtenerUsuarioActual()?.email ?? '').toLowerCase();

  conteo = computed(() => {
    const c: Record<string, number> = { todos: this.usuarios().length };
    for (const u of this.usuarios()) c[u.rol] = (c[u.rol] ?? 0) + 1;
    return c;
  });

  filtrados = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    const rol = this.filtroRol();
    return this.usuarios().filter(
      u =>
        (rol === 'todos' || u.rol === rol) &&
        (!q || u.nombre.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)),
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
    this.usuariosService.obtenerUsuarios().subscribe({
      next: u => {
        this.usuarios.set(u.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se pudieron cargar los usuarios.');
        this.cargando.set(false);
      },
    });
  }

  esYo(u: Usuario): boolean {
    return !!this.miEmail && u.email.toLowerCase() === this.miEmail;
  }

  etiquetaRol(rol: string): string {
    return this.ROLES.find(r => r.valor === rol)?.etiqueta ?? rol;
  }

  iniciales(nombre: string): string {
    return (
      nombre
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(p => p[0]!.toUpperCase())
        .join('') || '?'
    );
  }

  buscar(v: string): void {
    this.busqueda.set(v);
    this.pagina.set(0);
  }

  setFiltroRol(r: FiltroRol): void {
    this.filtroRol.set(r);
    this.pagina.set(0);
  }

  irAPagina(n: number): void {
    if (n >= 0 && n < this.totalPaginas()) this.pagina.set(n);
  }

  abrir(u?: Usuario): void {
    this.editando.set(u ?? null);
    this.modalAbierto.set(true);
  }

  cerrar(): void {
    this.modalAbierto.set(false);
    this.editando.set(null);
  }

  alGuardar(): void {
    this.toast.ok(this.editando() ? 'Usuario actualizado' : 'Usuario creado');
    this.cerrar();
    this.cargar();
  }

  async cambiarRol(u: Usuario, rol: string): Promise<void> {
    if (rol === u.rol) return;
    if (this.esYo(u)) {
      this.toast.aviso('No puedes cambiar tu propio rol', 'Pide a otro administrador que lo haga.');
      this.cargar();
      return;
    }
    try {
      await this.usuariosService.asignarRol(u.uid, rol);
      this.usuarios.update(l => l.map(x => (x.uid === u.uid ? { ...x, rol: rol as Usuario['rol'] } : x)));
      this.toast.ok(`${u.nombre} ahora es ${this.etiquetaRol(rol).toLowerCase()}`);
    } catch {
      this.toast.error('No se pudo cambiar el rol');
      this.cargar();
    }
  }

  async cambiarEstado(u: Usuario): Promise<void> {
    if (this.esYo(u)) {
      this.toast.aviso('No puedes desactivar tu propia cuenta');
      return;
    }
    const nuevo = u.estado === 'activo' ? 'inactivo' : 'activo';
    try {
      await this.usuariosService.cambiarEstado(u.uid, nuevo);
      this.usuarios.update(l => l.map(x => (x.uid === u.uid ? { ...x, estado: nuevo } : x)));
    } catch {
      this.toast.error('No se pudo cambiar el estado');
    }
  }

  async eliminar(u: Usuario): Promise<void> {
    if (this.esYo(u)) {
      this.toast.aviso('No puedes eliminar tu propia cuenta');
      return;
    }
    const ok = await this.confirm.confirmar({
      titulo: `¿Eliminar a ${u.nombre}?`,
      mensaje: 'Perderá el acceso a la aplicación. Sus piscinas, tareas y registros no se borran.',
      confirmar: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await this.usuariosService.eliminarUsuario(u.uid);
      this.usuarios.update(l => l.filter(x => x.uid !== u.uid));
      this.toast.ok('Usuario eliminado');
    } catch {
      this.toast.error('No se pudo eliminar el usuario');
    }
  }
}
