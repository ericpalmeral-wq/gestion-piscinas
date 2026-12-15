import { Injectable, inject } from '@angular/core';
import { Firestore, collection, getDocs, query, where, doc, deleteDoc, getDoc, writeBatch } from '@angular/fire/firestore';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Presupuesto } from '../models/presupuesto';
import { LineaPresupuesto } from '../models/linea-presupuesto';
import { Tarea } from '../models/tarea';
import { formatearEuros } from '../utils/piscina-estado';
import { hoyISO, sumarPeriodo } from '../utils/fechas';

/** Días que se dan para hacer el trabajo de un presupuesto recién aceptado. */
const DIAS_PARA_TAREA = 7;
/** Límite de la descripción de una tarea en las reglas. */
const MAX_DESCRIPCION_TAREA = 5000;

/** Descripción de la tarea: el concepto del presupuesto y sus líneas. */
export function descripcionTareaDePresupuesto(p: Pick<Presupuesto, 'descripcion' | 'lineas'>): string {
  const lineas = (p.lineas || [])
    .filter(l => (l.descripcion || '').trim())
    .map(l => `- ${(Number(l.cantidad) || 0).toLocaleString('es-ES')} × ${l.descripcion.trim()} (${formatearEuros(l.total)})`);
  const texto = [`Presupuesto aceptado: ${(p.descripcion || '').trim()}`, ...lineas].join('\n');
  return texto.length > MAX_DESCRIPCION_TAREA ? texto.slice(0, MAX_DESCRIPCION_TAREA - 1) + '…' : texto;
}

/** Firestore no admite undefined: se quitan los campos sin valor. */
function sinIndefinidos<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}

@Injectable({ providedIn: 'root' })
export class PresupuestosService {
  private firestore = inject(Firestore);
  private presupuestosCollection = collection(this.firestore, 'presupuestos');

  obtenerTodosLosPresupuestos(): Observable<Presupuesto[]> {
    return from(getDocs(this.presupuestosCollection)).pipe(
      map(snapshot => snapshot.docs.map(doc => this.formatearPresupuesto(doc)))
    );
  }

  obtenerPresupuesto(id: string): Observable<Presupuesto | null> {
    const docRef = doc(this.firestore, 'presupuestos', id);
    return from(getDoc(docRef)).pipe(
      map(docSnapshot => {
        if (!docSnapshot.exists()) {
          return null;
        }
        return this.formatearPresupuesto(docSnapshot);
      })
    );
  }

  obtenerPresupuestosPorPiscina(piscinaId: string): Observable<Presupuesto[]> {
    const q = query(this.presupuestosCollection, where('piscinaId', '==', piscinaId));
    return from(getDocs(q)).pipe(
      map(snapshot => snapshot.docs.map(doc => this.formatearPresupuesto(doc)))
    );
  }

  /** Crea el presupuesto; si nace aceptado, crea también su tarea en la misma escritura. */
  async agregarPresupuesto(presupuesto: Omit<Presupuesto, 'id'>): Promise<string> {
    const data: Omit<Presupuesto, 'id'> = {
      ...presupuesto,
      fechaCreacion: presupuesto.fechaCreacion || new Date().toISOString(),
      lineas: presupuesto.lineas || [],
      estado: presupuesto.estado || 'pendiente'
    };
    const ref = doc(this.presupuestosCollection);
    const batch = writeBatch(this.firestore);
    const final = { ...data };
    if (data.estado === 'aceptado') {
      final.tareaId = await this.anadirTarea(batch, ref.id, data);
    }
    batch.set(ref, sinIndefinidos(final));
    await batch.commit();
    return ref.id;
  }

