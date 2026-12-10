import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDocs,
  updateDoc,
  writeBatch,
} from '@angular/fire/firestore';
import { Observable, from, map } from 'rxjs';
import { Componente, Intervencion, normalizarComponente } from '../models/componente';
import { diasDesde } from '../utils/fechas';

function sinUndefined<T extends Record<string, any>>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Componente con la revisión vencida o próxima, para avisos. */
export interface RevisionPendiente {
  componente: Componente;
  /** Días hasta la revisión; negativo si ya pasó. */
  dias: number;
}

@Injectable({ providedIn: 'root' })
export class ComponentesService {
  private firestore = inject(Firestore);

  private ruta(piscinaId: string) {
    return collection(this.firestore, 'piscinas', piscinaId, 'componentes');
  }

  private rutaIntervenciones(piscinaId: string, componenteId: string) {
    return collection(this.firestore, 'piscinas', piscinaId, 'componentes', componenteId, 'intervenciones');
  }

  obtenerComponentes(piscinaId: string): Observable<Componente[]> {
    return from(getDocs(this.ruta(piscinaId))).pipe(
      map(snap =>
        snap.docs
          .map(d => normalizarComponente(d.id, piscinaId, d.data()))
          .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
      ),
    );
  }

  async agregarComponente(c: Omit<Componente, 'id' | 'fechaCreacion' | 'fechaActualizacion'>): Promise<string> {
    const ahora = new Date().toISOString();
    const ref = await addDoc(
      this.ruta(c.piscinaId),
      sinUndefined({ ...c, fechaCreacion: ahora, fechaActualizacion: ahora }),
    );
    return ref.id;
  }

  async actualizarComponente(piscinaId: string, id: string, cambios: Partial<Componente>): Promise<void> {
    const { id: _id, ...resto } = cambios;
    await updateDoc(
      doc(this.firestore, 'piscinas', piscinaId, 'componentes', id),
      sinUndefined({ ...resto, fechaActualizacion: new Date().toISOString() }),
    );
  }

  /** Borra el componente y su historial de intervenciones. */
  async eliminarComponente(piscinaId: string, id: string): Promise<void> {
    const intervenciones = await getDocs(this.rutaIntervenciones(piscinaId, id));
    const lote = writeBatch(this.firestore);
    intervenciones.docs.forEach(d => lote.delete(d.ref));
    lote.delete(doc(this.firestore, 'piscinas', piscinaId, 'componentes', id));
    await lote.commit();
  }

  obtenerIntervenciones(piscinaId: string, componenteId: string): Observable<Intervencion[]> {
    return from(getDocs(this.rutaIntervenciones(piscinaId, componenteId))).pipe(
      map(snap =>
        snap.docs
          .map(d => {
            const x = d.data();
            return {
              id: d.id,
              fecha: x['fecha'] || '',
              tipo: x['tipo'] || 'revision',
              descripcion: x['descripcion'] || '',
              tecnicoId: x['tecnicoId'] || '',
              tecnicoNombre: x['tecnicoNombre'] || '',
              coste: typeof x['coste'] === 'number' ? x['coste'] : null,
              estadoResultante: x['estadoResultante'],
            } as Intervencion;
          })
          .sort((a, b) => b.fecha.localeCompare(a.fecha)),
      ),
    );
  }

  /**
   * Registra una intervención y actualiza el componente: estado resultante,
   * fecha de la última intervención y, si se indica, la próxima revisión.
   */
  async registrarIntervencion(
    piscinaId: string,
    componenteId: string,
    intervencion: Omit<Intervencion, 'id'>,
    proximaRevision?: string | null,
  ): Promise<void> {
    const lote = writeBatch(this.firestore);
    const nueva = doc(this.rutaIntervenciones(piscinaId, componenteId));
    lote.set(nueva, sinUndefined({ ...intervencion }));

    const cambios: Record<string, any> = {
      ultimaIntervencion: intervencion.fecha,
      fechaActualizacion: new Date().toISOString(),
    };
    if (intervencion.estadoResultante) cambios['estado'] = intervencion.estadoResultante;
    if (proximaRevision !== undefined) cambios['proximaRevision'] = proximaRevision || null;
    lote.update(doc(this.firestore, 'piscinas', piscinaId, 'componentes', componenteId), cambios);
    await lote.commit();
  }

  async eliminarIntervencion(piscinaId: string, componenteId: string, id: string): Promise<void> {
    await deleteDoc(doc(this.rutaIntervenciones(piscinaId, componenteId), id));
  }

  /**
   * Revisiones vencidas o que vencen en los próximos `dias` días, en todas las piscinas.
   * Se filtra en el cliente para no necesitar un índice de grupo de colecciones.
   */
  /**
   * Revisiones vencidas o próximas. Sin piscinaIds lee todos los componentes (solo personal
   * interno); con piscinaIds, solo los de esas piscinas (el técnico no puede leer los ajenos).
   */
  obtenerRevisionesPendientes(dias = 30, piscinaIds?: string[]): Observable<RevisionPendiente[]> {
    const lecturas = piscinaIds
      ? Promise.all(piscinaIds.map(id => getDocs(this.ruta(id)))).then(r => r.flatMap(s => s.docs))
      : getDocs(collectionGroup(this.firestore, 'componentes')).then(s => s.docs);
    return from(lecturas).pipe(
      map(docs => {
        return docs
          .map(d => normalizarComponente(d.id, d.ref.parent.parent?.id ?? '', d.data()))
          .filter(c => c.estado !== 'sustituido' && !!c.proximaRevision)
          .map(c => ({ componente: c, dias: -(diasDesde(c.proximaRevision) ?? 0) }))
          .filter(r => r.dias <= dias)
          .sort((a, b) => a.dias - b.dias);
      }),
    );
  }
}
