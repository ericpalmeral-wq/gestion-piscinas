import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { IconComponent } from '../../shared/ui/icon.component';

/** Patrón fijo de teselas para el panel decorativo (determinista, sin aleatoriedad). */
const PATRON = ['', 'a', '', 'c', 'a', '', '', 'b', 'c', '', 'a', '', '', 'c', '', 'a', 'b', ''];

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, IconComponent],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css'],
})
export class LoginComponent {
  private authService = inject(AuthService);
  private router = inject(Router);

  email = '';
  password = '';
  cargando = signal<boolean>(false);
  error = signal<string>('');
  mostrarPassword = signal<boolean>(false);
  aviso = signal<string>('');
  enviandoRecuperacion = signal<boolean>(false);

  readonly teselas = Array.from({ length: 360 }, (_, i) => PATRON[(i * 7 + Math.floor(i / 17)) % PATRON.length]);

  async login(): Promise<void> {
    if (this.cargando() || !this.validarFormulario()) {
      return;
    }

    this.cargando.set(true);
    this.error.set('');
    this.aviso.set('');

    try {
      await this.authService.login(this.email, this.password);
      this.router.navigate(['/']);
    } catch (err: any) {
      const msg: string = err?.message || '';
      if (msg.includes('user-not-found')) {
        this.error.set('No existe ninguna cuenta con ese email.');
      } else if (msg.includes('wrong-password') || msg.includes('invalid-credential')) {
        this.error.set('El email o la contraseña no son correctos.');
      } else if (msg.includes('too-many-requests')) {
        this.error.set('Demasiados intentos. Espera unos minutos y vuelve a probar.');
      } else {
        this.error.set(msg || 'No se pudo iniciar sesión. Inténtalo de nuevo.');
      }
    } finally {
      this.cargando.set(false);
    }
  }

  validarFormulario(): boolean {
    if (!this.email || !this.email.trim()) {
      this.error.set('Escribe tu email.');
      return false;
    }
    if (!this.esEmailValido(this.email)) {
      this.error.set('Ese email no parece válido.');
      return false;
    }
    if (!this.password || !this.password.trim()) {
      this.error.set('Escribe tu contraseña.');
      return false;
    }
    if (this.password.length < 6) {
      this.error.set('La contraseña tiene al menos 6 caracteres.');
      return false;
    }
    return true;
  }

  async recuperarContrasena(): Promise<void> {
    if (this.enviandoRecuperacion()) {
      return;
    }
    this.aviso.set('');
    if (!this.email || !this.esEmailValido(this.email.trim())) {
      this.error.set('Escribe tu email arriba y vuelve a pulsar «¿Has olvidado tu contraseña?».');
      return;
    }
    this.error.set('');
    this.enviandoRecuperacion.set(true);
    try {
      await this.authService.enviarEmailRecuperacion(this.email);
      this.mostrarAvisoEnviado();
    } catch (err: any) {
      const msg: string = err?.code || err?.message || '';
      if (msg.includes('user-not-found')) {
        // No decimos si la cuenta existe: el mensaje es el mismo.
        this.mostrarAvisoEnviado();
      } else if (msg.includes('too-many-requests')) {
        this.error.set('Demasiados intentos. Espera unos minutos y vuelve a probar.');
      } else {
        this.error.set('No se pudo enviar el email. Inténtalo de nuevo.');
      }
    } finally {
      this.enviandoRecuperacion.set(false);
    }
  }

  private mostrarAvisoEnviado(): void {
    this.aviso.set(
      `Si ${this.email.trim()} tiene cuenta, le hemos enviado un email para elegir una contraseña nueva. Mira también en correo no deseado.`
    );
  }

  esEmailValido(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  toggleMostrarPassword(): void {
    this.mostrarPassword.update((v) => !v);
  }
}
