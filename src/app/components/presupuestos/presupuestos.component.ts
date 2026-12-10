import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ListaPresupuestosComponent } from '../lista-presupuestos/lista-presupuestos.component';
import { ListaMantenimientoComponent } from '../lista-mantenimiento/lista-mantenimiento.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { IconComponent } from '../../shared/ui/icon.component';

type Pestana = 'presupuestos' | 'mantenimiento';
type Vista = 'presupuestos' | 'plantillas';

/** Presupuestos: pestañas «Presupuestos» y «Mantenimiento», enlazables con ?tab= y ?vista=. */
@Component({
  selector: 'app-presupuestos',
  standalone: true,
  imports: [RouterLink, ListaPresupuestosComponent, ListaMantenimientoComponent, PageHeaderComponent, IconComponent],
  template: `
    <div class="page">
      <app-page-header titulo="Presupuestos" [subtitulo]="subtitulo()">
        @switch (accion()) {
          @case ('presupuesto') {
            <a class="btn btn-primary" routerLink="/presupuestos/nuevo">
              <app-icon name="mas" [size]="18" /> Nuevo presupuesto
            </a>
          }
          @case ('mantenimiento') {
            <a class="btn btn-primary" routerLink="/presupuestos/mantenimiento/nuevo">
              <app-icon name="mas" [size]="18" /> Nuevo de mantenimiento
            </a>
          }
          @case ('plantilla') {
            <a class="btn btn-primary" routerLink="/presupuestos/plantillas/nueva">
              <app-icon name="mas" [size]="18" /> Nueva plantilla
            </a>
          }
        }
      </app-page-header>

      <div class="tabs" role="tablist" aria-label="Tipo de presupuesto">
        <button type="button" role="tab" class="tab" id="tab-presupuestos" aria-controls="panel-presupuestos"
          [attr.aria-selected]="tab() === 'presupuestos'" (click)="ir('presupuestos')">
          <app-icon name="presupuesto" [size]="18" /> Presupuestos
        </button>
        <button type="button" role="tab" class="tab" id="tab-mantenimiento" aria-controls="panel-mantenimiento"
          [attr.aria-selected]="tab() === 'mantenimiento'" (click)="ir('mantenimiento')">
          <app-icon name="calendario-reloj" [size]="18" /> Mantenimiento
        </button>
      </div>

      @if (tab() === 'presupuestos') {
        <div role="tabpanel" id="panel-presupuestos" aria-labelledby="tab-presupuestos">
          <app-lista-presupuestos />
        </div>
      } @else {
        <div role="tabpanel" id="panel-mantenimiento" aria-labelledby="tab-mantenimiento" class="pr-mant">
          <div class="segmented" role="group" aria-label="Ver">
            <button type="button" [attr.aria-pressed]="vista() === 'presupuestos'" (click)="ir('mantenimiento', 'presupuestos')">
              Presupuestos
            </button>
            <button type="button" [attr.aria-pressed]="vista() === 'plantillas'" (click)="ir('mantenimiento', 'plantillas')">
              Plantillas
            </button>
          </div>
          <app-lista-mantenimiento [vista]="vista()" />
        </div>
      }
    </div>
  `,
  styles: `
    .pr-mant { display: flex; flex-direction: column; gap: var(--s-3); }
    .pr-mant > .segmented { align-self: flex-start; }
  `,
})
export class PresupuestosComponent {
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  private params = toSignal(this.route.queryParamMap.pipe(map(p => ({ tab: p.get('tab'), vista: p.get('vista') }))), {
    initialValue: { tab: null, vista: null },
  });

  tab = computed<Pestana>(() => (this.params().tab === 'mantenimiento' ? 'mantenimiento' : 'presupuestos'));
  vista = computed<Vista>(() => (this.params().vista === 'plantillas' ? 'plantillas' : 'presupuestos'));

  accion = computed(() =>
    this.tab() === 'presupuestos' ? 'presupuesto' : this.vista() === 'plantillas' ? 'plantilla' : 'mantenimiento',
  );

  subtitulo = computed(() =>
    this.tab() === 'presupuestos'
      ? 'Reparaciones, material y obras, con sus líneas e IVA'
      : this.vista() === 'plantillas'
        ? 'Textos reutilizables para los contratos de mantenimiento'
        : 'Contratos con cuota mensual a partir de tus plantillas',
  );

  ir(tab: Pestana, vista?: Vista): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'presupuestos' ? null : tab, vista: vista === 'plantillas' ? vista : null },
      replaceUrl: true,
    });
  }
}
