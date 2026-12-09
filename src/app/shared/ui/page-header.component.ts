import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from './icon.component';

/**
 * Cabecera de página: volver (opcional), título, subtítulo y acciones proyectadas.
 * <app-page-header titulo="Piscinas" subtitulo="14 en servicio" volver="/">
 *   <button class="btn btn-primary">...</button>
 * </app-page-header>
 */
@Component({
  selector: 'app-page-header',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="ph">
      @if (volver()) {
        <a class="ph-back" [routerLink]="volver()" [queryParams]="volverQuery()">
          <app-icon name="chevron-izq" [size]="18" />
          {{ volverTexto() }}
        </a>
      }
      <div class="ph-row">
        <div class="ph-titles">
          <h1>{{ titulo() }}</h1>
          @if (subtitulo()) {
            <p>{{ subtitulo() }}</p>
          }
          <ng-content select="[ph-meta]" />
        </div>
        <div class="ph-actions">
          <ng-content />
        </div>
      </div>
    </header>
  `,
  styles: `
    .ph { display: flex; flex-direction: column; gap: var(--s-1); }
    .ph-back {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      align-self: flex-start;
      min-height: 32px;
      margin-left: -4px;
      padding-right: 8px;
      color: var(--ink-3);
      font-size: var(--fs-sm);
      font-weight: var(--fw-semibold);
      text-decoration: none;
    }
    .ph-back:hover { color: var(--brand-strong); }
    .ph-row {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--s-2);
      flex-wrap: wrap;
    }
    .ph-titles { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
    h1 {
      font-size: var(--fs-2xl);
      font-weight: var(--fw-black);
      letter-spacing: -0.025em;
      overflow-wrap: anywhere;
    }
    p { color: var(--ink-3); font-size: var(--fs-md); }
    .ph-actions { display: flex; gap: var(--s-1); flex-wrap: wrap; }
    .ph-actions:empty { display: none; }
    @media (max-width: 640px) {
      h1 { font-size: var(--fs-xl); }
      .ph-actions { width: 100%; }
    }
  `,
})
export class PageHeaderComponent {
  titulo = input.required<string>();
  subtitulo = input<string>('');
  volver = input<string | any[] | null>(null);
  volverTexto = input<string>('Volver');
  volverQuery = input<Record<string, string> | null>(null);
}
