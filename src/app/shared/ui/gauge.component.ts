import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Rango, fueraDeRango, formatearNumero } from '../../utils/piscina-estado';

const CELDAS = 12;

/**
 * Indicador de escala fija hecho de teselas: las celdas dentro del rango correcto
 * van en aqua, el marcador negro indica el valor. Misma escala en toda la app.
 */
@Component({
  selector: 'app-gauge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'gauge', '[class.is-bad]': 'malo()' },
  template: `
    <div class="gauge-head">
      <span class="gauge-label">{{ etiqueta() || rango().etiqueta }}</span>
      <span class="gauge-value">
        {{ texto() }}@if (rango().unidad && tieneValor()) {<small>{{ rango().unidad }}</small>}
      </span>
    </div>
    <div
      class="gauge-track"
      [style.grid-template-columns]="'repeat(' + celdas.length + ', 1fr)'"
      role="img"
      [attr.aria-label]="descripcion()"
    >
      @for (c of celdas; track $index) {
        <span [class.in-range]="c"></span>
      }
      @if (tieneValor()) {
        <i class="gauge-marker" [style.left.%]="posicion()"></i>
      }
    </div>
  `,
})
export class GaugeComponent {
  valor = input<number | null | undefined>(null);
  rango = input.required<Rango>();
  etiqueta = input<string>('');
  decimales = input<number>(1);

  protected tieneValor = computed(() => {
    const v = this.valor();
    return v !== null && v !== undefined && !isNaN(Number(v));
  });

  protected malo = computed(() => this.tieneValor() && fueraDeRango(Number(this.valor()), this.rango()));
  protected texto = computed(() => formatearNumero(this.valor(), this.decimales()));

  protected get celdas(): boolean[] {
    const r = this.rango();
    const paso = (r.escalaMax - r.escalaMin) / CELDAS;
    return Array.from({ length: CELDAS }, (_, i) => {
      const centro = r.escalaMin + paso * (i + 0.5);
      return centro >= r.min && centro <= r.max;
    });
  }

  protected posicion = computed(() => {
    const r = this.rango();
    const v = Math.min(Math.max(Number(this.valor()), r.escalaMin), r.escalaMax);
    return ((v - r.escalaMin) / (r.escalaMax - r.escalaMin)) * 100;
  });

  protected descripcion = computed(() => {
    const r = this.rango();
    const estado = !this.tieneValor() ? 'sin dato' : this.malo() ? 'fuera de rango' : 'dentro de rango';
    return `${this.etiqueta() || r.etiqueta}: ${this.texto()} ${r.unidad}, ${estado} (correcto entre ${formatearNumero(r.min)} y ${formatearNumero(r.max)})`;
  });
}
