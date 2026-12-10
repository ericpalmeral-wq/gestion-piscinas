/**
 * Sustituye a emulador.ts con `ng serve --configuration emulador`:
 * la app usa Auth y Firestore de los emuladores locales (npm run emuladores).
 */
export const EMULADOR = {
  activo: true,
  projectId: 'demo-gestipool',
  host: '127.0.0.1',
  puertoAuth: 9099,
  puertoFirestore: 8080,
};
