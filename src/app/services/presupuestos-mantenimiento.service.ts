import { Injectable, inject } from '@angular/core';
import {
  Firestore, addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, runTransaction, updateDoc, writeBatch,
} from '@angular/fire/firestore';
import { Observable, from, map } from 'rxjs';
import {
  PresupuestoMantenimiento, normalizarPresupuestoMantenimiento,
} from '../models/presupuesto-mantenimiento';
import { PlantillaMantenimiento, TEXTOS_VACIOS } from '../models/plantilla-mantenimiento';

const COL_PRESUPUESTOS = 'presupuestos-mantenimiento';
const COL_PLANTILLAS = 'plantillas-mantenimiento';
const COL_CONTADORES = 'contadores';
const OPCIONALES_PM = ['plantillaId', 'plantillaNombre', 'piscinaId', 'piscinaNombre', 'frecuenciaVerano', 'frecuenciaInvierno'];

/** Quita claves undefined (Firestore no las admite) de forma recursiva en objetos planos. */
function limpiar<T>(obj: T): T {
  if (Array.isArray(obj)) return obj.map(limpiar) as T;
  if (obj && typeof obj === 'object') {
    return Object.fromEntries(
      Object.entries(obj as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, limpiar(v)]),
    ) as T;
  }
  return obj;
}

const texto = (v: unknown): string => (typeof v === 'string' ? v : '');

function normalizarPlantilla(id: string, d: any): PlantillaMantenimiento {
  return {
    ...TEXTOS_VACIOS,
    id,
    nombre: texto(d?.nombre) || 'Sin nombre',
    predeterminada: d?.predeterminada === true,
    introduccion: texto(d?.introduccion),
    servicios: Array.isArray(d?.servicios) ? d.servicios.filter((s: unknown) => typeof s === 'string') : [],
    condiciones: texto(d?.condiciones),
    formaPago: texto(d?.formaPago),
    duracionContrato: texto(d?.duracionContrato),
    notas: texto(d?.notas),
    pie: texto(d?.pie),
    fechaCreacion: texto(d?.fechaCreacion) || undefined,
    fechaActualizacion: texto(d?.fechaActualizacion) || undefined,
  };
}

@Injectable({ providedIn: 'root' })
export class PresupuestosMantenimientoService {
  private firestore = inject(Firestore);

  // ---------- Presupuestos ----------

  obtenerPresupuestos(): Observable<PresupuestoMantenimiento[]> {
    return from(getDocs(collection(this.firestore, COL_PRESUPUESTOS))).pipe(
      map(s => s.docs.map(d => normalizarPresupuestoMantenimiento(d.id, d.data()))),
    );
  }

  obtenerPresupuesto(id: string): Observable<PresupuestoMantenimiento | null> {
    return from(getDoc(doc(this.firestore, COL_PRESUPUESTOS, id))).pipe(
      map(d => (d.exists() ? normalizarPresupuestoMantenimiento(d.id, d.data()) : null)),
    );
  }

  /** Mayor número ya usado en el año, para arrancar el contador si aún no existe. */
  private async mayorNumeroExistente(prefijo: string): Promise<number> {
    const snap = await getDocs(collection(this.firestore, COL_PRESUPUESTOS));
    return snap.docs
      .map(d => String(d.get('numero') ?? ''))
      .filter(n => n.startsWith(prefijo))
      .map(n => parseInt(n.slice(prefijo.length), 10))
      .filter(n => !isNaN(n))
      .reduce((a, b) => Math.max(a, b), 0);
  }

  /**
   * Crea el presupuesto con el siguiente número del año (PM-2026-001, PM-2026-002…).
   * El número sale de contadores/presupuestos-mantenimiento-AAAA, que se incrementa en la
   * misma transacción que crea el presupuesto: dos altas a la vez no pueden repetir número
   * y borrar el último no libera el suyo.
   */
  async crearPresupuesto(p: Omit<PresupuestoMantenimiento, 'id' | 'numero'>): Promise<PresupuestoMantenimiento> {
    const ahora = new Date().toISOString();
    const anio = new Date(p.fecha || ahora).getFullYear();
    const prefijo = `PM-${anio}-`;
    const refContador = doc(this.firestore, COL_CONTADORES, `presupuestos-mantenimiento-${anio}`);
    const refNuevo = doc(collection(this.firestore, COL_PRESUPUESTOS));
    // Solo hace falta si el contador del año aún no existe (presupuestos creados antes de tenerlo).
    const existentes = (await getDoc(refContador)).exists() ? 0 : await this.mayorNumeroExistente(prefijo);

    const datos = await runTransaction(this.firestore, async tx => {
      const contador = await tx.get(refContador);
      const ultimo = contador.exists() ? Number(contador.get('ultimo')) || 0 : existentes;
      const siguiente = ultimo + 1;
      const datos = limpiar({
        ...p, numero: prefijo + String(siguiente).padStart(3, '0'), fechaCreacion: ahora, fechaActualizacion: ahora,
      });
      tx.set(refContador, { ultimo: siguiente });
      tx.set(refNuevo, datos);
      return datos;
    });
    return { ...datos, id: refNuevo.id };
  }

