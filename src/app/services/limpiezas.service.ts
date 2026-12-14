import { Injectable, inject } from '@angular/core';
import { Firestore, collection, doc, getDocs, limit, orderBy, query, writeBatch } from '@angular/fire/firestore';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Limpieza } from '../models/limpieza';

@Injectable({ providedIn: 'root' })
export class LimpiezasService {
  private firestore = inject(Firestore);

  private coleccion(piscinaId: string) {
    return collection(this.firestore, 'piscinas', piscinaId, 'limpiezas');
  }

  /** Últimas limpiezas registradas de una piscina, la más reciente primero. */
  obtenerUltimas(piscinaId: string, cuantas = 1): Observable<Limpieza[]> {
    const q = query(this.coleccion(piscinaId), orderBy('fecha', 'desc'), limit(cuantas));
    return from(getDocs(q)).pipe(map(s => s.docs.map(d => ({ ...(d.data() as Limpieza), id: d.id }))));
  }

  /**
   * Guarda la limpieza y pone la fecha de última limpieza en la piscina y en su copia pública
   * (página del QR), en una sola escritura.
   */
  async registrar(piscinaId: string, limpieza: Omit<Limpieza, 'id'>): Promise<Limpieza> {
    const batch = writeBatch(this.firestore);
    const ref = doc(this.coleccion(piscinaId));
    batch.set(ref, limpieza);
    batch.update(doc(this.firestore, 'piscinas', piscinaId), { ultimaLimpieza: limpieza.fecha });
    batch.set(doc(this.firestore, 'piscinas-publicas', piscinaId), { ultimaLimpieza: limpieza.fecha }, { merge: true });
    await batch.commit();
    return { ...limpieza, id: ref.id };
  }
}
