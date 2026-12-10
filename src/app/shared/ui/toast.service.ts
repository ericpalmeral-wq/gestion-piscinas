import { Injectable, signal } from '@angular/core';

export type TipoToast = 'ok' | 'error' | 'info' | 'aviso';

export interface Toast {
  id: number;
  tipo: TipoToast;
  mensaje: string;
  detalle?: string;
}

/** Avisos breves no bloqueantes. Sustituye a window.alert(). */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private siguienteId = 1;
  readonly toasts = signal<Toast[]>([]);

  ok(mensaje: string, detalle?: string): void {
    this.mostrar('ok', mensaje, detalle);
  }

  error(mensaje: string, detalle?: string): void {
    this.mostrar('error', mensaje, detalle, 7000);
  }

  info(mensaje: string, detalle?: string): void {
    this.mostrar('info', mensaje, detalle);
  }

  aviso(mensaje: string, detalle?: string): void {
    this.mostrar('aviso', mensaje, detalle, 6000);
  }

  cerrar(id: number): void {
    this.toasts.update((lista) => lista.filter((t) => t.id !== id));
  }

  private mostrar(tipo: TipoToast, mensaje: string, detalle?: string, duracion = 4000): void {
    const id = this.siguienteId++;
    this.toasts.update((lista) => [...lista.slice(-3), { id, tipo, mensaje, detalle }]);
    setTimeout(() => this.cerrar(id), duracion);
  }
}
