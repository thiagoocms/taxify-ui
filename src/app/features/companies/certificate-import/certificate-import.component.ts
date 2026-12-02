import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CertificateImportSettings } from '../../../core/models/certificate-import.model';
import { CertificateImportService } from '../../../core/services/certificate-import.service';
import { Button } from '../../../shared/components/button/button';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Page, PageButton } from '../../../shared/components/page/page';
import { CertificateImportHistoryComponent } from './certificate-import-history.component';
import { CertificateImportWizardComponent } from './certificate-import-wizard.component';

/** Tela `/cadastro/empresas/importar-certificados` (só ADMIN, só com a funcionalidade ligada). */
@Component({
  selector: 'app-certificate-import',
  standalone: true,
  imports: [Page, Button, LoaderComponent, CertificateImportWizardComponent, CertificateImportHistoryComponent],
  templateUrl: './certificate-import.component.html',
  styleUrl: './certificate-import.component.scss',
})
export class CertificateImportComponent implements OnInit {
  private readonly service = inject(CertificateImportService);
  private readonly router = inject(Router);

  readonly settings = signal<CertificateImportSettings | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly tab = signal<'new' | 'history'>('new');

  readonly pageButtons: PageButton[] = [
    { label: 'Voltar às empresas', icon: 'arrow-left', variant: 'outlined', severity: 'secondary', handler: () => this.router.navigate(['/cadastro/empresas']) },
  ];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.service.settings().subscribe({
      next: (settings) => {
        this.settings.set(settings);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }
}
