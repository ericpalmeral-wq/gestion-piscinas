import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from './toast.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-toasts',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toasts" role="region" aria-label="Notificaciones" aria-live="polite">
      @for (t of servicio.toasts(); track t.id) {
        <div class="toast" [class]="'toast toast-' + t.tipo" role="status">
          <span class="toast-mark">
            <app-icon
              [name]="t.tipo === 'ok' ? 'check' : t.tipo === 'error' ? 'cerrar' : t.tipo === 'aviso' ? 'alerta' : 'info'"
              [size]="16"
              [grosor]="2.5"
            />
          </span>
          <div class="toast-text">
            <strong>{{ t.mensaje }}</strong>
            @if (t.detalle) {
              <span>{{ t.detalle }}</span>
            }
          </div>
          <button class="toast-close" type="button" (click)="servicio.cerrar(t.id)" aria-label="Cerrar aviso">
            <app-icon name="cerrar" [size]="16" />
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .toasts {
      position: fixed;
      z-index: 1000;
      right: var(--s-2);
      left: var(--s-2);
      bottom: calc(var(--bottombar-h) + var(--safe-bottom) + var(--s-2));
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--s-1);
      pointer-events: none;
    }
    @media (min-width: 1024px) {
      .toasts {
        left: auto;
        bottom: var(--s-3);
        right: var(--s-3);
        align-items: flex-end;
      }
    }
    .toast {
      pointer-events: auto;
      display: flex;
      align-items: flex-start;
      gap: 12px;
      width: min(100%, 420px);
      padding: 12px 12px 12px 14px;
      border-radius: var(--r-md);
      background: var(--lane);
      color: #fff;
      box-shadow: var(--shadow-3);
      animation: toast-in var(--dur-3) var(--ease-out) both;
    }
    .toast-mark {
      flex-shrink: 0;
      width: 24px;
      height: 24px;
      display: grid;
      place-items: center;
      border-radius: var(--r-tile);
      background: var(--ok);
      color: var(--ink);
    }
    .toast-error .toast-mark { background: var(--bad); color: #fff; }
    .toast-aviso .toast-mark { background: var(--warn); }
    .toast-info .toast-mark { background: var(--brand-soft); color: var(--brand-strong); }
    .toast-text {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: var(--fs-sm);
      min-width: 0;
      padding-top: 2px;
    }
    .toast-text strong { font-size: var(--fs-md); font-weight: var(--fw-semibold); }
    .toast-text span { color: var(--ink-on-brand-2); }
    .toast-close {
      flex-shrink: 0;
      width: 32px;
      height: 32px;
      display: grid;
      place-items: center;
      border: 0;
      border-radius: var(--r-sm);
      background: transparent;
      color: var(--ink-on-brand-2);
    }
    .toast-close:hover { background: rgb(255 255 255 / 0.1); color: #fff; }
    @keyframes toast-in {
      from { opacity: 0; transform: translateY(8px) scale(0.98); }
      to { opacity: 1; transform: none; }
    }
  `,
})
export class ToastsComponent {
  protected servicio = inject(ToastService);
}
