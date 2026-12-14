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
  /** Pasos que el técnico marca al registrar una limpieza. */
  checklistLimpieza: string[];
}

export const MAX_PASOS_LIMPIEZA = 40;
export const MAX_LONGITUD_PASO = 120;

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
  checklistLimpieza: [
    'Limpiar los cestillos de los skimmers',
    'Limpiar el prefiltro de la bomba',
    'Pasar el recogehojas por la superficie',
    'Cepillar paredes y línea de flotación',
    'Aspirar el fondo',
    'Contralavado y enjuague del filtro',
    'Medir y ajustar cloro y pH',
    'Limpiar el borde y la playa',
  ],
};

/** Quita pasos vacíos o repetidos y recorta los demás. */
export function limpiarChecklist(pasos: unknown): string[] {
  if (!Array.isArray(pasos)) return [];
  const vistos = new Set<string>();
  const resultado: string[] = [];
  for (const p of pasos) {
    if (typeof p !== 'string') continue;
    const texto = p.trim().slice(0, MAX_LONGITUD_PASO);
    const clave = texto.toLowerCase();
    if (!texto || vistos.has(clave)) continue;
    vistos.add(clave);
    resultado.push(texto);
  }
  return resultado.slice(0, MAX_PASOS_LIMPIEZA);
}

/** Completa con valores por defecto lo que falte en el documento guardado. */
export function normalizarAjustes(datos: Partial<Ajustes> | undefined | null): Ajustes {
  const d = datos ?? {};
  return {
    iva: typeof d.iva === 'number' ? d.iva : AJUSTES_POR_DEFECTO.iva,
    temporadaVerano: { ...AJUSTES_POR_DEFECTO.temporadaVerano, ...(d.temporadaVerano ?? {}) },
    empresa: { ...AJUSTES_POR_DEFECTO.empresa, ...(d.empresa ?? {}) },
    // Si nunca se ha guardado, la lista por defecto; si se guardó vacía, se respeta.
    checklistLimpieza: Array.isArray(d.checklistLimpieza)
      ? limpiarChecklist(d.checklistLimpieza)
      : [...AJUSTES_POR_DEFECTO.checklistLimpieza],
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
        catchError(() => {
          // No se guarda en caché: el siguiente intento vuelve a leer. Quien necesite
          // saber que falló (la pantalla de Ajustes) usa obtenerAjustesOError().
          this.cache$ = null;
          return of(normalizarAjustes(null));
        }),
        shareReplay(1),
      );
    }
    return this.cache$;
  }

  /** Como obtenerAjustes pero propaga el error, para no editar valores por defecto creyendo que son los reales. */
  obtenerAjustesOError(): Observable<Ajustes> {
    return from(getDoc(doc(this.firestore, DOC_PATH))).pipe(
      map((snap) => normalizarAjustes(snap.exists() ? (snap.data() as Partial<Ajustes>) : null)),
    );
  }

  async guardarAjustes(ajustes: Ajustes): Promise<void> {
    const docRef = doc(this.firestore, DOC_PATH);
    await setDoc(docRef, normalizarAjustes(ajustes), { merge: true });
    this.cache$ = null;
  }
}
