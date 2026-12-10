import { Component, inject } from '@angular/core';
import { Location } from '@angular/common';
import { IconComponent } from '../../shared/ui/icon.component';

@Component({
  selector: 'app-politica-cookies',
  standalone: true,
  imports: [IconComponent],
  templateUrl: './politica-cookies.component.html',
  styleUrl: './politica-cookies.component.css'
})
export class PoliticaCookiesComponent {
  private location = inject(Location);

  volver(): void {
    this.location.back();
  }
}
