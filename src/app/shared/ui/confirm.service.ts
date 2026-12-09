import { Injectable, signal } from '@angular/core';

export interface OpcionesConfirmacion {
  titulo: string;
  mensaje?: string;
  confirmar?: string;
  cancelar?: string;
  peligro?: boolean;
}

interface Peticion extends OpcionesConfirmacion {
  resolver: (valor: boolean) => void;
}

/** Diálogo de confirmación accesible. Sustituye a window.confirm(). */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly actual = signal<Peticion | null>(null);

  confirmar(opciones: OpcionesConfirmacion): Promise<boolean> {
    // Si había una pendiente, se cancela
    this.actual()?.resolver(false);
    return new Promise<boolean>((resolver) => {
      this.actual.set({ ...opciones, resolver });
    });
  }

  responder(valor: boolean): void {
    const peticion = this.actual();
    if (!peticion) return;
    this.actual.set(null);
    peticion.resolver(valor);
  }
}
