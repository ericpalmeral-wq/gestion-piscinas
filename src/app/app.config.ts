import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideFirebaseApp, initializeApp } from '@angular/fire/app';
import { provideAuth, getAuth, connectAuthEmulator } from '@angular/fire/auth';
import { provideFirestore, getFirestore, connectFirestoreEmulator } from '@angular/fire/firestore';
// import { provideAppCheck, initializeAppCheck, ReCaptchaV3Provider } from '@angular/fire/app-check';

import { routes } from './app.routes';
import { firebaseConfig } from '../environments/firebase.config';
import { EMULADOR } from '../environments/emulador';

// Con los emuladores se usa un proyecto «demo-»: nunca toca datos reales en la nube.
const configuracion = EMULADOR.activo
  ? { ...firebaseConfig, projectId: EMULADOR.projectId, apiKey: 'demo-key', authDomain: `${EMULADOR.projectId}.firebaseapp.com` }
  : firebaseConfig;
// import { initializeAppCheck, provideAppCheck, ReCaptchaV3Provider } from '@angular/fire/app-check';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: LOCALE_ID, useValue: 'es' },
    provideRouter(routes),
    provideFirebaseApp(() => initializeApp(configuracion)),
    provideAuth(() => {
      const auth = getAuth();
      if (EMULADOR.activo) connectAuthEmulator(auth, `http://${EMULADOR.host}:${EMULADOR.puertoAuth}`, { disableWarnings: true });
      return auth;
    }),
    provideFirestore(() => {
      const db = getFirestore();
      if (EMULADOR.activo) connectFirestoreEmulator(db, EMULADOR.host, EMULADOR.puertoFirestore);
      return db;
    }),

    // App Check desactivado para desarrollo local
    // provideAppCheck(() => {
    //   const app = initializeApp(firebaseConfig);
    //   return initializeAppCheck(app, {
    //     provider: new ReCaptchaV3Provider('6LeEIIQsAAAAANX_LYhDrPIJXlR-0vhMgZoP5ojw'),
    //     isTokenAutoRefreshEnabled: true
    //   });
    // })
  ]
};
