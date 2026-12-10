/**
 * Emuladores locales de Firebase. En la build normal está desactivado;
 * `ng serve --configuration emulador` lo sustituye por emulador.activo.ts.
 */
export const EMULADOR = {
  activo: false,
  projectId: 'demo-gestipool',
  host: '127.0.0.1',
  puertoAuth: 9099,
  puertoFirestore: 8080,
};
