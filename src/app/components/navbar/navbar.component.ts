import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { IconComponent, NombreIcono } from '../../shared/ui/icon.component';
import { ToastService } from '../../shared/ui/toast.service';

interface ItemNav {
  ruta: string;
  texto: string;
  icono: NombreIcono;
  exacto?: boolean;
}

const ETIQUETA_ROL: Record<string, string> = {
  administrador: 'Administrador',
  gestor: 'Gestor',
  tecnico: 'Técnico',
  cliente: 'Cliente',
  invitado: 'Invitado',
};

/**
 * Navegación de la app: barra lateral en escritorio, cabecera + barra inferior en móvil.
 */
@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconComponent],
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.css'],
})
export class NavbarComponent {
  private authService = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);

  usuarioActual = toSignal(this.authService.usuarioActual$, { initialValue: null });
  hojaAbierta = signal(false);
  menuUsuarioAbierto = signal(false);

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.hojaAbierta.set(false);
      this.menuUsuarioAbierto.set(false);
    });
  }

  esAdmin = computed(() => this.usuarioActual()?.rol === 'administrador');
  /** El gestor solo ve las tareas y las factura. */
  esGestor = computed(() => this.usuarioActual()?.rol === 'gestor');
  nombre = computed(() => this.usuarioActual()?.nombre || 'Usuario');
  iniciales = computed(() =>
    this.nombre()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join(''),
  );
  rol = computed(() => ETIQUETA_ROL[this.usuarioActual()?.rol || ''] || '');

  /** Navegación principal (escritorio: todo; móvil: primeros 4 + "Más"). */
  principal = computed<ItemNav[]>(() => {
    if (this.esGestor()) {
      return [
        { ruta: '/tareas', texto: 'Tareas', icono: 'tareas' },
        { ruta: '/tareas-facturadas', texto: 'Facturadas', icono: 'dinero' },
        { ruta: '/perfil', texto: 'Mi perfil', icono: 'usuario' },
      ];
    }
    if (this.esAdmin()) {
      return [
        { ruta: '/', texto: 'Inicio', icono: 'inicio', exacto: true },
        { ruta: '/piscinas', texto: 'Piscinas', icono: 'piscina' },
        { ruta: '/tareas', texto: 'Tareas', icono: 'tareas' },
        { ruta: '/presupuestos', texto: 'Presupuestos', icono: 'presupuesto' },
      ];
    }
    return [
      { ruta: '/', texto: 'Inicio', icono: 'inicio', exacto: true },
      { ruta: '/perfil', texto: 'Mi perfil', icono: 'usuario' },
    ];
  });

  secundaria = computed<ItemNav[]>(() =>
    this.esAdmin()
      ? [
          { ruta: '/informes', texto: 'Informes', icono: 'informe' },
          { ruta: '/tareas-facturadas', texto: 'Tareas facturadas', icono: 'dinero' },
          { ruta: '/libros', texto: 'Libros de registro', icono: 'libro' },
        ]
      : [],
  );

  administracion = computed<ItemNav[]>(() =>
    this.esAdmin()
      ? [
          { ruta: '/usuarios', texto: 'Usuarios', icono: 'usuarios' },
          { ruta: '/ajustes', texto: 'Ajustes', icono: 'ajustes' },
        ]
      : [],
  );

  hayMas = computed(() => this.secundaria().length + this.administracion().length > 0);

  async logout(): Promise<void> {
    try {
      await this.authService.logout();
      this.router.navigate(['/login']);
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
      this.toast.error('No se pudo cerrar la sesión', 'Inténtalo de nuevo.');
    }
  }
}