  actualizarPresupuesto(id: string, cambios: Partial<PresupuestoMantenimiento>): Promise<void> {
    const { id: _id, numero: _n, fechaCreacion: _fc, ...resto } = cambios;
    const datos = limpiar({ ...resto, fechaActualizacion: new Date().toISOString() }) as Record<string, unknown>;
    // Un opcional que se ha quitado (p. ej. «sin piscina») se borra; si no, Firestore conservaría el valor anterior.
    for (const campo of OPCIONALES_PM) {
      if (campo in cambios && (cambios as Record<string, unknown>)[campo] === undefined) datos[campo] = deleteField();
    }
    return updateDoc(doc(this.firestore, COL_PRESUPUESTOS, id), datos);
  }

  eliminarPresupuesto(id: string): Promise<void> {
    return deleteDoc(doc(this.firestore, COL_PRESUPUESTOS, id));
  }

  /** Copia un presupuesto como borrador nuevo con fecha de hoy y número nuevo. */
  duplicarPresupuesto(p: PresupuestoMantenimiento): Promise<PresupuestoMantenimiento> {
    const { id: _id, numero: _n, fechaCreacion: _fc, fechaActualizacion: _fa, ...resto } = p;
    return this.crearPresupuesto({
      ...resto,
      estado: 'borrador',
      fecha: new Date().toISOString().slice(0, 10),
      textos: { ...p.textos, servicios: [...p.textos.servicios] },
    });
  }

  // ---------- Plantillas ----------

  obtenerPlantillas(): Observable<PlantillaMantenimiento[]> {
    return from(getDocs(collection(this.firestore, COL_PLANTILLAS))).pipe(
      map(s =>
        s.docs
          .map(d => normalizarPlantilla(d.id, d.data()))
          .sort((a, b) => Number(b.predeterminada) - Number(a.predeterminada) || a.nombre.localeCompare(b.nombre, 'es')),
      ),
    );
  }

  obtenerPlantilla(id: string): Observable<PlantillaMantenimiento | null> {
    return from(getDoc(doc(this.firestore, COL_PLANTILLAS, id))).pipe(
      map(d => (d.exists() ? normalizarPlantilla(d.id, d.data()) : null)),
    );
  }

  async crearPlantilla(p: Omit<PlantillaMantenimiento, 'id'>): Promise<string> {
    const ahora = new Date().toISOString();
    const { fechaCreacion: _fc, fechaActualizacion: _fa, ...resto } = p;
    const ref = await addDoc(
      collection(this.firestore, COL_PLANTILLAS),
      limpiar({ ...resto, fechaCreacion: ahora, fechaActualizacion: ahora }),
    );
    if (p.predeterminada) await this.marcarPredeterminada(ref.id);
    return ref.id;
  }

  async actualizarPlantilla(id: string, p: Partial<PlantillaMantenimiento>): Promise<void> {
    const { id: _id, fechaCreacion: _fc, ...resto } = p;
    await updateDoc(
      doc(this.firestore, COL_PLANTILLAS, id),
      limpiar({ ...resto, fechaActualizacion: new Date().toISOString() }) as Record<string, unknown>,
    );
    if (p.predeterminada) await this.marcarPredeterminada(id);
  }

  /** Deja una sola plantilla predeterminada. */
  async marcarPredeterminada(id: string): Promise<void> {
    const snap = await getDocs(collection(this.firestore, COL_PLANTILLAS));
    const batch = writeBatch(this.firestore);
    snap.docs.forEach(d => {
      const debe = d.id === id;
      if ((d.get('predeterminada') === true) !== debe) batch.update(d.ref, { predeterminada: debe });
    });
    await batch.commit();
  }

  eliminarPlantilla(id: string): Promise<void> {
    return deleteDoc(doc(this.firestore, COL_PLANTILLAS, id));
  }
}
