import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Component } from '@angular/core';
import { App } from './app';

@Component({ template: '' })
class PaginaVacia {}

describe('App', () => {
  let app: App;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([{ path: '**', component: PaginaVacia }])],
    })
      // Sin la barra ni los avisos: dependen de Firebase y aquí solo se prueba el shell.
      .overrideComponent(App, { set: { imports: [], template: '' } })
      .compileComponents();

    app = TestBed.createComponent(App).componentInstance;
    router = TestBed.inject(Router);
  });

  it('muestra la barra de navegación en las pantallas internas', async () => {
    await router.navigateByUrl('/piscinas');
    expect(app.mostrarNavbar()).toBe(true);
  });

  it('oculta la barra en el login', async () => {
    await router.navigateByUrl('/login');
    expect(app.mostrarNavbar()).toBe(false);
  });

  it('oculta la barra en la página pública de una piscina', async () => {
    await router.navigateByUrl('/publica/piscinas/p-1');
    expect(app.mostrarNavbar()).toBe(false);
  });
});
