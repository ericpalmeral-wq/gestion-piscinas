import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { LibrosService } from '../../services/libros.service';
import { PiscinasService } from '../../services/piscinas.service';
import { Libro } from '../../models/libro';
import { Piscina } from '../../models/piscina';
import { compararFechas, fechaRelativa, formatearFecha } from '../../utils/fechas';
import { IconComponent } from '../../shared/ui/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

interface FilaLibro {
  libro: Libro;
  piscina: Piscina | null;
  ultimoControl: string | null;
  incidenciasAbiertas: number;
}

@Component({
  selector: 'app-libros',
  standalone: true,
  imports: [RouterLink, IconComponent, PageHeaderComponent, EmptyStateComponent],
  template: `
    <div class="page">
      <app-page-header titulo="Libros de registro" subtitulo="Registro sanitario de cada piscina: controles, incidencias y tratamientos" />

      @if (error()) {
        <div class="notice notice-bad" role="alert">
          <app-icon name="aviso" [size]="18" /><span>{{ error() }}</span>
        </div>
      }

      <label class="input-group search">
        <app-icon name="buscar" [size]="18" />
        <span class="sr-only">Buscar libros</span>
        <input type="search" class="input" placeholder="Buscar por piscina o ubicación"
          [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />
      </label>

      @if (cargando()) {
        <div class="skeleton skeleton-block" style="height: 240px"></div>
      } @else if (filtradas().length === 0) {
        <div class="card">
          @if (filas().length === 0) {
            <app-empty-state icono="libro" titulo="Aún no hay libros"
              texto="El libro de una piscina se crea al abrirlo desde su ficha o al registrar el primer control." />
          } @else {
            <app-empty-state icono="buscar" titulo="Ningún libro coincide" texto="Prueba con otro texto." />
          }
        </div>
      } @else {
        <div class="table-wrap">
          <table class="table table-cards">
            <thead>
              <tr>
                <th scope="col">Piscina</th>
                <th scope="col" class="cell-num">Vasos</th>
                <th scope="col" class="cell-num">Controles</th>
                <th scope="col">Último control</th>
                <th scope="col">Incidencias</th>
                <th scope="col"><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              @for (f of filtradas(); track f.libro.id) {
                <tr>
                  <td class="cell-primary" data-label="Piscina">
                    <a class="lb-title" [routerLink]="['/libros', f.libro.piscinaId]">{{ f.piscina?.nombre || 'Piscina eliminada' }}</a>
                    <span class="lb-sub">{{ f.piscina?.ubicacion || f.libro.identificacionPiscina.tipoPiscina || '' }}</span>
                  </td>
                  <td class="cell-num tnum" data-label="Vasos">{{ f.libro.datosVasos.length }}</td>
                  <td class="cell-num tnum" data-label="Controles">{{ f.libro.controlesDiariosAgua.length }}</td>
                  <td data-label="Último control">
                    @if (f.ultimoControl) {
                      {{ fechaRelativa(f.ultimoControl) }} <span class="lb-sub lb-inline">{{ formatearFecha(f.ultimoControl) }}</span>
                    } @else {
                      <span class="muted">Sin controles</span>
                    }
                  </td>
                  <td data-label="Incidencias">
                    @if (f.incidenciasAbiertas) {
                      <span class="badge badge-warn">{{ f.incidenciasAbiertas }} {{ f.incidenciasAbiertas === 1 ? 'abierta' : 'abiertas' }}</span>
                    } @else {
                      <span class="muted">{{ f.libro.incidencias.length ? 'Todas resueltas' : 'Ninguna' }}</span>
                    }
                  </td>
                  <td class="cell-actions">
                    <a class="btn btn-sm" [routerLink]="['/libros', f.libro.piscinaId]">
                      Abrir <app-icon name="chevron-der" [size]="16" />
                    </a>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styles: `
    .lb-title { display: block; font-weight: var(--fw-semibold); color: var(--ink); text-decoration: none; }
    .lb-title:hover { color: var(--brand-strong); text-decoration: underline; text-underline-offset: 3px; }
    .lb-sub { display: block; font-size: var(--fs-sm); color: var(--ink-3); }
    .lb-inline { display: inline; margin-left: 4px; }
  `,
})
export class LibrosComponent implements OnInit {
  private librosService = inject(LibrosService);
  private piscinasService = inject(PiscinasService);

  readonly formatearFecha = formatearFecha;
  readonly fechaRelativa = fechaRelativa;

  filas = signal<FilaLibro[]>([]);
  cargando = signal(true);
  error = signal<string | null>(null);
  busqueda = signal('');

  filtradas = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    if (!q) return this.filas();
    return this.filas().filter(
      f => (f.piscina?.nombre ?? '').toLowerCase().includes(q) || (f.piscina?.ubicacion ?? '').toLowerCase().includes(q),
    );
  });

  ngOnInit(): void {
    forkJoin({
      piscinas: this.piscinasService.obtenerPiscinas(),
      libros: this.librosService.obtenerTodosLosLibros(),
    }).subscribe({
      next: ({ piscinas, libros }) => {
        const filas = libros.map((libro: Libro) => {
          const controles = [...(libro.controlesDiariosAgua ?? [])].sort((a, b) => compararFechas(b.fecha, a.fecha));
          return {
            libro,
            piscina: piscinas.find((p: Piscina) => p.id === libro.piscinaId) ?? null,
            ultimoControl: controles[0]?.fecha ?? null,
            incidenciasAbiertas: (libro.incidencias ?? []).filter(i => !i.fechaResolucion).length,
          } as FilaLibro;
        });
        this.filas.set(
          filas.sort((a, b) => (a.piscina?.nombre ?? '~').localeCompare(b.piscina?.nombre ?? '~', 'es')),
        );
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se pudieron cargar los libros.');
        this.cargando.set(false);
      },
    });
  }
}
