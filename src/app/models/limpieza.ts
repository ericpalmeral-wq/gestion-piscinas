/** Una limpieza registrada: piscinas/{piscinaId}/limpiezas/{id}. No se edita. */
export interface Limpieza {
  id?: string;
  /** Momento del registro, ISO. */
  fecha: string;
  /** Email de quien la registra. */
  tecnicoId: string;
  tecnicoNombre: string;
  /** Pasos de la lista que se hicieron. */
  hecho: string[];
  /** Pasos de la lista que se quedaron sin hacer. */
  sinHacer: string[];
}
