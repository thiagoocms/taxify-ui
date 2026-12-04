import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, computed, ElementRef, EventEmitter, HostListener, inject, Input, Output, signal, ViewChild, ViewContainerRef } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faBars, faBuilding, faChartLine, faUserGear, faXmark } from '@fortawesome/free-solid-svg-icons';
import { Button } from '../../components/button/button';
import { Modal } from '../../components/modal/modal';
import { AccountingFirmFormComponent } from '../../../features/accounting-firm/accounting-firm-form/accounting-firm-form.component';
import { AccountingFirmDTO } from '../../../core/models/accounting-firm.model';
import { AccountingFirmService } from '../../../core/services/accounting-firm.service';
import { AuthService } from '../../../core/services/auth.service';
import { WorkContextService } from '../../../core/services/work-context.service';
import { contextCompanyName, contextPeriodText, contextSummary } from '../../utils/work-context-display';
import { LoaderComponent } from '../../components/loader/loader';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [LoaderComponent, CommonModule, RouterLink, FaIconComponent, Button, Modal, AccountingFirmFormComponent],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
})
export class HeaderComponent implements AfterViewInit {
  private readonly accountingFirmService = inject(AccountingFirmService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  @Output() menuToggle = new EventEmitter<void>();
  /** Gaveta do menu aberta (`aria-expanded` do botão; só vale abaixo de 768 px). */
  @Input() menuOpen = false;
  @ViewChild('menuButton') private menuButton?: ElementRef<HTMLButtonElement>;
  /** Avisa o shell: ele move o foco para o conteúdo e anuncia "Contexto limpo" (CTX-RN-23). */
  @Output() contextCleared = new EventEmitter<void>();
  @ViewChild('contextButton') private contextButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('avatarButton') private avatarButton?: ElementRef<HTMLButtonElement>;
  /** Indicador do e-Fisco (saídas de PE), criado quando o pedaço dele chega. */
  @ViewChild('efiscoSlot', { read: ViewContainerRef }) private efiscoSlot?: ViewContainerRef;

  readonly menuIcon = faBars;
  readonly brandIcon = faChartLine;
  readonly accountIcon = faUserGear;
  readonly firmIcon = faBuilding;
  readonly contextIcon = faBuilding;
  readonly clearIcon = faXmark;

  readonly workContext = inject(WorkContextService);
  readonly contextPanelOpen = signal(false);
  readonly contextName = computed(() => contextCompanyName(this.workContext.workCompany()?.name));
  readonly periodText = computed(() => contextPeriodText(this.workContext.period()));
  /** "Empresa NOME, período outubro de 2026" - o que o leitor de tela lê e o `title` do nome inteiro. */
  readonly contextSummary = computed(() => contextSummary(this.workContext.workCompany()?.name, this.workContext.period()));
  readonly contextTitle = computed(() => this.workContext.workCompany()?.name ?? this.periodText());

  readonly userMenuOpen = signal(false);
  readonly firmDialogOpen = signal(false);
  readonly firmLoading = signal(false);
  readonly firm = signal<AccountingFirmDTO | null>(null);


  constructor(
    readonly authService: AuthService,
    private readonly router: Router,
  ) {
  }

  /** O slot só existe depois da 1ª renderização: criar o indicador antes disso o perdia em silêncio. */
  ngAfterViewInit(): void {
    import('../efisco-indicator/efisco-indicator.component').then((m) => {
      if (this.efiscoSlot && this.efiscoSlot.length === 0) this.efiscoSlot.createComponent(m.EfiscoIndicatorComponent);
    });
  }

  get userInitial(): string {
    return (this.authService.userName() ?? '?').charAt(0).toUpperCase();
  }

  toggleContextPanel(): void {
    this.contextPanelOpen.update((open) => !open);
  }

  closeContextPanel(returnFocus = false): void {
    if (!this.contextPanelOpen()) {
      return;
    }
    this.contextPanelOpen.set(false);
    if (returnFocus) {
      this.contextButton?.nativeElement.focus();
    }
  }

  /** "Limpar": apaga empresa e período; a tela aberta mantém os filtros dela (CTX-RN-20). */
  clearContext(): void {
    this.workContext.clear();
    this.contextPanelOpen.set(false);
    this.contextCleared.emit();
  }

  /** Devolve o foco ao botão do menu (a gaveta fechada pelo Esc). */
  focusMenuToggle(): void {
    this.menuButton?.nativeElement.focus();
  }

  toggleUserMenu(): void {
    this.userMenuOpen.update((open) => !open);
    if (this.userMenuOpen()) {
      // Foco no primeiro item, para seguir pelo teclado.
      setTimeout(() =>
        this.host.nativeElement.querySelector<HTMLElement>('.user-menu-panel a, .user-menu-panel button')?.focus(),
      );
    }
  }

  closeUserMenu(returnFocus = false): void {
    if (!this.userMenuOpen()) {
      return;
    }
    this.userMenuOpen.set(false);
    if (returnFocus) {
      this.avatarButton?.nativeElement.focus();
    }
  }

  /** Clique fora do menu, ou o foco saindo dele pelo Tab, fecha. */
  @HostListener('document:click', ['$event'])
  @HostListener('document:focusin', ['$event'])
  onDocumentEvent(event: Event): void {
    const context = this.host.nativeElement.querySelector('.work-context');
    if (this.contextPanelOpen() && context && !context.contains(event.target as Node)) {
      this.contextPanelOpen.set(false);
    }
    const menu = this.host.nativeElement.querySelector('.user-menu');
    if (this.userMenuOpen() && menu && !menu.contains(event.target as Node)) {
      this.userMenuOpen.set(false);
    }
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/auth/login']);
  }

  openFirmDialog(): void {
    this.closeUserMenu();
    this.firmDialogOpen.set(true);
    this.firmLoading.set(true);
    this.accountingFirmService.getAll({ page: 0, size: 1 }).subscribe({
      next: (page) => {
        this.firm.set(page.content[0] ?? { name: '' });
        this.firmLoading.set(false);
      },
      error: () => {
        this.firm.set({ name: '' });
        this.firmLoading.set(false);
      },
    });
  }

  closeFirmDialog(): void {
    this.firmDialogOpen.set(false);
  }

  onFirmSaved(firm: AccountingFirmDTO): void {
    this.firm.set(firm);
    this.accountingFirmService.setCurrent(firm);
    this.closeFirmDialog();
  }
}
