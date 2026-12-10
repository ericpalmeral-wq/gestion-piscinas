import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent, NombreIcono } from './icon.component';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="empty">
      <span class="empty-icon"><app-icon [name]="icono()" [size]="26" /></span>
      <h3>{{ titulo() }}</h3>
      @if (texto()) {
        <p>{{ texto() }}</p>
      }
      <ng-content />
    </div>
  `,
})
export class EmptyStateComponent {
  icono = input<NombreIcono>('caja');
  titulo = input.required<string>();
  texto = input<string>('');
}
