import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { ConfirmService } from './confirm.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dlg
      class="confirm"
      aria-labelledby="confirm-titulo"
      (cancel)="$event.preventDefault(); servicio.responder(false)"
      (click)="clicFondo($event)"
    >
      @if (servicio.actual(); as p) {
        <div class="confirm-body">
          <span class="confirm-mark" [class.is-danger]="p.peligro">
            <app-icon [name]="p.peligro ? 'alerta' : 'info'" [size]="20" />
          </span>
          <div class="confirm-text">
            <h2 id="confirm-titulo">{{ p.titulo }}</h2>
            @if (p.mensaje) {
              <p>{{ p.mensaje }}</p>
            }
          </div>
        </div>
        <div class="confirm-actions">
          <button type="button" class="btn" (click)="servicio.responder(false)">
            {{ p.cancelar || 'Cancelar' }}
          </button>
          <button
            type="button"
            class="btn"
            [class.btn-danger-solid]="p.peligro"
            [class.btn-primary]="!p.peligro"
            (click)="servicio.responder(true)"
            autofocus
          >
            {{ p.confirmar || 'Aceptar' }}
          </button>
        </div>
      }
    </dialog>
  `,
  styles: `
    .confirm {
      width: min(calc(100% - 32px), 440px);
      padding: 0;
      border: 0;
      border-radius: var(--r-lg);
      background: var(--surface);
      color: var(--ink);
      box-shadow: var(--shadow-3);
    }
    .confirm[open] { animation: dlg-in var(--dur-3) var(--ease-out); }
    .confirm::backdrop {
      background: rgb(11 31 36 / 0.5);
    }
    .confirm-body {
      display: flex;
      gap: var(--s-2);
      padding: var(--s-3) var(--s-3) var(--s-2);
    }
    .confirm-mark {
      flex-shrink: 0;
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      border-radius: var(--r-sm);
      background: var(--brand-soft);
      color: var(--brand-strong);
    }
    .confirm-mark.is-danger { background: var(--bad-soft); color: var(--bad-text); }
    .confirm-text { display: flex; flex-direction: column; gap: 6px; padding-top: 6px; }
    .confirm-text h2 { font-size: var(--fs-lg); }
    .confirm-text p { color: var(--ink-2); font-size: var(--fs-md); }
    .confirm-actions {
      display: flex;
      justify-content: flex-end;
      gap: var(--s-1);
      padding: var(--s-2) var(--s-3) var(--s-3);
    }
    @media (max-width: 480px) {
      .confirm-actions .btn { flex: 1; }
    }
    @keyframes dlg-in {
      from { opacity: 0; transform: translateY(8px) scale(0.98); }
      to { opacity: 1; transform: none; }
    }
  `,
})
export class ConfirmDialogComponent {
  protected servicio = inject(ConfirmService);
  private dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const abierto = !!this.servicio.actual();
      const el = this.dlg().nativeElement;
      if (abierto && !el.open) el.showModal();
      if (!abierto && el.open) el.close();
    });
  }

  clicFondo(evento: MouseEvent): void {
    if (evento.target === this.dlg().nativeElement) this.servicio.responder(false);
  }
}
