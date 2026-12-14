import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AjustesService, Ajustes, MAX_LONGITUD_PASO, MAX_PASOS_LIMPIEZA, limpiarChecklist, normalizarAjustes } from '../../services/ajustes.service';
import { IconComponent } from '../../shared/ui/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { ToastService } from '../../shared/ui/toast.service';
import { OPCIONES_MESES, descripcionTemporada, temporadaActual } from '../../utils/temporada';

@Component({
  selector: 'app-ajustes',
  standalone: true,
  imports: [FormsModule, IconComponent, PageHeaderComponent],
  templateUrl: './ajustes.component.html',
  styleUrls: ['./ajustes.component.css'],
})
export class AjustesComponent implements OnInit {
  private ajustesService = inject(AjustesService);
  private toast = inject(ToastService);

  protected readonly MESES = OPCIONES_MESES;
  protected readonly MAX_PASOS = MAX_PASOS_LIMPIEZA;
  protected readonly MAX_LONGITUD_PASO = MAX_LONGITUD_PASO;

  cargando = signal(true);
  guardando = signal(false);
  error = signal<string | null>(null);

  form: Ajustes = normalizarAjustes(null);

  ngOnInit(): void {
    this.ajustesService.obtenerAjustesOError().subscribe({
      next: (a) => {
        this.form = structuredClone(a);
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se pudieron cargar los ajustes guardados. Se muestran los valores por defecto: revisa antes de guardar.');
        this.cargando.set(false);
      },
    });
  }

  resumenTemporada(): string {
    const v = this.form.temporadaVerano;
    return `${descripcionTemporada(v)}. Hoy es temporada de ${temporadaActual(v)}.`;
  }

  esVerano(mes: number): boolean {
    const { mesInicio, mesFin } = this.form.temporadaVerano;
    return mesInicio <= mesFin ? mes >= mesInicio && mes <= mesFin : mes >= mesInicio || mes <= mesFin;
  }

  // ---------- Lista de limpieza ----------
  agregarPaso(): void {
    if (this.form.checklistLimpieza.length >= MAX_PASOS_LIMPIEZA) return;
    this.form.checklistLimpieza.push('');
    const i = this.form.checklistLimpieza.length - 1;
    setTimeout(() => document.getElementById(`aj-paso-${i}`)?.focus());
  }

  moverPaso(i: number, delta: -1 | 1): void {
    const l = this.form.checklistLimpieza;
    const j = i + delta;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
  }

  quitarPaso(i: number): void {
    this.form.checklistLimpieza.splice(i, 1);
  }

  async guardar(): Promise<void> {
    const ivaCrudo = this.form.iva as unknown;
    const iva = Number(ivaCrudo);
    if (ivaCrudo === null || ivaCrudo === '' || isNaN(iva) || iva < 0 || iva > 100) {
      this.error.set('El IVA debe ser un número entre 0 y 100.');
      return;
    }

    this.guardando.set(true);
    this.error.set(null);
    try {
      await this.ajustesService.guardarAjustes({
        ...this.form,
        iva,
        temporadaVerano: {
          mesInicio: Number(this.form.temporadaVerano.mesInicio),
          mesFin: Number(this.form.temporadaVerano.mesFin),
        },
        checklistLimpieza: limpiarChecklist(this.form.checklistLimpieza),
      });
      this.form.checklistLimpieza = limpiarChecklist(this.form.checklistLimpieza);
      this.toast.ok('Ajustes guardados');
    } catch {
      this.error.set('No se pudieron guardar los ajustes. Comprueba los permisos de Firestore.');
    } finally {
      this.guardando.set(false);
    }
  }
}
