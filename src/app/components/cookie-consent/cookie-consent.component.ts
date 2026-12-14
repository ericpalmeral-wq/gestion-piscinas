import { Component, DestroyRef, ElementRef, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

const COOKIE_KEY = 'gestipool_cookies_accepted';
/** Variable CSS con el hueco que el aviso reserva al final de la página (ver styles.css). */
const VAR_HUECO = '--aviso-cookies-h';

@Component({
  selector: 'app-cookie-consent',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './cookie-consent.component.html',
  styleUrl: './cookie-consent.component.css'
})
export class CookieConsentComponent {
  private host = inject(ElementRef<HTMLElement>);
  visible = signal(!localStorage.getItem(COOKIE_KEY));
  private observador?: ResizeObserver;

  constructor() {
    // Mientras se ve el aviso, la página reserva su altura al final para que el aviso no tape
    // nada (en el móvil tapaba, por ejemplo, el botón «Entrar»).
    effect(() => {
      this.observador?.disconnect();
      if (!this.visible()) {
        document.documentElement.style.removeProperty(VAR_HUECO);
        return;
      }
      queueMicrotask(() => {
        const aviso = this.host.nativeElement.querySelector('.cookie-banner') as HTMLElement | null;
        if (!aviso) return;
        // Se aplica en el siguiente fotograma: cambiar el diseño dentro del propio aviso del
        // observador provoca el error «ResizeObserver loop completed with undelivered notifications».
        this.observador = new ResizeObserver(() => requestAnimationFrame(() => {
          if (!this.visible()) return;
          const valor = `${aviso.offsetHeight + 16}px`;
          const raiz = document.documentElement.style;
          if (raiz.getPropertyValue(VAR_HUECO) !== valor) raiz.setProperty(VAR_HUECO, valor);
        }));
        this.observador.observe(aviso);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.observador?.disconnect();
      document.documentElement.style.removeProperty(VAR_HUECO);
    });
  }

  aceptar(): void {
    localStorage.setItem(COOKIE_KEY, 'true');
    this.visible.set(false);
  }

  rechazar(): void {
    localStorage.setItem(COOKIE_KEY, 'false');
    this.visible.set(false);
  }
}
