import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import { IconComponent } from './icon.component';

let contador = 0;

/**
 * Contenedor de modal basado en <dialog> nativo.
 * En móvil se muestra como hoja inferior; en escritorio, centrado.
 * Uso: <app-modal [abierto]="x()" titulo="..." (cerrar)="x.set(false)">
 *        cuerpo... <div modal-footer>botones</div></app-modal>
 */
@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dlg
      class="modal"
      [class.modal-lg]="tamano() === 'lg'"
      [class.modal-xl]="tamano() === 'xl'"
      [attr.aria-labelledby]="idTitulo"
      (cancel)="$event.preventDefault(); cerrar.emit()"
      (click)="clicFondo($event)"
    >
      @if (abierto()) {
        <header class="modal-head">
          <div class="modal-titles">
            <h2 [id]="idTitulo">{{ titulo() }}</h2>
            @if (subtitulo()) {
              <p>{{ subtitulo() }}</p>
            }
          </div>
          <button type="button" class="btn btn-ghost btn-icon" (click)="cerrar.emit()" aria-label="Cerrar">
            <app-icon name="cerrar" />
          </button>
        </header>
        <div class="modal-body">
          <ng-content />
        </div>
        <footer class="modal-foot">
          <ng-content select="[modal-footer]" />
        </footer>
      }
    </dialog>
  `,
  styles: `
    .modal {
      width: min(calc(100% - 32px), 560px);
      max-height: min(88dvh, 900px);
      padding: 0;
      border: 0;
      border-radius: var(--r-lg);
      background: var(--surface);
      color: var(--ink);
      box-shadow: var(--shadow-3);
      overflow: hidden;
      flex-direction: column;
    }
    .modal[open] { display: flex; animation: modal-in var(--dur-3) var(--ease-out); }
    .modal-lg { width: min(calc(100% - 32px), 760px); }
    .modal-xl { width: min(calc(100% - 32px), 1040px); }
    .modal::backdrop { background: rgb(11 31 36 / 0.5); }
    .modal-head {
      display: flex;
      align-items: flex-start;
      gap: var(--s-2);
      padding: var(--s-2) var(--s-2) var(--s-2) var(--s-3);
      border-bottom: 1px solid var(--line);
    }
    .modal-titles { flex: 1; min-width: 0; padding-top: 8px; }
    .modal-titles h2 { font-size: var(--fs-lg); }
    .modal-titles p { color: var(--ink-3); font-size: var(--fs-sm); margin-top: 2px; }
    .modal-body {
      padding: var(--s-3);
      overflow-y: auto;
      overscroll-behavior: contain;
      flex: 1;
    }
    .modal-foot {
      display: flex;
      justify-content: flex-end;
      gap: var(--s-1);
      flex-wrap: wrap;
      padding: 12px var(--s-3);
      border-top: 1px solid var(--line);
      background: var(--surface);
    }
    .modal-foot:empty { display: none; }
    @media (max-width: 640px) {
      .modal,
      .modal-lg,
      .modal-xl {
        width: 100%;
        max-width: 100%;
        margin: auto 0 0;
        border-radius: var(--r-lg) var(--r-lg) 0 0;
        max-height: 92dvh;
        padding-bottom: var(--safe-bottom);
      }
      .modal[open] { animation: sheet-in var(--dur-3) var(--ease-out); }
      .modal-body { padding: var(--s-2); }
      .modal-head { padding-left: var(--s-2); }
      .modal-foot { padding: 12px var(--s-2); }
    }
    @keyframes modal-in {
      from { opacity: 0; transform: translateY(8px) scale(0.98); }
      to { opacity: 1; transform: none; }
    }
    @keyframes sheet-in {
      from { transform: translateY(100%); }
      to { transform: none; }
    }
  `,
})
export class ModalComponent {
  abierto = input<boolean>(false);
  titulo = input<string>('');
  subtitulo = input<string>('');
  tamano = input<'md' | 'lg' | 'xl'>('md');
  cerrar = output<void>();

  protected idTitulo = `modal-titulo-${++contador}`;
  private dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const el = this.dlg().nativeElement;
      if (this.abierto() && !el.open) el.showModal();
      if (!this.abierto() && el.open) el.close();
    });
  }

  clicFondo(evento: MouseEvent): void {
    if (evento.target === this.dlg().nativeElement) this.cerrar.emit();
  }
}
