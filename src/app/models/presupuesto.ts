import { LineaPresupuesto } from './linea-presupuesto';

export interface Presupuesto {
  id?: string;
  piscinaId: string;
  fechaCreacion: string;
  descripcion: string;
  lineas: LineaPresupuesto[];
  estado: 'pendiente' | 'aceptado';
  iva?: number;
  /** Tarea creada al aceptarlo, para no duplicarla si se vuelve a aceptar. */
  tareaId?: string;
}
