import { Component, signal, inject } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';
import { NavbarComponent } from './components/navbar/navbar.component';
import { CookieConsentComponent } from './components/cookie-consent/cookie-consent.component';
import { ToastsComponent } from './shared/ui/toasts.component';
import { ConfirmDialogComponent } from './shared/ui/confirm-dialog.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, NavbarComponent, CookieConsentComponent, ToastsComponent, ConfirmDialogComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  mostrarNavbar = signal(true);
  private router = inject(Router);

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e) => {
      const url = (e as NavigationEnd).urlAfterRedirects || (e as NavigationEnd).url;
      this.mostrarNavbar.set(!url.startsWith('/publica/') && !url.startsWith('/login'));
    });
  }
}
