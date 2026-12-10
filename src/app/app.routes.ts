import { Routes } from '@angular/router';
import { LoginComponent } from './components/login/login.component';
import { HomeComponent } from './components/home/home.component';
import { ListaPiscinasComponent } from './components/lista-piscinas/lista-piscinas.component';
import { PiscinaDetalleComponent } from './components/piscina-detalle/piscina-detalle.component';
import { ListaUsuariosComponent } from './components/lista-usuarios/lista-usuarios.component';
import { InformesComponent } from './components/informes/informes.component';
import { PresupuestosComponent } from './components/presupuestos/presupuestos.component';
import { PresupuestoDetalleComponent } from './components/presupuesto-detalle/presupuesto-detalle.component';
import { PresupuestoMantenimientoDetalleComponent } from './components/presupuesto-mantenimiento-detalle/presupuesto-mantenimiento-detalle.component';
import { FormularioMantenimientoComponent } from './components/formulario-mantenimiento/formulario-mantenimiento.component';
import { InformeDetalleComponent } from './components/informe-detalle/informe-detalle.component';
import { TareasComponent } from './components/tareas/tareas.component';
import { TareaDetalleComponent } from './components/tarea-detalle/tarea-detalle.component';
import { ListaTareasFacturadasComponent } from './components/lista-tareas-facturadas/lista-tareas-facturadas.component';
import { LibrosComponent } from './components/libros/libros.component';
import { LibroDetalleComponent } from './components/libros/libro-detalle.component';
import { PiscinaPublicaComponent } from './components/piscina-publica/piscina-publica.component';
import { PerfilUsuarioComponent } from './components/perfil-usuario/perfil-usuario.component';
import { PoliticaCookiesComponent } from './components/politica-cookies/politica-cookies.component';
import { AjustesComponent } from './components/ajustes/ajustes.component';
import { requiereAutenticacion } from './guards/auth.guard';
import { requiereRol } from './guards/rol.guard';

export const routes: Routes = [
  {
    path: 'login',
    component: LoginComponent
  },
  // Página pública: accesible sin autenticación
  {
    path: 'publica/piscinas/:id',
    component: PiscinaPublicaComponent
  },
  // Inicio: accesible por todos los usuarios autenticados
  {
    path: '',
    component: HomeComponent,
    canActivate: [requiereAutenticacion]
  },
  // Perfil: accesible por todos los usuarios autenticados
  {
    path: 'perfil',
    component: PerfilUsuarioComponent,
    canActivate: [requiereAutenticacion]
  },
  // Detalle de piscina: accesible por todos los usuarios autenticados
  {
    path: 'piscinas/:id',
    component: PiscinaDetalleComponent,
    canActivate: [requiereAutenticacion]
  },
  // === Rutas solo para administrador ===
  {
    path: 'piscinas',
    component: ListaPiscinasComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador', 'gestor')]
  },
  {
    path: 'usuarios',
    component: ListaUsuariosComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador')]
  },
  {
    path: 'informes',
    component: InformesComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador', 'gestor')]
  },
  {
    path: 'informes/:id',
    component: InformeDetalleComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador', 'gestor')]
  },
  {
    path: 'presupuestos',
    component: PresupuestosComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador', 'gestor')]
  },
  {
    path: 'presupuestos/mantenimiento/:id',
    component: PresupuestoMantenimientoDetalleComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador', 'gestor')]
  },
  {
    path: 'presupuestos/plantillas/:id',
    component: FormularioMantenimientoComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador', 'gestor')]
  },
  {
    path: 'presupuestos/:id',
    component: PresupuestoDetalleComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador', 'gestor')]
  },
  {
    path: 'tareas',
    component: TareasComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador', 'gestor')]
  },
  {
    path: 'tareas-facturadas',
    component: ListaTareasFacturadasComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador', 'gestor')]
  },
  {
    path: 'tareas/:id',
    component: TareaDetalleComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador', 'gestor')]
  },
  {
    path: 'libros',
    component: LibrosComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador', 'gestor')]
  },
  {
    path: 'libros/:piscinaId',
    component: LibroDetalleComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador', 'gestor', 'tecnico', 'cliente')]
  },
  {
    path: 'ajustes',
    component: AjustesComponent,
    canActivate: [requiereAutenticacion, requiereRol('administrador')]
  },
  {
    path: 'politica-cookies',
    component: PoliticaCookiesComponent
  }
];
