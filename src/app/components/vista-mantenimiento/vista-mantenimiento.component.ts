import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TextosMantenimiento } from '../../models/plantilla-mantenimiento';
import { ClienteMantenimiento } from '../../models/presupuesto-mantenimiento';
import { ContextoPlantilla, fragmentar } from '../../utils/plantilla';
import { formatearEuros } from '../../utils/piscina-estado';

/**
 * Vista previa en pantalla del presupuesto de mantenimiento, con el mismo orden que el PDF.
 * Las variables sin valor se resaltan para que se vean antes de enviar.
 */
@Component({
  selector: 'app-vista-mantenimiento',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Default,
  template: `
    <article class="vm" [attr.aria-label]="'Vista previa: ' + titulo()">
      <header class="vm-head">
        <span class="vm-empresa">{{ empresa() }}</span>
        <h3>{{ titulo() }}</h3>
        @if (subtitulo()) {
          <p class="vm-sub">{{ subtitulo() }}</p>
        }
      </header>

      @if (cliente(); as c) {
        <dl class="vm-cliente">
          <div><dt>Cliente</dt><dd>{{ c.nombre || '—' }}</dd></div>
          @if (c.nif) { <div><dt>NIF / CIF</dt><dd>{{ c.nif }}</dd></div> }
          @if (c.direccion) { <div><dt>Dirección</dt><dd>{{ c.direccion }}</dd></div> }
        </dl>
      }

      @if (textos().introduccion) {
        <p class="vm-p">
          @for (f of frag(textos().introduccion); track $index) {
            @if (f.falta) { <mark class="vm-falta">{{ f.texto }}</mark> } @else { {{ f.texto }} }
          }
        </p>
      }

      @if (servicios().length) {
        <h4>Servicios incluidos</h4>
        <ul class="vm-lista">
          @for (s of servicios(); track $index) {
            <li>
              @for (f of frag(s); track $index) {
                @if (f.falta) { <mark class="vm-falta">{{ f.texto }}</mark> } @else { {{ f.texto }} }
              }
            </li>
          }
        </ul>
      }

      @if (totales(); as t) {
        <h4>Importe</h4>
        <table class="vm-tabla">
          <thead><tr><th></th><th>Mensual</th><th>Anual</th></tr></thead>
          <tbody>
            <tr><td>Cuota</td><td>{{ eur(t.base) }}</td><td>{{ eur(t.anualBase) }}</td></tr>
            <tr><td>IVA ({{ t.tipo }} %)</td><td>{{ eur(t.iva) }}</td><td>{{ eur(t.iva * 12) }}</td></tr>
          </tbody>
          <tfoot><tr><td>Total</td><td>{{ eur(t.mensual) }}</td><td>{{ eur(t.anual) }}</td></tr></tfoot>
        </table>
      }

      @for (b of bloques(); track b.titulo) {
        <h4>{{ b.titulo }}</h4>
        <p class="vm-p">
          @for (f of frag(b.texto); track $index) {
            @if (f.falta) { <mark class="vm-falta">{{ f.texto }}</mark> } @else { {{ f.texto }} }
          }
        </p>
      }

      @if (textos().pie) {
        <p class="vm-pie">
          @for (f of frag(textos().pie); track $index) {
            @if (f.falta) { <mark class="vm-falta">{{ f.texto }}</mark> } @else { {{ f.texto }} }
          }
        </p>
      }
    </article>
  `,
  styles: `
    :host { display: block; }
    .vm {
      padding: 28px 28px 24px;
      background: #fff;
      border: 1px solid var(--line);
      border-top: 4px solid var(--brand);
      border-radius: var(--r-sm);
      box-shadow: var(--shadow-1);
      color: var(--ink);
      font-size: 13px;
      line-height: 1.55;
    }
    .vm-head { margin-bottom: 18px; }
    .vm-empresa {
      font-size: 11px; font-weight: var(--fw-semibold);
      text-transform: uppercase; letter-spacing: 0.06em; color: var(--ink-3);
    }
    h3 { margin-top: 6px; font-size: 19px; font-weight: var(--fw-black); letter-spacing: -0.02em; }
    .vm-sub { color: var(--ink-3); font-size: 12px; }
    h4 {
      display: flex; align-items: center; gap: 8px;
      margin: 18px 0 6px; font-size: 13px; font-weight: var(--fw-bold);
    }
    h4::before { content: ''; width: 8px; height: 8px; background: var(--brand); border-radius: 1px; }
    .vm-p { white-space: pre-line; color: var(--ink-2); }
    .vm-cliente {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 8px 16px; margin: 0 0 14px; padding: 10px 12px;
      background: var(--ground); border-radius: var(--r-sm);
    }
    .vm-cliente dt { font-size: 10px; font-weight: var(--fw-bold); text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink-3); }
    .vm-cliente dd { margin: 0; overflow-wrap: anywhere; }
    .vm-lista { margin: 0; padding-left: 18px; color: var(--ink-2); }
    .vm-lista li { margin: 3px 0; }
    .vm-lista li::marker { color: var(--brand); }
    .vm-tabla { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
    .vm-tabla th, .vm-tabla td { padding: 6px 8px; border-bottom: 1px solid var(--line); text-align: right; }
    .vm-tabla th:first-child, .vm-tabla td:first-child { text-align: left; }
    .vm-tabla th { font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink-3); background: var(--ground); }
    .vm-tabla tfoot td { font-weight: var(--fw-bold); border-bottom: 0; border-top: 2px solid var(--brand); }
    .vm-pie { margin-top: 18px; font-size: 11px; color: var(--ink-3); white-space: pre-line; }
    .vm-falta {
      padding: 0 4px; border-radius: 3px;
      background: var(--warn-soft); color: var(--warn-text);
      box-shadow: inset 0 0 0 1px var(--warn);
      font-family: var(--font-mono, ui-monospace, monospace); font-size: 0.9em;
    }
    @media (max-width: 640px) { .vm { padding: 20px 16px; } }
  `,
})
export class VistaMantenimientoComponent {
  textos = input.required<TextosMantenimiento>();
  contexto = input.required<ContextoPlantilla>();
  titulo = input('Presupuesto de mantenimiento');
  subtitulo = input('');
  empresa = input('');
  cliente = input<ClienteMantenimiento | null>(null);
  totales = input<{ base: number; iva: number; mensual: number; anualBase: number; anual: number; tipo: number } | null>(null);

  // Métodos y no computed: los textos se editan en el sitio y deben verse al momento.
  servicios() {
    return this.textos().servicios.filter(s => s.trim());
  }

  bloques() {
    return (
      [
        ['Condiciones', this.textos().condiciones],
        ['Forma de pago', this.textos().formaPago],
        ['Duración del contrato', this.textos().duracionContrato],
        ['Observaciones', this.textos().notas],
      ] as [string, string][]
    )
      .filter(([, t]) => t?.trim())
      .map(([titulo, texto]) => ({ titulo, texto }));
  }

  frag(texto: string) {
    return fragmentar(texto, this.contexto());
  }

  eur(v: number) {
    return formatearEuros(v);
  }
}
