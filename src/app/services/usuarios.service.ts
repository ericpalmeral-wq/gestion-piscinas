import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  collection,
  setDoc,
  getDocs,
  getDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  Query
} from '@angular/fire/firestore';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Usuario, UsuarioData } from '../models/usuario';

@Injectable({
  providedIn: 'root'
})
export class UsuariosService {
  private firestore = inject(Firestore);
  private usuariosCollection = collection(this.firestore, 'usuarios');

  // Cada ficha se guarda en usuarios/{email en minúsculas}: así las reglas de Firestore
  // saben el rol de quien ha iniciado sesión y las asignaciones (técnicos, cliente)
  // guardan emails que las reglas pueden comparar. El «uid» de la app es ese email.
  private normalizar(email: string): string {
    return (email || '').toLowerCase().trim();
  }

  /** Técnicos (cualquier usuario puede leerlos: las reglas solo dejan ver fichas de técnicos). */
  obtenerTecnicos(): Observable<Usuario[]> {
    return from(getDocs(query(this.usuariosCollection, where('rol', '==', 'tecnico')))).pipe(
      map(s => s.docs.map(d => ({ ...d.data(), uid: d.id } as Usuario))),
    );
  }

  obtenerUsuarios(): Observable<Usuario[]> {
    return from(getDocs(this.usuariosCollection)).pipe(
      map(snapshot => {
        return snapshot.docs.map(doc => ({
          ...doc.data(),
          uid: doc.id
        } as Usuario));
      })
    );
  }

  obtenerUsuarioPorId(uid: string): Observable<Usuario | null> {
    return from(getDoc(doc(this.firestore, 'usuarios', uid))).pipe(
      map(d => (d.exists() ? ({ ...d.data(), uid: d.id } as Usuario) : null)),
    );
  }

  obtenerUsuarioPorEmail(email: string): Observable<Usuario | null> {
    return this.obtenerUsuarioPorId(this.normalizar(email));
  }

  /** Crea la ficha en usuarios/{email}. Si ya existe, no la toca y devuelve su id. */
  async crearUsuario(usuario: Partial<Usuario>): Promise<string> {
    const email = this.normalizar(usuario.email || '');
    const ref = doc(this.firestore, 'usuarios', email);
    if ((await getDoc(ref)).exists()) return email;

    const usuarioData = new UsuarioData({ ...usuario, email });
    await setDoc(ref, {
      email,
      nombre: usuarioData.nombre,
      rol: usuarioData.rol,
      estado: usuarioData.estado,
      fechaCreacion: usuarioData.fechaCreacion,
    });
    return email;
  }

  actualizarUsuario(uid: string, cambios: Partial<Usuario>): Promise<void> {
    const docRef = doc(this.firestore, 'usuarios', uid);
    return updateDoc(docRef, { ...cambios });
  }

  asignarRol(uid: string, rol: string): Promise<void> {
    const docRef = doc(this.firestore, 'usuarios', uid);
    return updateDoc(docRef, { rol });
  }

  cambiarEstado(uid: string, estado: 'activo' | 'inactivo'): Promise<void> {
    const docRef = doc(this.firestore, 'usuarios', uid);
    return updateDoc(docRef, { estado });
  }

  eliminarUsuario(uid: string): Promise<void> {
    const docRef = doc(this.firestore, 'usuarios', uid);
    return deleteDoc(docRef);
  }
}
