import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PiscinasService } from '../../services/piscinas.service';
import { Piscina } from '../../models/piscina';
import { aFecha, fechaRelativa, formatearFecha } from '../../utils/fechas';
import { RANGO_CLORO, RANGO_PH, parametrosFueraDeRango } from '../../utils/piscina-estado';
import { GaugeComponent } from '../../shared/ui/gauge.component';
import { IconComponent } from '../../shared/ui/icon.component';

/** Página pública (QR): solo datos útiles para bañistas, sin notas internas. */
@Component({
  selector: 'app-piscina-publica',
  standalone: true,
  imports: [RouterLink, GaugeComponent, IconComponent],
  templateUrl: './piscina-publica.component.html',
  styleUrls: ['./piscina-publica.component.css'],
})
export class PiscinaPublicaComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private piscinasService = inject(PiscinasService);

  readonly RANGO_PH = RANGO_PH;
  readonly RANGO_CLORO = RANGO_CLORO;
  readonly formatearFecha = formatearFecha;
  readonly fechaRelativa = fechaRelativa;

  piscina = signal<Piscina | null>(null);
  cargando = signal(true);
  error = signal<string | null>(null);

  aguaCorrecta = computed(() => {
    const p = this.piscina();
    return !!p && !parametrosFueraDeRango(p);
  });

  /** Lecturas que faltan, para no anunciar «agua en buen estado» sin haber medido. */
  lecturasQueFaltan = computed(() => {
    const p = this.piscina();
    if (!p) return [];
    const falta = (v: unknown) => v === null || v === undefined;
    return [falta(p.pHAgua) && 'pH', falta(p.nivelCloro) && 'cloro'].filter((x): x is string => !!x);
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.error.set('Enlace no válido.');
      this.cargando.set(false);
      return;
    }
    this.piscinasService.obtenerPiscinaPublica(id).subscribe({
      next: (p: any) => {
        this.piscina.set({
          ...p,
          ultimaLimpieza: aFecha(p.ultimaLimpieza),
          estado: p.estado ?? 'abierta',
        });
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se ha podido cargar la información de esta piscina.');
        this.cargando.set(false);
      },
    });
  }
}
