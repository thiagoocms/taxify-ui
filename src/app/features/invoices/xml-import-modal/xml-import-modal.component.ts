import { Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { map, Observable } from 'rxjs';
import { CompanyDTO } from '../../../core/models/company.model';
import { FiscalXmlDownloadResultDTO, REJECTION_REASON_LABELS } from '../../../core/models/fiscal-xml.model';
import { CompanyService } from '../../../core/services/company.service';
import { FiscalXmlService } from '../../../core/services/fiscal-xml.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Modal } from '../../../shared/components/modal/modal';
import { formatDocument } from '../invoice-format';

function companySelected(control: AbstractControl): ValidationErrors | null {
  const value = control.value as CompanyDTO | string | null;
  return value && typeof value === 'object' && value.id ? null : { required: true };
}

/** Texto do motivo da recusa: o da lista de reserva; um code desconhecido aparece como veio. */
export function rejectionLabel(reason: string): string {
  return (REJECTION_REASON_LABELS as Record<string, string>)[reason] ?? reason;
}

export function rejectionsTitle(count: number): string {
  return count === 1 ? '1 arquivo recusado' : `${count} arquivos recusados`;
}

/**
 * Importação manual de XML (NF-e, NFC-e ou CT-e, solto ou em ZIP) das telas de NF-e e de CT-e. Os arquivos recusados
 * (`rejections`) aparecem com o motivo, sem derrubar o pacote. Avisa a tela (`imported`) para ela se atualizar.
 */
@Component({
  selector: 'app-xml-import-modal',
  standalone: true,
  imports: [ReactiveFormsModule, FaIconComponent, Button, InputComponent, LoaderComponent, Modal],
  templateUrl: './xml-import-modal.component.html',
  styleUrl: './xml-import-modal.component.scss',
})
export class XmlImportModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly companyService = inject(CompanyService);
  private readonly fiscalXml = inject(FiscalXmlService);
  private readonly destroyRef = inject(DestroyRef);

  readonly open = input(false);
  /** Empresa que a tela está vendo: já vem escolhida. */
  readonly company = input<CompanyDTO | null>(null);
  readonly closed = output<void>();
  /** Importou: a empresa e o resultado (a tela recarrega se for a empresa que ela mostra). */
  readonly imported = output<{ company: CompanyDTO; result: FiscalXmlDownloadResultDTO }>();

  readonly importing = signal(false);
  readonly result = signal<FiscalXmlDownloadResultDTO | null>(null);
  readonly file = signal<File | null>(null);

  readonly form = this.fb.group({ company: this.fb.control<CompanyDTO | null>(null, companySelected) });

  readonly rejectionLabel = rejectionLabel;
  readonly rejectionsTitle = rejectionsTitle;

  readonly searchCompanies = (term: string): Observable<CompanyDTO[]> =>
    this.companyService.getAll({ page: 0, size: 10 }, { search: term }).pipe(map((page) => page.content));

  readonly companyLabel = (company: CompanyDTO): string =>
    company.documentNumber ? `${company.name} - ${formatDocument(company.documentNumber)}` : company.name;

  constructor() {
    // Abriu: formulário limpo, com a empresa da tela.
    effect(() => {
      if (this.open()) {
        // Só o abrir reinicia: a empresa da tela muda durante a importação (a lista recarrega) sem limpar o resultado.
        untracked(() => {
          this.form.reset({ company: this.company() });
          this.file.set(null);
          this.result.set(null);
        });
      }
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file.set(input.files?.[0] ?? null);
  }

  importar(): void {
    const file = this.file();
    if (this.form.invalid || !file) {
      this.form.markAllAsTouched();
      return;
    }
    const company = this.form.getRawValue().company!;
    this.importing.set(true);
    this.fiscalXml
      .importarManual(company.id!, file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.importing.set(false);
          this.result.set(result);
          this.imported.emit({ company, result });
        },
        error: () => this.importing.set(false),
      });
  }
}
