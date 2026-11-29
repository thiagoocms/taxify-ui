import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { AuthService } from '../../core/services/auth.service';
import { Page } from '../../shared/components/page/page';
import { MenuContextService } from '../../shared/layout/sidebar/menu-context.service';
import { buildHomeSections } from './home-shortcuts';

/**
 * Início: os atalhos vêm do mesmo menu do menu lateral (grupos, itens, ordem, ícones e regras de visibilidade).
 */
@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterLink, FaIconComponent, Page],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent {
  private readonly authService = inject(AuthService);
  private readonly menuContext = inject(MenuContextService);

  readonly userName = this.authService.userName;

  readonly groups = computed(() => buildHomeSections(this.menuContext.menu()));
}