  /**
   * Guarda los cambios. Si con ellos el presupuesto queda aceptado y aún no tenía tarea,
   * crea una tarea para su piscina con el detalle del presupuesto, en la misma escritura.
   * Devuelve el id de la tarea creada, o null si no se ha creado ninguna.
   */
  async actualizarPresupuesto(id: string, cambios: Partial<Presupuesto>): Promise<string | null> {
    const ref = doc(this.firestore, 'presupuestos', id);
    const batch = writeBatch(this.firestore);
    const actualizacion: Partial<Presupuesto> = { ...cambios };
    delete actualizacion.id;
    delete actualizacion.tareaId;
    if (cambios.estado === 'aceptado') {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const actual = this.formatearPresupuesto(snap);
        if (!actual.tareaId) {
          const final = { ...actual, ...actualizacion };
          actualizacion.tareaId = await this.anadirTarea(batch, id, final);
        }
      }
    }
    batch.update(ref, sinIndefinidos(actualizacion));
    await batch.commit();
    return actualizacion.tareaId ?? null;
  }

  /** Añade al batch la tarea de un presupuesto aceptado y devuelve su id. */
  private async anadirTarea(
    batch: ReturnType<typeof writeBatch>,
    presupuestoId: string,
    p: Pick<Presupuesto, 'piscinaId' | 'descripcion' | 'lineas'>,
  ): Promise<string> {
    const ref = doc(collection(this.firestore, 'tareas'));
    const tarea: Omit<Tarea, 'id'> = {
      piscinaId: p.piscinaId,
      piscinaNombre: await this.nombrePiscina(p.piscinaId),
      descripcion: descripcionTareaDePresupuesto(p),
      estado: 'pendiente',
      prioridad: 'media',
      fechaCreacion: new Date().toISOString(),
      fechaVencimiento: hoyISO(sumarPeriodo(new Date(), DIAS_PARA_TAREA, 'dias')),
      presupuestoId,
    };
    batch.set(ref, sinIndefinidos(tarea));
    return ref.id;
  }

  /** Nombre de la piscina para la tarea; si no se puede leer, la tarea va sin él. */
  private async nombrePiscina(piscinaId: string): Promise<string | undefined> {
    try {
      const snap = await getDoc(doc(this.firestore, 'piscinas', piscinaId));
      const nombre = snap.exists() ? snap.data()['nombre'] : undefined;
      return typeof nombre === 'string' ? nombre.slice(0, 200) : undefined;
    } catch {
      return undefined;
    }
  }

  eliminarPresupuesto(id: string): Promise<void> {
    const docRef = doc(this.firestore, 'presupuestos', id);
    return deleteDoc(docRef);
  }

  private formatearPresupuesto(doc: any): Presupuesto {
    const data = doc.data();
    return {
      id: doc.id,
      piscinaId: data['piscinaId'],
      fechaCreacion: data['fechaCreacion'],
      descripcion: data['descripcion'],
      lineas: data['lineas'] || [],
      estado: typeof data['estado'] === 'string' ? data['estado'] : 'pendiente',
      // Los presupuestos antiguos no guardaban IVA: se deja sin definir para no inventarlo.
      iva: typeof data['iva'] === 'number' ? data['iva'] : undefined,
      tareaId: typeof data['tareaId'] === 'string' ? data['tareaId'] : undefined
    } as Presupuesto;
  }

  /**
   * Agrega datos de prueba para testing
   */
  async agregarDatosPrueba(piscinasIds: string[]): Promise<void> {
    const presupuestosPrueba: Omit<Presupuesto, 'id'>[] = [
      {
        piscinaId: piscinasIds[0],
        fechaCreacion: new Date().toISOString(),
        descripcion: 'Mantenimiento trimestral Centro',
        lineas: [
          { descripcion: 'Limpieza profunda de filtros', cantidad: 1, precioUnitario: 250, total: 250 },
          { descripcion: 'Inspección de bombas', cantidad: 1, precioUnitario: 150, total: 150 },
          { descripcion: 'Balanceo químico', cantidad: 1, precioUnitario: 100, total: 100 }
        ],
        estado: 'aceptado'
      },
      {
        piscinaId: piscinasIds[1],
        fechaCreacion: new Date().toISOString(),
        descripcion: 'Revisión seguridad infantil',
        lineas: [
          { descripcion: 'Inspección regulaciones de seguridad', cantidad: 1, precioUnitario: 200, total: 200 },
          { descripcion: 'Reemplazo de señalización', cantidad: 6, precioUnitario: 25, total: 150 }
        ],
        estado: 'pendiente'
      },
      {
        piscinaId: piscinasIds[2],
        fechaCreacion: new Date().toISOString(),
        descripcion: 'Certificación olímpica anual',
        lineas: [
          { descripcion: 'Certificación de estándares FINA', cantidad: 1, precioUnitario: 500, total: 500 },
          { descripcion: 'Calibración de equipos de medición', cantidad: 1, precioUnitario: 300, total: 300 }
        ],
        estado: 'aceptado'
      },
      {
        piscinaId: piscinasIds[3],
        fechaCreacion: new Date().toISOString(),
        descripcion: 'Mantenimiento resort mensual',
        lineas: [
          { descripcion: 'Limpieza y desinfección', cantidad: 4, precioUnitario: 100, total: 400 },
          { descripcion: 'Reembrazo de productos químicos', cantidad: 1, precioUnitario: 200, total: 200 },
          { descripcion: 'Verificación de sistemas automáticos', cantidad: 1, precioUnitario: 150, total: 150 }
        ],
        estado: 'aceptado'
      },
      {
        piscinaId: piscinasIds[4],
        fechaCreacion: new Date().toISOString(),
        descripcion: 'Reparación urgente filtración',
        lineas: [
          { descripcion: 'Reparación de válvulas de filtración', cantidad: 2, precioUnitario: 180, total: 360 },
          { descripcion: 'Reemplazo de mangueras', cantidad: 3, precioUnitario: 50, total: 150 }
        ],
        estado: 'pendiente'
      },
      {
        piscinaId: piscinasIds[5],
        fechaCreacion: new Date().toISOString(),
        descripcion: 'Mantenimiento sistema termal',
        lineas: [
          { descripcion: 'Inspección calentador termal', cantidad: 1, precioUnitario: 400, total: 400 },
          { descripcion: 'Limpieza de circuitos de agua caliente', cantidad: 1, precioUnitario: 250, total: 250 }
        ],
        estado: 'aceptado'
      },
      {
        piscinaId: piscinasIds[6],
        fechaCreacion: new Date().toISOString(),
        descripcion: 'Actualizaciones para educación',
        lineas: [
          { descripcion: 'Instalación sistemas de enseñanza', cantidad: 1, precioUnitario: 600, total: 600 },
          { descripcion: 'Equipo de salvamento y primeros auxilios', cantidad: 1, precioUnitario: 350, total: 350 }
        ],
        estado: 'pendiente'
      },
      {
        piscinaId: piscinasIds[7],
        fechaCreacion: new Date().toISOString(),
        descripcion: 'Reformas piscina residencial',
        lineas: [
          { descripcion: 'Repintado de líneas de carril', cantidad: 60, precioUnitario: 5, total: 300 },
          { descripcion: 'Reemplazo de juntas', cantidad: 1, precioUnitario: 200, total: 200 }
        ],
        estado: 'aceptado'
      },
      {
        piscinaId: piscinasIds[8],
        fechaCreacion: new Date().toISOString(),
        descripcion: 'Equipo terapéutico especializado',
        lineas: [
          { descripcion: 'Jets de masaje hidroterapia', cantidad: 4, precioUnitario: 150, total: 600 },
          { descripcion: 'Sistema de escalones ajustables', cantidad: 1, precioUnitario: 800, total: 800 }
        ],
        estado: 'pendiente'
      },
      {
        piscinaId: piscinasIds[9],
        fechaCreacion: new Date().toISOString(),
        descripcion: 'Mantenimiento parque acuático',
        lineas: [
          { descripcion: 'Inspección toboganes y estructuras', cantidad: 1, precioUnitario: 500, total: 500 },
          { descripcion: 'Reprogramación de sistema de recirculación', cantidad: 1, precioUnitario: 400, total: 400 },
          { descripcion: 'Mantenimiento de sistema de seguridad', cantidad: 1, precioUnitario: 300, total: 300 }
        ],
        estado: 'aceptado'
      }
    ];

    for (const presupuesto of presupuestosPrueba) {
      await this.agregarPresupuesto(presupuesto);
    }
  }
}
