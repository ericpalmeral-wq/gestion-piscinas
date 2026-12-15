import { Injectable, inject } from '@angular/core';
import { Firestore, collection, addDoc, getDocs, query, where, doc, deleteDoc, updateDoc, getDoc, writeBatch, deleteField } from '@angular/fire/firestore';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Recurrencia, Tarea } from '../models/tarea';
import { aFecha, hoyISO, sumarPeriodo } from '../utils/fechas';

const PERIODO: Record<Recurrencia, [number, 'dias' | 'meses']> = {
  diaria: [1, 'dias'],
  semanal: [7, 'dias'],
  quincenal: [14, 'dias'],
  mensual: [1, 'meses'],
  trimestral: [3, 'meses'],
  semestral: [6, 'meses'],
  anual: [12, 'meses'],
};

/**
 * Siguiente vencimiento a partir del anterior. Siempre cae después de hoy:
 * si se completa con retraso, salta los periodos que ya han pasado.
 */
export function siguienteVencimiento(anterior: string, recurrencia: Recurrencia, hoy = new Date()): string {
  const [cantidad, unidad] = PERIODO[recurrencia];
  const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const fecha = aFecha(anterior) ?? inicioHoy;
  let n = 1;
  let siguiente = sumarPeriodo(fecha, cantidad * n, unidad);
  // Se suma desde la fecha original (no encadenado) para que el día del mes no vaya derivando.
  while (siguiente <= inicioHoy) {
    n++;
    siguiente = sumarPeriodo(fecha, cantidad * n, unidad);
  }
  return hoyISO(siguiente);
}

/** Firestore no admite undefined: se quitan los campos sin valor. */
function sinIndefinidos<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}

@Injectable({ providedIn: 'root' })
export class TareasService {
  private firestore = inject(Firestore);
  private tareasCollection = collection(this.firestore, 'tareas');

  obtenerTodasLasTareas(): Observable<Tarea[]> {
    return from(getDocs(this.tareasCollection)).pipe(
      map(snapshot => snapshot.docs.map(doc => this.formatearTarea(doc)))
    );
  }

  obtenerTareasFacturadas(): Observable<Tarea[]> {
    const q = query(this.tareasCollection, where('estado', '==', 'facturado'));
    return from(getDocs(q)).pipe(
      map(snapshot => snapshot.docs.map(doc => this.formatearTarea(doc)))
    );
  }

  obtenerTarea(id: string): Observable<Tarea | null> {
    const docRef = doc(this.firestore, 'tareas', id);
    return from(getDoc(docRef)).pipe(
      map(docSnapshot => {
        if (!docSnapshot.exists()) {
          return null;
        }
        return this.formatearTarea(docSnapshot);
      })
    );
  }

  obtenerTareasPorPiscina(piscinaId: string): Observable<Tarea[]> {
    const q = query(this.tareasCollection, where('piscinaId', '==', piscinaId));
    return from(getDocs(q)).pipe(
      map(snapshot => snapshot.docs.map(doc => this.formatearTarea(doc)))
    );
  }

  /** Tareas asignadas a un técnico (por su email), de cualquier piscina. */
  obtenerTareasDeTecnico(tecnicoEmail: string): Observable<Tarea[]> {
    const q = query(this.tareasCollection, where('tecnicoId', '==', tecnicoEmail.toLowerCase().trim()));
    return from(getDocs(q)).pipe(
      map(snapshot => snapshot.docs.map(doc => this.formatearTarea(doc)))
    );
  }

  agregarTarea(tarea: Omit<Tarea, 'id'>): Promise<string> {
    const data = sinIndefinidos({
      ...tarea,
      fechaCreacion: tarea.fechaCreacion || new Date().toISOString(),
      estado: tarea.estado || 'pendiente',
      prioridad: tarea.prioridad || 'media'
    });
    return addDoc(this.tareasCollection, data).then(docRef => docRef.id);
  }

  actualizarTarea(id: string, tarea: Partial<Tarea>): Promise<void> {
    const docRef = doc(this.firestore, 'tareas', id);
    return updateDoc(docRef, sinIndefinidos(tarea));
  }

  /** Factura una tarea completada y apunta el día. */
  facturarTarea(id: string): Promise<void> {
    return updateDoc(doc(this.firestore, 'tareas', id), { estado: 'facturado', fechaFacturacion: hoyISO() });
  }

  /** Devuelve una tarea facturada por error a completada, sin fecha de facturación. */
  devolverTareaFacturada(id: string): Promise<void> {
    return updateDoc(doc(this.firestore, 'tareas', id), { estado: 'completada', fechaFacturacion: deleteField() });
  }

  /**
   * Marca la tarea como completada. Si se repite y aún no tiene la siguiente,
   * crea la próxima repetición en la misma escritura. Devuelve la nueva tarea, si la hay.
   */
  async completarTarea(tarea: Tarea, cambios: Partial<Tarea> = {}): Promise<Tarea | null> {
    if (!tarea.id) throw new Error('La tarea no tiene id');
    const actualizacion: Partial<Tarea> = { ...cambios, estado: 'completada' };
    const siguiente = this.crearSiguiente(tarea);
    const batch = writeBatch(this.firestore);
    let nueva: Tarea | null = null;
    if (siguiente) {
      const ref = doc(this.tareasCollection);
      batch.set(ref, sinIndefinidos(siguiente));
      actualizacion.siguienteId = ref.id;
      nueva = { ...siguiente, id: ref.id };
    }
    batch.update(doc(this.firestore, 'tareas', tarea.id), sinIndefinidos(actualizacion));
    await batch.commit();
    return nueva;
  }

  /** La próxima repetición de una tarea recurrente, o null si no toca crearla. */
  private crearSiguiente(tarea: Tarea): Omit<Tarea, 'id'> | null {
    if (!tarea.recurrencia || !PERIODO[tarea.recurrencia] || tarea.siguienteId) return null;
    return {
      piscinaId: tarea.piscinaId,
      piscinaNombre: tarea.piscinaNombre,
      descripcion: tarea.descripcion,
      estado: 'pendiente',
      prioridad: tarea.prioridad,
      fechaCreacion: new Date().toISOString(),
      fechaVencimiento: siguienteVencimiento(tarea.fechaVencimiento, tarea.recurrencia),
      responsable: tarea.responsable || undefined,
      tecnicoId: tarea.tecnicoId || undefined,
      recurrencia: tarea.recurrencia,
      // Las reglas lo usan para dejar al técnico asignado crear la repetición de su tarea.
      anteriorId: tarea.id,
    };
  }

  eliminarTarea(id: string): Promise<void> {
    const docRef = doc(this.firestore, 'tareas', id);
    return deleteDoc(docRef);
  }

  private formatearTarea(doc: any): Tarea {
    const data = doc.data();
    return {
      id: doc.id,
      piscinaId: data['piscinaId'],
      piscinaNombre: data['piscinaNombre'],
      descripcion: data['descripcion'],
      estado: data['estado'] || 'pendiente',
      prioridad: data['prioridad'] || 'media',
      fechaCreacion: data['fechaCreacion'],
      fechaVencimiento: data['fechaVencimiento'],
      responsable: data['responsable'],
      tecnicoId: data['tecnicoId'],
      recurrencia: data['recurrencia'] ?? null,
      siguienteId: data['siguienteId'],
      anteriorId: data['anteriorId'],
      resolucion: data['resolucion'],
      presupuestoId: data['presupuestoId'],
      fechaFacturacion: data['fechaFacturacion']
    } as Tarea;
  }
}
