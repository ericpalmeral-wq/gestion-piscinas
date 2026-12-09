import { Injectable, inject } from '@angular/core';
import { Firestore, doc, getDoc, setDoc } from '@angular/fire/firestore';
import { from, Observable, of, shareReplay } from 'rxjs';
import { map, catchError } from 'rxjs/operators';

export interface DatosEmpresa {
  nombre: string;
  cif: string;
  direccion: string;
  telefono: string;
  email: string;
  web: string;
}

export interface TemporadaVerano {
  /** Mes de inicio del verano (1-12, inclusive) */
  mesInicio: number;
  /** Mes de fin del verano (1-12, inclusive) */
  mesFin: number;
}

export interface Ajustes {
  iva: number;
  temporadaVerano: TemporadaVerano;
  empresa: DatosEmpresa;
}

const DOC_PATH = 'configuracion/global';

export const AJUSTES_POR_DEFECTO: Ajustes = {
  iva: 21,
  temporadaVerano: { mesInicio: 5, mesFin: 9 },
  empresa: {
    nombre: 'EJL Piscinas',
    cif: '',
    direccion: '',
    telefono: '',
    email: 'ejlpiscinas@gmail.com',
    web: '',
  },
};

/** Completa con valores por defecto lo que falte en el documento guardado. */
export function normalizarAjustes(datos: Partial<Ajustes> | undefined | null): Ajustes {
  const d = datos ?? {};
  return {
    iva: typeof d.iva === 'number' ? d.iva : AJUSTES_POR_DEFECTO.iva,
    temporadaVerano: { ...AJUSTES_POR_DEFECTO.temporadaVerano, ...(d.temporadaVerano ?? {}) },
    empresa: { ...AJUSTES_POR_DEFECTO.empresa, ...(d.empresa ?? {}) },
  };
}

@Injectable({ providedIn: 'root' })
export class AjustesService {
  private firestore = inject(Firestore);
  private cache$: Observable<Ajustes> | null = null;

  obtenerAjustes(): Observable<Ajustes> {
    if (!this.cache$) {
      const docRef = doc(this.firestore, DOC_PATH);
      this.cache$ = from(getDoc(docRef)).pipe(
        map((snap) => normalizarAjustes(snap.exists() ? (snap.data() as Partial<Ajustes>) : null)),
        catchError(() => of(normalizarAjustes(null))),
        shareReplay(1),
      );
    }
    return this.cache$;
  }

  async guardarAjustes(ajustes: Ajustes): Promise<void> {
    const docRef = doc(this.firestore, DOC_PATH);
    await setDoc(docRef, normalizarAjustes(ajustes), { merge: true });
    this.cache$ = null;
  }
}
