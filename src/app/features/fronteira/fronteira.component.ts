import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ToastrService } from 'ngx-toastr';
import { map, Observable, Subscription } from 'rxjs';
import { CompanyDTO } from '../../core/models/company.model';
import {
  APLICA_EM_LABELS,
  FormulaCheckDTO,
  FronteiraAjuste,
  FronteiraAplicaEm,
  FRONTEIRA_FLAG_HINTS,
  FRONTEIRA_FLAG_LABELS,
  FronteiraFlag,
  FronteiraItemCalcDTO,
  FronteiraLineDTO,
  FronteiraNoteCalcDTO,
  FronteiraReportDTO,
  FronteiraResultado,
  FronteiraRuleDTO,
  FronteiraRuleItemsDTO,
  FronteiraRuleInput,
  FronteiraRuleKind,
  FronteiraUnchargedDTO,
  RESULTADO_HINTS,
  RESULTADO_LABELS,
  RULE_KIND_LABELS,
} from '../../core/models/fronteira.model';
import { AuthService } from '../../core/services/auth.service';
import { FirmAccessService } from '../../core/services/firm-access.service';
import { CompanyService } from '../../core/services/company.service';
import { WorkContextService } from '../../core/services/work-context.service';
import { ContextNoticeComponent } from '../../shared/components/context-notice/context-notice.component';
import { FronteiraService } from '../../core/services/fronteira.service';
import { Button } from '../../shared/components/button/button';
import { Pagination } from '../../shared/components/pagination/pagination';
import { ChipsInput } from '../../shared/components/chips-input/chips-input';
import { InputComponent, SelectOption } from '../../shared/components/input/input';
import { Modal } from '../../shared/components/modal/modal';
import { Page, PageButton } from '../../shared/components/page/page';
import { Table, TableColumn, TableConfig } from '../../shared/components/table/table';
import { formatDocument } from '../../shared/utils/document-mask';
import { formatCurrency } from '../../shared/utils/format';
import { replaceListParamsInUrl } from '../../shared/utils/cfop-url';
import {
  UF_LIST,
  UF_MAX_ITEMS,
  normalizeUf,
  parseUfsParam,
  ruleUfDuplicateMessage,
  ruleUfLimitMessage,
  ufDuplicateMessage,
  ufLimitMessage,
  ufsToParam,
  validateUf,
} from '../../shared/utils/uf';
import {
  CFOP_MAX_ITEMS,
  cfopsToParam,
  cfopDuplicateMessage,
  cfopLimitMessage,
  normalizeCfop,
  parseCfopsParam,
  validateCfop,
} from '../../shared/utils/cfop';
import { CFOP_RECTIFIED_BADGE, cfopCountRectifiedTitle, cfopSwapsTitle, cfopSwapTitle, itemEntryNote, itemHeaderCfop, noteCfopText, itemCfopPath, ruleItemsHeadline, ruleItemsTotalPages, touchesRuleCriteria, cfopBandTitle, ruleCfopDuplicateMessage, ruleCfopLabel, ruleCfopLimitMessage, ruleCfopTitle, ruleScopeTitle, ruleUfLabel, monthUfs, ufSuggestions, selectionBandTitle, selectionText, scopeLines, scopeUncharged, withoutXmlMessage } from './fronteira-cfop';
import { FormulaEditorComponent, formulaIssues } from './formula-editor/formula-editor.component';
import { monthLabel } from '../assessment/assessment-format';
import { AjusteModalComponent, AjusteTarget } from './ajuste-modal/ajuste-modal.component';
import { ajusteSelo, ajustesResumoText, ajustesTotais, calculoMudouText, canAdjustItem, canAdjustNote, itemCalculado, noteCalculado, noteSelo, noteSeloTitle, ajusteTooltip } from './fronteira-ajuste';
import { downloadBlob } from '../../shared/utils/download-blob';

type LineFilter = FronteiraResultado | FronteiraFlag | null;

interface RuleForm extends FronteiraRuleInput {
  id?: string | null;
  global: boolean;
}

interface CalcView {
  title: string;
  calc: FronteiraNoteCalcDTO;
  cnpjFornecedor?: string | null;
  charged?: number | null;
  /** O registro da nota no extrato: com ele dá para buscar a memória de cálculo do e-Fisco. */
  registro?: string | null;
  /** A nota do relatório: o ajuste de ICMS precisa dela. */
  documentId?: string | null;
  cancelada?: boolean;
  /** true = linha do extrato; false = entrada sem cobrança (para reabrir a memória depois de ajustar). */
  fromLine?: boolean;
}

/** Uma etapa da comparação e-Fisco × Taxify de um item. */
interface CompareRow {
  etapa: string;
  efisco: string;
  taxify: string;
  difere: boolean;
}

const STANDARD_FORMULAS: Record<string, string> = {
  ST: 'partida * (1 + mva_ajustada) * interna - credito',
  CARGA_LIQUIDA: 'partida * percentual',
  SEM_ENCERRAMENTO: 'partida * interna - credito',
  USO_CONSUMO: 'partida * interna - credito',
  MERCADORIA: 'partida * (1 + agregacao) * interna - credito',
};

/**
 * Fronteira PE: o extrato do ICMS antecipado que o e-Fisco cobra (importado à mão, em PDF), nota a nota
 * ao lado do cálculo do Taxify — pela tabela de ICMS (alíquotas, ST, percentual do Simples) ou pela
 * fórmula própria que a contadora registrar, que passa a valer para as próximas notas.
 */
import { MonthNavComponent } from '../../shared/components/month-nav/month-nav.component';
import { EfiscoService, FirmCertificateDTO } from '../../core/services/efisco.service';
import { EfiscoMemoryDTO, EfiscoMemoryItemDTO } from '../../core/models/fronteira.model';
import { LoaderComponent } from '../../shared/components/loader/loader';
import { DisplayDatePipe } from '../../shared/pipes/display-date.pipe';
@Component({
  selector: 'app-fronteira',
  standalone: true,
  imports: [DisplayDatePipe, LoaderComponent, CommonModule, FormsModule, ReactiveFormsModule, FaIconComponent, Button, InputComponent, Modal, Page, Table, FormulaEditorComponent, MonthNavComponent, ChipsInput, ContextNoticeComponent, Pagination, AjusteModalComponent],
  templateUrl: './fronteira.component.html',
  styleUrl: './fronteira.component.scss',
})
export class FronteiraComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly companyService = inject(CompanyService);
  private readonly workContext = inject(WorkContextService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fronteiraService = inject(FronteiraService);
  private readonly efisco = inject(EfiscoService);
  private readonly toastr = inject(ToastrService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);

  private readonly noteCell = viewChild.required<TemplateRef<unknown>>('noteCell');
  private readonly chargedCell = viewChild.required<TemplateRef<unknown>>('chargedCell');
  private readonly calcCell = viewChild.required<TemplateRef<unknown>>('calcCell');
  private readonly resultCell = viewChild.required<TemplateRef<unknown>>('resultCell');
  private readonly actionsCell = viewChild.required<TemplateRef<unknown>>('actionsCell');
  private readonly unchargedNoteCell = viewChild.required<TemplateRef<unknown>>('unchargedNoteCell');
  private readonly unchargedValueCell = viewChild.required<TemplateRef<unknown>>('unchargedValueCell');
  private readonly unchargedCalcCell = viewChild.required<TemplateRef<unknown>>('unchargedCalcCell');
  private readonly unchargedActionsCell = viewChild.required<TemplateRef<unknown>>('unchargedActionsCell');
  private readonly ruleKindCell = viewChild.required<TemplateRef<unknown>>('ruleKindCell');
  private readonly ruleScopeCell = viewChild.required<TemplateRef<unknown>>('ruleScopeCell');
  private readonly ruleValueCell = viewChild.required<TemplateRef<unknown>>('ruleValueCell');
  private readonly ruleStatusCell = viewChild.required<TemplateRef<unknown>>('ruleStatusCell');
  private readonly ruleActionsCell = viewChild.required<TemplateRef<unknown>>('ruleActionsCell');

  readonly canImport = this.auth.can('INVOICES_AUDIT');
  readonly canWriteRules = this.auth.can('INVOICES_AUDIT');
  readonly canManageRules = this.auth.can('FISCAL_RULES_MANAGE');
  /** A tabela geral vale para todos os escritórios: só a CS Hub altera (o backend recusa os demais). */
  private readonly firmAccess = inject(FirmAccessService);
  /** Regras gerais (todas as empresas): só o admin da plataforma (fonte: GET /firm-access). */
  readonly canManageGlobalRules = computed(() => this.canManageRules && this.firmAccess.platformAdmin());
  /** Ajustar ICMS: quem edita regra da empresa e o escritório não está em somente leitura (os botões somem). */
  readonly canAdjust = computed(() => this.canWriteRules && !this.firmAccess.readOnly());
  readonly form = this.fb.group({
    company: this.fb.control<CompanyDTO | null>(null),
    cfops: this.fb.nonNullable.control<string[]>([]),
    ufs: this.fb.nonNullable.control<string[]>([]),
  });

  // Regras do campo de CFOP (chips): 4 dígitos, sem repetir, até 20.
  protected readonly cfopMax = CFOP_MAX_ITEMS;
  protected readonly normalizeCfop = normalizeCfop;
  protected readonly validateCfop = validateCfop;
  protected readonly cfopDuplicateMessage = cfopDuplicateMessage;
  protected readonly cfopLimitMessage = cfopLimitMessage;
  protected readonly cfopBandTitle = cfopBandTitle;
  protected readonly selectionBandTitle = selectionBandTitle;
  protected readonly selectionText = selectionText;
  protected readonly ruleScopeTitle = ruleScopeTitle;
  // Filtro por UF do fornecedor: as 27 siglas, sem repetir.
  protected readonly ufMax = UF_MAX_ITEMS;
  protected readonly normalizeUf = normalizeUf;
  protected readonly validateUf = validateUf;
  protected readonly ufDuplicateMessage = ufDuplicateMessage;
  protected readonly ufLimitMessage = ufLimitMessage;
  protected readonly ruleUfDuplicateMessage = ruleUfDuplicateMessage;
  protected readonly ruleUfLimitMessage = ruleUfLimitMessage;
  protected readonly allUfOptions = ufSuggestions([], UF_LIST);
  protected readonly ruleCfopDuplicateMessage = ruleCfopDuplicateMessage;
  protected readonly ruleCfopLimitMessage = ruleCfopLimitMessage;
  protected readonly ruleCfopTitle = ruleCfopTitle;
  protected readonly itemCfopPath = itemCfopPath;
  protected readonly rectifiedBadge = CFOP_RECTIFIED_BADGE;
  protected readonly cfopCountRectifiedTitle = cfopCountRectifiedTitle;
  protected readonly cfopSwapsTitle = cfopSwapsTitle;
  protected readonly cfopSwapTitle = cfopSwapTitle;
  protected readonly itemEntryNote = itemEntryNote;
  protected readonly itemHeaderCfop = itemHeaderCfop;
  protected readonly noteCfopText = noteCfopText;
  protected readonly ruleItemsHeadline = ruleItemsHeadline;
  protected readonly ruleItemsTotalPages = ruleItemsTotalPages;
  protected readonly noteSelo = noteSelo;
  protected readonly noteSeloTitle = noteSeloTitle;
  protected readonly ajusteSelo = ajusteSelo;
  protected readonly ajusteTooltip = ajusteTooltip;
  protected readonly calculoMudouText = calculoMudouText;
  protected readonly canAdjustNote = canAdjustNote;
  protected readonly canAdjustItem = canAdjustItem;
  protected readonly itemCalculado = itemCalculado;
  protected readonly noteCalculado = noteCalculado;

  // "Ver itens que a regra pega": roda só no clique; mudar um critério depois marca o resultado como desatualizado.
  /** "Onde vale" aberta à força (erro de CFOP precisa aparecer), além de quando a regra já tem critérios. */
  readonly filtersOpen = signal(false);
  private readonly ruleCfops = viewChild<ChipsInput>('ruleCfops');
  private readonly ruleUfs = viewChild<ChipsInput>('ruleUfs');
  readonly ruleItems = signal<FronteiraRuleItemsDTO | null>(null);
  readonly ruleItemsLoading = signal(false);
  readonly ruleItemsError = signal(false);
  readonly ruleItemsStale = signal(false);
  protected readonly withoutXmlMessage = withoutXmlMessage;
  private reportSub?: Subscription;
  private ruleItemsSub?: Subscription;
  readonly companyId = signal<string | null>(null);
  readonly report = signal<FronteiraReportDTO | null>(null);
  /** Aviso de que o mês do contexto não vale aqui (sem extrato ou período que cruza meses, CTX-RN-15 e 17). */
  readonly contextNotice = signal<string | null>(null);
  /** A próxima resposta de `load(null)` (empresa recém-aberta) aplica o mês do contexto. */
  private applyContextMonth = false;
  readonly loading = signal(false);
  readonly filter = signal<LineFilter>(null);
  readonly view = signal<'conferencia' | 'regras'>('conferencia');

  readonly importOpen = signal(false);
  readonly importing = signal(false);
  readonly importFile = signal<File | null>(null);

  /** "Pedido de revisão": o rascunho em texto (para colar no e-Fisco) e o PDF. */
  readonly revisionOpen = signal(false);
  readonly revisionText = signal<string | null>(null);
  readonly revisionLoading = signal(false);
  /** Notas cobradas acima do cálculo do Taxify: o que entra no pedido de revisão. */
  readonly revisionLines = computed(() =>
    (this.report()?.lines ?? []).filter((line) => line.resultado === 'COBROU_A_MAIS' && (line.diferenca ?? 0) > 0));
  readonly revisionTotal = computed(() => this.revisionLines().reduce((sum, line) => sum + (line.diferenca ?? 0), 0));
  readonly revisionUnchecked = computed(() => this.revisionLines().filter((line) => !line.conferido).length);

  readonly rules = signal<FronteiraRuleDTO[]>([]);
  readonly ruleForm = signal<RuleForm | null>(null);
  readonly savingRule = signal(false);
  readonly formulaMessage = signal<{ ok: boolean; text: string } | null>(null);
  readonly variables = signal<Record<string, string>>({});
  /** O último "Testar fórmula": resultado e os valores usados. */
  readonly formulaCheck = signal<FormulaCheckDTO | null>(null);
  /** Quando a regra vem de um item ("Usar fórmula própria"): os valores dele, para testar a fórmula na nota de verdade. */
  readonly formulaContext = signal<{ label: string; values: Record<string, number> } | null>(null);
  readonly calcView = signal<CalcView | null>(null);
  /** O alvo do modal "Ajustar ICMS" (null = fechado) e a nota cuja memória reabre depois de salvar. */
  readonly ajusteTarget = signal<AjusteTarget | null>(null);
  private reopenCalcFor: { documentId: string; fromLine: boolean } | null = null;
  /** O card "Ajustes manuais" do resumo (null sem ajuste no mês). */
  readonly ajustesResumo = computed(() => {
    const totais = ajustesTotais(this.report()?.ajustes);
    return totais ? { totais, text: ajustesResumoText(totais) } : null;
  });
  /** O certificado do contador (Integrações): sem ele, nada de "Sincronizar com e-Fisco". */
  readonly efiscoCertificate = signal<FirmCertificateDTO | null>(null);
  readonly syncing = signal(false);
  /** A memória do e-Fisco da nota aberta em "Ver cálculo". */
  readonly efiscoMemory = signal<EfiscoMemoryDTO | null>(null);
  readonly efiscoMemoryLoading = signal(false);
  /** Uma fórmula com nome que não existe (ou parêntese aberto, ou que o servidor recusou) não é salva. */
  readonly formulaOk = computed(() => {
    const form = this.ruleForm();
    if (form?.kind !== 'FORMULA') {
      return true;
    }
    const names = Object.keys(this.variables());
    return !formulaIssues(form.formula, names).length && this.formulaMessage()?.ok !== false;
  });

  readonly flagLabels = FRONTEIRA_FLAG_LABELS;
  readonly resultLabels = RESULTADO_LABELS;
  readonly resultHints = RESULTADO_HINTS;
  readonly kindLabels = RULE_KIND_LABELS;
  readonly kinds: FronteiraRuleKind[] = ['ALIQUOTA_INTERNA', 'AGREGACAO', 'ST_MVA', 'SIMPLES_PERCENTUAL', 'FORMULA'];
  readonly aplicaEmOptions: FronteiraAplicaEm[] = ['SEM_ENCERRAMENTO', 'MERCADORIA', 'ST', 'CARGA_LIQUIDA', 'USO_CONSUMO'];
  readonly aplicaEmLabels = APLICA_EM_LABELS;
  readonly aplicaEmSelect: SelectOption[] = [
    { value: '', label: 'Qualquer cálculo' },
    ...this.aplicaEmOptions.map((value) => ({ value, label: APLICA_EM_LABELS[value] })),
  ];
  readonly regiaoOptions: SelectOption[] = [
    { value: '', label: 'Qualquer origem' },
    { value: 'SUL_SUDESTE', label: 'Sul / Sudeste' },
    { value: 'DEMAIS', label: 'Norte, Nordeste e Centro-Oeste' },
  ];
  readonly fornecedorOptions: SelectOption[] = [
    { value: '', label: 'Qualquer fornecedor' },
    { value: 'true', label: 'Só do Simples Nacional' },
    { value: 'false', label: 'Só fora do Simples' },
  ];
  /** Os extratos já importados, para trocar de mês direto. */
  readonly periodOptions = computed<SelectOption[]>(() =>
    (this.report()?.periodos ?? []).map((p) => ({
      value: p.periodo,
      label: `Extrato de ${monthLabel(p.periodo)} · ${formatCurrency(p.icmsDevido)}`,
    })),
  );
  readonly quickResults: FronteiraResultado[] = ['COBROU_A_MAIS', 'COBROU_A_MENOS', 'NAO_CALCULOU', 'SEM_REGRA', 'PENDENTE', 'CONFERE'];
  readonly quickFlags: FronteiraFlag[] = ['SEM_XML', 'SO_RESUMO', 'NOTA_CANCELADA', 'VALOR_DIFERENTE', 'DIVERGENCIA_FISCAL', 'FORA_DA_TAXA'];
  readonly tableConfig: TableConfig = { headerVisible: true, actions: [] };

  protected readonly monthLabel = monthLabel;
  protected readonly formatCurrency = formatCurrency;
  protected readonly formatDocument = formatDocument;

  /** CFOPs do filtro, na ordem em que foram adicionados. */
  readonly cfops = signal<string[]>([]);
  /** UFs do filtro do topo, na ordem em que foram adicionadas. */
  readonly ufs = signal<string[]>([]);
  /** Sugestões do filtro de UF: as presentes no mês primeiro. */
  readonly ufOptions = computed(() => ufSuggestions(monthUfs(this.report()), UF_LIST));
  /** Bloco do recorte por CFOP e/ou UF (null sem filtro). */
  readonly cfopFilter = computed(() => this.report()?.cfopFilter ?? null);
  /** Linhas do extrato dentro do recorte de CFOP; os filtros rápidos e os contadores partem daqui. */
  readonly scopedLines = computed(() => scopeLines(this.report()?.lines ?? [], this.cfopFilter()));
  /** Entradas sem cobrança dentro do recorte de CFOP. */
  readonly scopedUncharged = computed(() => scopeUncharged(this.report()?.semCobranca ?? [], this.cfopFilter()));

  readonly filtered = computed(() => {
    const lines = this.scopedLines();
    const filter = this.filter();
    if (!filter) {
      return lines;
    }
    return lines.filter((line) => line.resultado === filter || line.flags.includes(filter as FronteiraFlag));
  });

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Nota', cellTemplate: this.noteCell() },
    { name: 'Cobrado no e-Fisco', cellTemplate: this.chargedCell(), headerClass: 'justify-content-end', width: '160px' },
    { name: 'Cálculo do Taxify', cellTemplate: this.calcCell(), headerClass: 'justify-content-end', width: '170px' },
    { name: 'Resultado', cellTemplate: this.resultCell(), width: '230px' },
    { name: '', cellTemplate: this.actionsCell(), width: '56px' },
  ]);

  readonly unchargedColumns = computed<TableColumn[]>(() => [
    { name: 'Nota', cellTemplate: this.unchargedNoteCell() },
    { name: 'Valor', cellTemplate: this.unchargedValueCell(), headerClass: 'justify-content-end', width: '140px' },
    { name: 'Prévia do ICMS', cellTemplate: this.unchargedCalcCell(), headerClass: 'justify-content-end', width: '170px' },
    { name: '', cellTemplate: this.unchargedActionsCell(), width: '56px' },
  ]);

  readonly ruleColumns = computed<TableColumn[]>(() => [
    { name: 'Tipo', cellTemplate: this.ruleKindCell(), width: '230px' },
    { name: 'Vale para', cellTemplate: this.ruleScopeCell() },
    { name: 'Valor', cellTemplate: this.ruleValueCell(), width: '280px' },
    { name: 'Situação', cellTemplate: this.ruleStatusCell(), width: '170px' },
    { name: '', cellTemplate: this.ruleActionsCell(), width: '170px' },
  ]);

  readonly pageButtons = computed<PageButton[]>(() => [
    {
      id: 'fronteira-rule',
      label: 'Nova regra',
      icon: 'plus',
      variant: 'outlined',
      isShow: this.view() === 'regras' && (this.companyId() ? this.canWriteRules || this.canManageRules : this.canManageGlobalRules()),
      write: true, handler: () => this.newRule(),
    },
    {
      id: 'fronteira-report-pdf',
      label: 'Relatório PDF',
      icon: 'file-pdf',
      variant: 'outlined',
      isShow: this.view() === 'conferencia' && !!this.report()?.extract,
      handler: () => this.downloadReport('pdf'),
    },
    {
      id: 'fronteira-report-csv',
      label: 'Exportar CSV',
      icon: 'download',
      variant: 'outlined',
      isShow: this.view() === 'conferencia' && !!this.report()?.extract,
      handler: () => this.downloadReport('csv'),
    },
    {
      id: 'fronteira-revision-request',
      label: 'Pedido de revisão',
      icon: 'file-signature',
      variant: 'outlined',
      isShow: this.view() === 'conferencia' && !!this.report()?.extract && this.revisionLines().length > 0,
      handler: () => this.openRevision(),
    },
    {
      id: 'fronteira-efisco-sync',
      label: this.syncing() ? 'Buscando no e-Fisco...' : 'Sincronizar com e-Fisco',
      icon: 'cloud-arrow-down',
      variant: 'outlined',
      isDisabled: this.syncing(),
      isShow: this.view() === 'conferencia' && !!this.companyId() && this.canImport && !!this.efiscoCertificate()?.present,
      write: true, handler: () => this.syncWithEfisco(),
    },
    {
      id: 'fronteira-import',
      label: 'Importar extrato do e-Fisco',
      icon: 'upload',
      isShow: this.view() === 'conferencia' && !!this.companyId() && this.canImport,
      write: true, handler: () => this.openImport(),
    },
  ]);

  readonly searchCompanies = (term: string): Observable<CompanyDTO[]> =>
    // só empresas de Pernambuco: o Fronteira é o ICMS antecipado de PE
    this.companyService.getAll({ page: 0, size: 10 }, { search: term, uf: 'PE' }).pipe(map((page) => page.content));

  readonly companyLabel = (company: CompanyDTO): string =>
    company.documentNumber ? `${company.name} - ${formatDocument(company.documentNumber)}` : company.name;

  ngOnInit(): void {
    // CF-RN-33: valor inválido ou repetido na URL some em silêncio e a URL é reescrita só com o que ficou.
    const fromUrl = parseCfopsParam(this.route.snapshot.queryParamMap.get('cfops'));
    this.form.controls.cfops.setValue(fromUrl, { emitEvent: false });
    this.cfops.set(fromUrl);
    const ufsFromUrl = parseUfsParam(this.route.snapshot.queryParamMap.get('ufs'));
    this.form.controls.ufs.setValue(ufsFromUrl, { emitEvent: false });
    this.ufs.set(ufsFromUrl);
    this.syncFiltersToUrl(true);
    // Adicionar/remover chip é uma ação discreta: recarrega na hora, sem debounce (CF-RN-31).
    this.form.controls.cfops.valueChanges.subscribe((cfops) => {
      this.cfops.set(cfops);
      this.syncFiltersToUrl();
      if (this.companyId()) {
        this.load(this.report()?.periodo ?? null);
      }
    });
    this.form.controls.ufs.valueChanges.subscribe((ufs) => {
      this.ufs.set(ufs);
      this.syncFiltersToUrl();
      if (this.companyId()) {
        this.load(this.report()?.periodo ?? null);
      }
    });
    this.efisco.certificate().subscribe({ next: (c) => this.efiscoCertificate.set(c), error: () => this.efiscoCertificate.set(null) });
    this.form.controls.company.valueChanges.subscribe((company) => {
      const id = company && typeof company === 'object' && company.id ? company.id : null;
      if (id && id !== this.companyId()) {
        this.companyId.set(id);
        this.report.set(null);
        this.filter.set(null);
        this.contextNotice.set(null);
        this.applyContextMonth = true;
        this.load(null);
        if (this.view() === 'regras') {
          this.loadRules();
        }
      }
    });
    // Só traz a empresa em uso se ela for de PE (ou sem UF no cadastro).
    this.workContext.bind(this.form.controls.company, this.destroyRef, (company) => !company.uf || company.uf.toUpperCase() === "PE");
  }

  /** Escreve `cfops` e `ufs` na URL sem criar entrada no histórico, preservando os outros parâmetros (CF-RN-30/31). */
  private syncFiltersToUrl(onOpen = false): void {
    replaceListParamsInUrl(this.router, this.route, () => ({ cfops: cfopsToParam(this.cfops()), ufs: ufsToParam(this.ufs()) }), this.destroyRef, onOpen);
  }

  // ---------------------------------------------------------------- conferência

  load(periodo: string | null, afterLoad?: (report: FronteiraReportDTO) => void): void {
    const companyId = this.companyId();
    if (!companyId) {
      return;
    }
    this.loading.set(true);
    // Uma resposta atrasada de um filtro anterior não pode sobrescrever a atual.
    this.reportSub?.unsubscribe();
    this.reportSub = this.fronteiraService.report(companyId, periodo, this.cfops(), this.ufs()).subscribe({
      next: (report) => {
        this.report.set(report);
        this.loading.set(false);
        afterLoad?.(report);
        if (this.applyContextMonth && periodo === null) {
          this.applyContextMonth = false;
          this.showContextMonth(report);
        }
      },
      error: () => this.loading.set(false),
    });
  }

  /**
   * O extrato abre no último importado; se o contexto pede um mês que tem extrato, carrega esse. Sem extrato do mês,
   * ou período que não converte em um mês, fica no último com o aviso. O contexto não muda (CTX-RN-17).
   */
  private showContextMonth(report: FronteiraReportDTO): void {
    if (!report.periodo) {
      return;
    }
    const { month, notice } = this.workContext.monthFor(report.periodo);
    this.contextNotice.set(notice);
    if (notice || month === report.periodo) {
      return;
    }
    if (report.periodos.some((p) => p.periodo === month)) {
      this.load(month);
    } else {
      this.contextNotice.set(`Sem extrato de ${monthLabel(month)} para esta empresa. Mostrando ${monthLabel(report.periodo)}.`);
    }
  }

  /** "Relatório PDF" / "Exportar CSV": o relatório do mês para guardar e mandar ao cliente. */
  downloadReport(kind: 'pdf' | 'csv'): void {
    const companyId = this.companyId();
    const periodo = this.report()?.periodo;
    if (!companyId || !periodo) {
      return;
    }
    this.fronteiraService.reportFile(companyId, periodo, kind)
      .subscribe((blob) => downloadBlob(blob, `fronteira-${periodo}.${kind}`));
  }

  /** "Pedido de revisão": abre o rascunho (texto para colar no e-Fisco) com as notas cobradas a mais. */
  openRevision(): void {
    const companyId = this.companyId();
    const periodo = this.report()?.periodo;
    if (!companyId || !periodo) {
      return;
    }
    this.revisionOpen.set(true);
    this.revisionText.set(null);
    this.revisionLoading.set(true);
    this.fronteiraService.revisionRequestText(companyId, periodo).subscribe({
      next: (text) => {
        this.revisionText.set(text);
        this.revisionLoading.set(false);
      },
      error: () => {
        this.revisionLoading.set(false);
        this.revisionOpen.set(false);
      },
    });
  }

  downloadRevisionPdf(): void {
    const companyId = this.companyId();
    const periodo = this.report()?.periodo;
    if (!companyId || !periodo) {
      return;
    }
    this.fronteiraService.revisionRequestPdf(companyId, periodo)
      .subscribe((blob) => downloadBlob(blob, `pedido-revisao-fronteira-${periodo}.pdf`));
  }

  copyRevisionText(): void {
    const text = this.revisionText();
    if (!text) {
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => this.toastr.success('Texto do pedido copiado - cole no formulário do e-Fisco.', 'Pedido de revisão'),
      () => this.toastr.warning('Não foi possível copiar. Selecione o texto e copie com Ctrl+C.', 'Pedido de revisão'),
    );
  }

  /** "Ver PDF": o extrato guardado, numa aba nova. */
  openExtractPdf(): void {
    const companyId = this.companyId();
    const periodo = this.report()?.periodo;
    if (!companyId || !periodo) {
      return;
    }
    // a aba abre já no clique (o navegador bloqueia janela aberta depois de uma resposta)
    const tab = window.open('', '_blank');
    this.fronteiraService.extractPdf(companyId, periodo).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        if (tab) {
          tab.location.href = url;
        } else {
          window.open(url, '_blank');
        }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: () => tab?.close(),
    });
  }

  /** O botão "Sincronizar com e-Fisco": a empresa e o mês da tela, agora - a rotina agendada faz o mesmo sozinha. */
  syncWithEfisco(): void {
    const companyId = this.companyId();
    if (!companyId || this.syncing()) {
      return;
    }
    const periodo = this.report()?.periodo ?? null;
    this.syncing.set(true);
    this.fronteiraService.syncWithEfisco(companyId, periodo).subscribe({
      next: ({ sync, report }) => {
        this.syncing.set(false);
        this.report.set(report);
        // O sync devolve o relatório sem o recorte: com CFOP ou UF no filtro, busca de novo já recortado.
        if (this.cfops().length || this.ufs().length) {
          this.load(report.periodo);
        }
        this.efisco.certificate().subscribe((c) => this.efiscoCertificate.set(c));
        const company = sync.companies[0];
        if (company?.status === 'IMPORTADO') {
          this.toastr.success(`${company.detail} (${monthLabel(company.period)})`, 'e-Fisco');
        } else if (company?.status === 'SEM_MUDANCA') {
          this.toastr.info('O extrato no e-Fisco é o mesmo já importado - nada mudou.', 'e-Fisco');
        } else if (company?.status === 'SEM_EXTRATO') {
          this.toastr.info(company.detail ?? 'O e-Fisco não tem extrato para o período.', 'e-Fisco');
        } else if (sync.status === 'OK') {
          this.toastr.success(sync.detail ?? 'Sincronizado.', 'e-Fisco');
        } else {
          this.toastr.warning(company?.detail ?? sync.detail ?? 'Não foi possível sincronizar.', 'e-Fisco');
        }
      },
      error: () => this.syncing.set(false),
    });
  }

  /** "OK" → "tudo importado"... - a linha da última sincronização. */
  efiscoStatusLabel(status?: string | null): string {
    switch (status) {
      case 'OK': return 'tudo certo';
      case 'PARCIAL': return 'parte das empresas com problema';
      case 'BLOQUEADO': return 'o e-Fisco recusou o acesso';
      case 'ERRO': return 'falhou';
      default: return status ?? '';
    }
  }

  selectPeriod(periodo: string): void {
    if (periodo) {
      this.contextNotice.set(null);
      this.workContext.rememberPeriod({ kind: 'month', month: periodo });
      this.filter.set(null);
      this.load(periodo);
    }
  }

  toggleFilter(filter: LineFilter): void {
    this.filter.set(this.filter() === filter ? null : filter);
  }

  resultCount(result: FronteiraResultado): number {
    return this.scopedLines().filter((line) => line.resultado === result).length;
  }

  flagCount(flag: FronteiraFlag): number {
    return this.scopedLines().filter((line) => line.flags.includes(flag)).length;
  }

  resultClass(result: string): string {
    switch (result) {
      case 'CONFERE':
        return 'ok';
      case 'COBROU_A_MAIS':
        return 'danger';
      case 'COBROU_A_MENOS':
      case 'NAO_CALCULOU':
        return 'warn';
      case 'SEM_REGRA':
      case 'PENDENTE':
        return 'info';
      default:
        return '';
    }
  }

  resultLabel(result: string): string {
    return RESULTADO_LABELS[result as FronteiraResultado] ?? result;
  }

  resultHint(result: string): string {
    return RESULTADO_HINTS[result as FronteiraResultado] ?? '';
  }

  flagLabel(flag: string): string {
    return FRONTEIRA_FLAG_LABELS[flag as FronteiraFlag] ?? flag;
  }

  flagHint(flag: string): string {
    return FRONTEIRA_FLAG_HINTS[flag as FronteiraFlag] ?? '';
  }

  /** "5,50%" */
  formatRate(value?: number | null): string {
    return value == null ? '—' : `${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  }

  openNote(documentId?: string | null): void {
    if (documentId) {
      this.router.navigate(['/notas-fiscais', documentId]);
    }
  }

  lineTitle(line: FronteiraLineDTO): string {
    return line.nota?.emitenteNome || formatDocument(line.cnpjEmitente);
  }

  unchargedTitle(row: FronteiraUnchargedDTO): string {
    return row.emitenteNome || formatDocument(row.emitenteCnpj ?? '');
  }

  showCalc(line: FronteiraLineDTO): void {
    if (line.calculo) {
      this.calcView.set({ title: `NF ${line.numeroNota} · ${this.lineTitle(line)}`, calc: line.calculo,
        cnpjFornecedor: line.cnpjEmitente, charged: line.icmsDevido, registro: line.registro,
        documentId: line.nota?.documentId, cancelada: line.nota?.cancelada, fromLine: true });
      this.loadEfiscoMemory(line.registro);
    }
  }

  showUnchargedCalc(row: FronteiraUnchargedDTO): void {
    if (row.calculo) {
      this.calcView.set({ title: `NF ${row.numero ?? ''} · ${this.unchargedTitle(row)}`, calc: row.calculo,
        cnpjFornecedor: row.emitenteCnpj, documentId: row.documentId, fromLine: false });
    }
  }

  // ---------------------------------------------------------------- ajustar ICMS da nota

  /** "Ajustar ICMS" na linha da nota (nível NOTA), de dentro da memória ou direto da tabela. */
  adjustNote(calc: FronteiraNoteCalcDTO, title: string, documentId: string | null | undefined, fromLine: boolean): void {
    this.openAjuste(documentId, null, title, noteCalculado(calc), calc.ajuste ?? null, fromLine);
  }

  adjustItem(item: FronteiraItemCalcDTO, view: CalcView): void {
    this.openAjuste(view.documentId, item.numeroItem, `${view.title} · item ${item.numeroItem}`, itemCalculado(item), item.ajuste ?? null, !!view.fromLine);
  }

  adjustLine(line: FronteiraLineDTO): void {
    if (line.calculo) {
      this.adjustNote(line.calculo, `NF ${line.numeroNota}`, line.nota?.documentId, true);
    }
  }

  adjustUncharged(row: FronteiraUnchargedDTO): void {
    if (row.calculo) {
      this.adjustNote(row.calculo, `NF ${row.numero ?? ''}`, row.documentId, false);
    }
  }

  private openAjuste(documentId: string | null | undefined, numeroItem: number | null, title: string, calculado: number | null,
    ajuste: FronteiraAjuste | null, fromLine: boolean): void {
    const companyId = this.companyId();
    const periodo = this.report()?.periodo;
    if (!companyId || !periodo || !documentId) {
      return;
    }
    // A memória fecha para o modal do ajuste ficar sozinho; reabre depois de salvar.
    this.reopenCalcFor = this.calcView() ? { documentId, fromLine } : null;
    this.calcView.set(null);
    this.ajusteTarget.set({ companyId, periodo, documentId, numeroItem, title, calculado, ajuste });
  }

  closeAjuste(): void {
    this.ajusteTarget.set(null);
    this.reopenCalcFor = null;
  }

  /** Cancelar: fecha o modal e volta à memória de cálculo de onde veio (sem recarregar). */
  cancelAjuste(): void {
    const reopen = this.reopenCalcFor;
    this.closeAjuste();
    const report = this.report();
    if (!reopen || !report) {
      return;
    }
    const line = reopen.fromLine ? report.lines.find((l) => l.nota?.documentId === reopen.documentId) : undefined;
    const uncharged = line ? undefined : report.semCobranca.find((u) => u.documentId === reopen.documentId);
    if (line) {
      this.showCalc(line);
    } else if (uncharged) {
      this.showUnchargedCalc(uncharged);
    }
  }

  /** Salvou ou desfez: recarrega o relatório (filtros e período mantidos) e reabre a nota que estava aberta. */
  onAjusteChanged(): void {
    const reopen = this.reopenCalcFor;
    this.closeAjuste();
    this.load(this.report()?.periodo ?? null, (report) => {
      if (!reopen) {
        return;
      }
      const line = reopen.fromLine ? report.lines.find((l) => l.nota?.documentId === reopen.documentId) : undefined;
      const uncharged = line ? undefined : report.semCobranca.find((u) => u.documentId === reopen.documentId);
      if (line) {
        this.showCalc(line);
      } else if (uncharged) {
        this.showUnchargedCalc(uncharged);
      }
    });
  }

  // ---------------------------------------------------------------- import

  openImport(): void {
    this.importFile.set(null);
    this.importOpen.set(true);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.importFile.set(input.files?.[0] ?? null);
  }

  importExtract(): void {
    const companyId = this.companyId();
    const file = this.importFile();
    if (!companyId || !file) {
      return;
    }
    this.importing.set(true);
    this.fronteiraService.importExtract(companyId, file).subscribe({
      next: (report) => {
        this.importing.set(false);
        this.importOpen.set(false);
        this.filter.set(null);
        this.report.set(report);
        // A importação devolve o relatório sem o recorte: com CFOP ou UF no filtro, busca de novo já recortado.
        if (this.cfops().length || this.ufs().length) {
          this.load(report.periodo);
        }
        const s = report.summary;
        this.toastr.success(
          `Extrato de ${monthLabel(report.periodo)} importado: ${s?.notas ?? 0} nota(s), ${formatCurrency(s?.icmsDevido ?? 0)} de ICMS.`,
        );
      },
      error: () => this.importing.set(false),
    });
  }

  // ---------------------------------------------------------------- tabela de ICMS e fórmulas

  openRules(): void {
    this.view.set('regras');
    this.loadRules();
  }

  loadRules(): void {
    this.fronteiraService.rules(this.companyId()).subscribe((rules) => this.rules.set(rules));
  }

  newRule(kind: FronteiraRuleKind = 'ALIQUOTA_INTERNA'): void {
    this.openRuleForm({ kind, companyId: this.companyId(), global: !this.companyId() && this.canManageGlobalRules() }, false);
  }

  editRule(rule: FronteiraRuleDTO): void {
    this.openRuleForm({ ...rule, global: !rule.companyId }, false);
  }

  // ---------------------------------------------------------------- e-Fisco × Taxify

  private loadEfiscoMemory(registro?: string | null): void {
    this.efiscoMemory.set(null);
    const companyId = this.companyId();
    if (!companyId || !registro) {
      return;
    }
    this.fronteiraService.efiscoMemory(companyId, registro).subscribe({
      next: (memory) => this.efiscoMemory.set(memory ?? null),
      error: () => this.efiscoMemory.set(null),
    });
  }

  /** "Buscar cálculo do e-Fisco": a memória de cálculo da nota, agora, com o certificado do contador. */
  fetchEfiscoMemory(): void {
    const companyId = this.companyId();
    const registro = this.calcView()?.registro;
    if (!companyId || !registro || this.efiscoMemoryLoading()) {
      return;
    }
    this.efiscoMemoryLoading.set(true);
    this.fronteiraService.fetchEfiscoMemory(companyId, registro).subscribe({
      next: (memory) => {
        this.efiscoMemory.set(memory);
        this.efiscoMemoryLoading.set(false);
      },
      error: () => this.efiscoMemoryLoading.set(false),
    });
  }

  /**
   * O e-Fisco não calcula item a item da nota: agrupa os itens pela mercadoria dele ("Cálculo Mercadoria: 258 - ...").
   * Com um grupo só, ele equivale à nota inteira do Taxify (a soma dos itens); com vários, cada grupo aparece com os
   * números do e-Fisco e a nota é comparada pelo total.
   */
  efiscoGroups(): EfiscoMemoryItemDTO[] {
    return this.efiscoMemory()?.itens ?? [];
  }

  /** Os itens do Taxify somados, para comparar com o grupo do e-Fisco que cobre a nota toda. */
  taxifyAsOne(items: FronteiraItemCalcDTO[]): FronteiraItemCalcDTO {
    const first = items[0];
    const sum = (pick: (i: FronteiraItemCalcDTO) => number | null | undefined) =>
      items.reduce((total, i) => total + (pick(i) ?? 0), 0);
    const labels = [...new Set(items.map((i) => i.tratamentoLabel ?? i.tratamento))];
    const variaveis: Record<string, number> = { ...(first?.variaveis ?? {}) };
    variaveis['credito'] = sum((i) => i.variaveis?.['credito']);
    return {
      ...first,
      tratamento: labels.length === 1 ? first.tratamento : 'MISTO',
      tratamentoLabel: labels.join(' + '),
      partida: sum((i) => i.partida),
      valor: sum((i) => (i.tratamento === 'SEM_REGRA' ? 0 : i.valor)),
      variaveis,
    };
  }

  /**
   * As etapas de um grupo do e-Fisco: com um grupo só, lado a lado com a nota do Taxify; com vários, só os números do
   * e-Fisco (o Taxify não sabe a mercadoria do e-Fisco de cada item) - a nota se compara pelo total, no resumo.
   */
  groupRows(group: EfiscoMemoryItemDTO, items: FronteiraItemCalcDTO[]): CompareRow[] {
    const rows = this.compareRows(group, this.taxifyAsOne(items));
    return this.efiscoGroups().length === 1 ? rows : rows.map((row) => ({ ...row, taxify: '—', difere: false }));
  }

  /** O resumo do topo do modal: Taxify, o cobrado no extrato, o cálculo do e-Fisco e a diferença entre os dois cálculos. */
  calcSummary(view: CalcView): {
    taxify: number | null; charged: number | null; efisco: number | null; diff: number | null; bate: boolean | null;
  } {
    const taxify = view.calc.semRegra ? null : view.calc.valor;
    const efisco = this.efiscoMemory()?.icmsTotal ?? null;
    const diff = taxify != null && efisco != null ? Math.round((taxify - efisco) * 100) / 100 : null;
    // centavos de arredondamento não são divergência
    return { taxify, charged: view.charged ?? null, efisco, diff, bate: diff == null ? null : Math.abs(diff) <= 0.05 };
  }

  /** A comparação etapa por etapa - o que difere fica marcado; é por onde o contador decide. */
  compareRows(efisco: EfiscoMemoryItemDTO, item: FronteiraItemCalcDTO): CompareRow[] {
    const v = item.variaveis ?? {};
    const money = (n?: number | null) => (n == null ? '—' : formatCurrency(n));
    const rate = (n?: number | null) => (n == null ? '—' : this.formatRate(n * 100));
    const differs = (a?: number | null, b?: number | null, tolerance = 0.01) =>
      a != null && b != null && Math.abs(a - b) > tolerance;
    const coefTaxify = v['agregacao'] != null ? 1 + v['agregacao'] : null;
    const cargaTaxify = v['percentual'] ? v['percentual'] * 100 : null;
    const efiscoKind = efisco.calculo ?? (efisco.percentualCargaLiquida ? 'Carga líquida' : '—');
    const efiscoUsesCarga = !!efisco.percentualCargaLiquida;
    const taxifyUsesCarga = item.tratamento === 'CARGA_LIQUIDA';
    return [
      { etapa: 'Tipo de cálculo', efisco: efiscoKind, taxify: item.tratamentoLabel ?? item.tratamento, difere: efiscoUsesCarga !== taxifyUsesCarga },
      { etapa: 'Base de partida', efisco: money(efisco.partida), taxify: money(item.partida), difere: differs(efisco.partida, item.partida) },
      { etapa: 'Coeficiente de agregação', efisco: efisco.coefAgregacao == null ? '—' : String(efisco.coefAgregacao).replace('.', ','),
        taxify: coefTaxify == null ? '1' : String(coefTaxify).replace('.', ','), difere: differs(efisco.coefAgregacao, coefTaxify ?? 1, 0.0001) },
      ...(efiscoUsesCarga || taxifyUsesCarga
        ? [{ etapa: 'Carga líquida', efisco: efisco.percentualCargaLiquida == null ? '—' : this.formatRate(efisco.percentualCargaLiquida),
            taxify: cargaTaxify == null ? '—' : this.formatRate(cargaTaxify), difere: differs(efisco.percentualCargaLiquida, cargaTaxify, 0.001) || efiscoUsesCarga !== taxifyUsesCarga }]
        : [{ etapa: 'Alíquota interna', efisco: rate(efisco.aliquotaInterna), taxify: rate(v['interna']), difere: differs(efisco.aliquotaInterna, v['interna'], 0.00001) },
          { etapa: 'Interestadual', efisco: rate(efisco.aliquotaInterestadual), taxify: rate(v['inter']), difere: differs(efisco.aliquotaInterestadual, v['inter'], 0.00001) },
          { etapa: 'Crédito', efisco: money(efisco.credito), taxify: money(v['credito']), difere: differs(efisco.credito, v['credito']) }]),
      { etapa: 'ICMS', efisco: money(efisco.icms), taxify: item.tratamento === 'SEM_REGRA' ? '—' : money(item.valor), difere: differs(efisco.icms, item.valor) },
    ];
  }

  /**
   * "Adotar o cálculo do e-Fisco": a regra que faz o Taxify chegar no valor do e-Fisco, já preenchida - a carga
   * líquida do credenciamento, a agregação do NCM ou uma fórmula do item. O contador confere e salva; vale para as
   * próximas notas.
   */
  adoptEfisco(efisco: EfiscoMemoryItemDTO, item: FronteiraItemCalcDTO): void {
    const view = this.calcView();
    const memory = this.efiscoMemory();
    const fundamento = `Memória de cálculo do e-Fisco · ${view?.title ?? ''} (registro ${memory?.registro ?? ''})`.slice(0, 500);
    this.calcView.set(null);
    if (efisco.percentualCargaLiquida) {
      const credenciamento = memory?.tipos.find((t) => t.tipo === 'CREDENCIAMENTO');
      this.openRuleForm({
        kind: 'SIMPLES_PERCENTUAL', companyId: this.companyId(), global: false,
        percentual: efisco.percentualCargaLiquida,
        descricao: this.report()?.extract?.credenciamentoInterno ?? credenciamento?.descricao ?? null,
        fundamento,
      }, false);
    } else if (efisco.coefAgregacao && efisco.coefAgregacao > 1) {
      this.openRuleForm({
        kind: 'AGREGACAO', companyId: this.companyId(), global: false,
        agregacao: Math.round((efisco.coefAgregacao - 1) * 10000) / 100,
        ncm: item.ncm ? item.ncm.slice(0, 4) : null,
        fornecedorSimples: /simples/i.test(memory?.regras ?? '') ? true : null,
        fundamento,
      }, false);
    } else {
      this.openRuleForm({
        kind: 'FORMULA', companyId: this.companyId(), global: false,
        codigoProduto: item.codigo, cnpjFornecedor: view?.cnpjFornecedor,
        descricao: item.descricao ? `Como o e-Fisco: ${item.descricao}`.slice(0, 255) : null,
        formula: 'partida * interna - credito',
        fundamento,
      }, false);
    }
  }

  /** "Usar fórmula própria" no item: a regra já vem com o produto, o fornecedor e a fórmula do cálculo padrão. */
  formulaFromItem(item: FronteiraItemCalcDTO): void {
    const view = this.calcView();
    this.calcView.set(null);
    this.formulaContext.set(item.variaveis && Object.keys(item.variaveis).length
      ? { label: `${view?.title ?? 'nota'} · item ${item.numeroItem}`, values: item.variaveis }
      : null);
    this.openRuleForm({
      kind: 'FORMULA',
      companyId: this.companyId(),
      global: false,
      codigoProduto: item.codigo,
      cnpjFornecedor: view?.cnpjFornecedor,
      ncm: null,
      descricao: item.descricao ? `Fórmula para ${item.descricao}`.slice(0, 255) : null,
      formula: STANDARD_FORMULAS[item.tratamento] ?? 'partida * interna',
      aplicaEm: (this.aplicaEmOptions as string[]).includes(item.tratamento) ? (item.tratamento as FronteiraAplicaEm) : null,
    });
  }

  private openRuleForm(form: Partial<RuleForm> & { kind: FronteiraRuleKind; global: boolean }, keepContext = true): void {
    this.formulaMessage.set(null);
    this.formulaCheck.set(null);
    this.filtersOpen.set(false);
    this.cancelRuleItems();
    if (!keepContext) {
      this.formulaContext.set(null);
    }
    this.ruleForm.set({
      id: form.id ?? null,
      companyId: form.global ? null : form.companyId ?? this.companyId(),
      global: form.global,
      kind: form.kind,
      descricao: form.descricao ?? null,
      ncm: form.ncm ?? null,
      cest: form.cest ?? null,
      codigoProduto: form.codigoProduto ?? null,
      cnpjFornecedor: form.cnpjFornecedor ?? null,
      cfops: [...(form.cfops ?? [])],
      ufs: [...(form.ufs ?? [])],
      aliquota: form.aliquota ?? null,
      mva: form.mva ?? null,
      percentual: form.percentual ?? null,
      agregacao: form.agregacao ?? null,
      regiaoOrigem: form.regiaoOrigem ?? null,
      fornecedorSimples: form.fornecedorSimples ?? null,
      formula: form.formula ?? null,
      aplicaEm: form.aplicaEm ?? null,
      fundamento: form.fundamento ?? null,
      link: form.link ?? null,
      validFrom: form.validFrom ?? null,
      validUntil: form.validUntil ?? null,
    });
    if (!Object.keys(this.variables()).length) {
      this.fronteiraService.checkFormula('partida').subscribe((check) => this.variables.set(check.variables));
    }
  }

  /** Busca os itens do mês aberto que satisfazem os critérios do rascunho (FR-CF-20 a 27). */
  searchRuleItems(page = 0): void {
    if (!this.commitPendingChips()) {
      return;
    }
    const form = this.ruleForm();
    const companyId = this.companyId();
    if (!form || !companyId) {
      return;
    }
    const { id, global, ...input } = form;
    this.ruleItemsSub?.unsubscribe();
    this.ruleItemsLoading.set(true);
    this.ruleItemsError.set(false);
    this.ruleItemsSub = this.fronteiraService.ruleItems(companyId, this.report()?.periodo ?? null, { ...input, companyId, cfops: input.cfops ?? [], ufs: input.ufs ?? [] }, page).subscribe({
      next: (result) => {
        this.ruleItems.set(result);
        this.ruleItemsStale.set(false);
        this.ruleItemsLoading.set(false);
      },
      error: () => {
        this.ruleItemsError.set(true);
        this.ruleItemsLoading.set(false);
      },
    });
  }

  /** Sugestão clicável de CFOP do mês: soma ao campo (sem repetir, até 20). */
  addCfopFromSuggestion(cfop: string): void {
    const current = this.ruleForm()?.cfops ?? [];
    if (!current.includes(cfop) && current.length < this.cfopMax) {
      this.updateForm({ cfops: [...current, cfop] });
    }
  }

  /** Sugestão clicável de UF do mês: soma ao campo (sem repetir). */
  addUfFromSuggestion(uf: string): void {
    const current = this.ruleForm()?.ufs ?? [];
    if (!current.includes(uf) && current.length < this.ufMax) {
      this.updateForm({ ufs: [...current, uf] });
    }
  }

  closeRuleForm(): void {
    this.ruleForm.set(null);
    this.cancelRuleItems();
  }

  /** Cancela a busca em andamento e limpa o resultado: resposta atrasada não aparece em outra regra. */
  private cancelRuleItems(): void {
    this.ruleItemsSub?.unsubscribe();
    this.ruleItemsSub = undefined;
    this.ruleItems.set(null);
    this.ruleItemsLoading.set(false);
    this.ruleItemsStale.set(false);
    this.ruleItemsError.set(false);
  }

  setScope(global: boolean): void {
    const form = this.ruleForm();
    if (form) {
      this.ruleForm.set({ ...form, global, companyId: global ? null : this.companyId() });
    }
  }

  testFormula(): void {
    const formula = this.ruleForm()?.formula ?? '';
    this.fronteiraService.checkFormula(formula, this.formulaContext()?.values).subscribe((check) => {
      this.variables.set(check.variables);
      this.formulaCheck.set(check);
      this.formulaMessage.set(check.ok
        ? { ok: true, text: `Fórmula válida · resultado ${formatCurrency(check.resultado ?? 0)}` }
        : { ok: false, text: check.message ?? 'Fórmula inválida.' });
    });
  }

  /** Fórmula nova: o teste anterior não vale mais - o editor pede outro assim que parar de digitar. */
  onFormulaChange(formula: string | null | undefined): void {
    this.updateForm({ formula: formula ?? null });
    this.formulaMessage.set(null);
  }

  /** CFOP ou UF digitado e não confirmado (sem Enter) entra na regra; se for inválido, o campo mostra o erro e nada é enviado. */
  private commitPendingChips(): boolean {
    for (const chips of [this.ruleCfops(), this.ruleUfs()]) {
      if (chips && !chips.commitPending()) {
        this.filtersOpen.set(true);
        // the section opens on the next render: focus after it
        setTimeout(() => chips.focus());
        return false;
      }
    }
    return true;
  }

  saveRule(): void {
    if (!this.commitPendingChips()) {
      return;
    }
    const form = this.ruleForm();
    if (!form) {
      return;
    }
    const { id, global, ...input } = form;
    this.savingRule.set(true);
    this.fronteiraService.saveRule({ ...input, cfops: input.cfops ?? [], ufs: input.ufs ?? [], companyId: global ? null : input.companyId }, id).subscribe({
      next: () => {
        this.savingRule.set(false);
        this.closeRuleForm();
        this.formulaContext.set(null);
        this.toastr.success(id ? 'Regra alterada — volta a ficar "a conferir".' : 'Regra salva — vale para as próximas notas.');
        this.loadRules();
        this.load(this.report()?.periodo ?? null);
      },
      error: () => this.savingRule.set(false),
    });
  }

  reviewRule(rule: FronteiraRuleDTO): void {
    this.fronteiraService.reviewRule(rule.id, !rule.reviewed).subscribe(() => {
      this.loadRules();
      this.load(this.report()?.periodo ?? null);
    });
  }

  enableRule(rule: FronteiraRuleDTO): void {
    this.fronteiraService.enableRule(rule.id, !rule.enabled).subscribe(() => {
      this.loadRules();
      this.load(this.report()?.periodo ?? null);
    });
  }

  deleteRule(rule: FronteiraRuleDTO): void {
    this.fronteiraService.deleteRule(rule).subscribe(() => {
      this.toastr.success('Regra excluída.');
      this.loadRules();
      this.load(this.report()?.periodo ?? null);
    });
  }

  canEdit(rule: FronteiraRuleDTO): boolean {
    return rule.companyId ? this.canWriteRules : this.canManageGlobalRules();
  }

  /** Conferir/ativar: a da empresa com FISCAL_RULES_MANAGE; a geral, só a CS Hub. */
  canReview(rule: FronteiraRuleDTO): boolean {
    return rule.companyId ? this.canManageRules : this.canManageGlobalRules();
  }

  kindLabel(kind: string): string {
    return RULE_KIND_LABELS[kind as FronteiraRuleKind] ?? kind;
  }

  ruleScope(rule: FronteiraRuleDTO): string {
    const parts: string[] = [];
    if (rule.codigoProduto) parts.push(`produto ${rule.codigoProduto}`);
    if (rule.cnpjFornecedor) parts.push(`fornecedor ${formatDocument(rule.cnpjFornecedor)}`);
    if (rule.cest) parts.push(`CEST ${rule.cest}`);
    if (rule.ncm) parts.push(`NCM ${rule.ncm}`);
    const cfop = ruleCfopLabel(rule.cfops);
    if (cfop) parts.push(cfop);
    const uf = ruleUfLabel(rule.ufs);
    if (uf) parts.push(uf);
    if (!parts.length) parts.push(rule.kind === 'ALIQUOTA_INTERNA' ? 'todos os NCM (modal)' : 'todos os itens');
    return parts.join(' · ');
  }

  /** "20% · Sul/Sudeste · fornecedor do Simples" */
  agregacaoScope(rule: FronteiraRuleDTO): string {
    const parts = [rule.regiaoOrigem === 'SUL_SUDESTE' ? 'origem Sul/Sudeste' : rule.regiaoOrigem === 'DEMAIS' ? 'origem N/NE/CO' : 'qualquer origem'];
    parts.push(rule.fornecedorSimples === true ? 'fornecedor do Simples' : rule.fornecedorSimples === false ? 'fornecedor fora do Simples' : 'qualquer fornecedor');
    return parts.join(' · ');
  }

  /** O select manda texto: '' = qualquer, 'true' / 'false'. */
  setFornecedorSimples(value: string): void {
    this.updateForm({ fornecedorSimples: value === '' ? null : value === 'true' });
  }

  aplicaEmLabel(value?: string | null): string {
    return value ? APLICA_EM_LABELS[value as FronteiraAplicaEm] ?? value : 'qualquer cálculo';
  }


  /** Uma linha do que cada tipo faz - nos cartões do modal. */
  readonly kindHints: Record<FronteiraRuleKind, string> = {
    ALIQUOTA_INTERNA: 'A alíquota de PE: a modal ou a de um NCM.',
    AGREGACAO: 'Partida × (1 + agregação), por NCM e origem.',
    ST_MVA: 'Produto com ST: a MVA original do NCM/CEST.',
    SIMPLES_PERCENTUAL: '% fixo sobre a partida: credenciamento ou Simples.',
    FORMULA: 'Sua própria conta, no lugar de um cálculo padrão.',
  };

  hasFilters(f: RuleForm): boolean {
    return !!(f.ncm || f.cest || f.codigoProduto || f.cnpjFornecedor || f.cfops?.length || f.ufs?.length || f.validFrom || f.validUntil);
  }

  /** "NCM 8504 · fornecedor 11.111..." ou "todas as notas, sem vigência". */
  filterSummary(f: RuleForm): string {
    const parts: string[] = [];
    if (f.ncm) parts.push(`NCM ${f.ncm}`);
    if (f.cest) parts.push(`CEST ${f.cest}`);
    if (f.codigoProduto) parts.push(`produto ${f.codigoProduto}`);
    if (f.cnpjFornecedor) parts.push(`fornecedor ${f.cnpjFornecedor}`);
    const cfop = ruleCfopLabel(f.cfops);
    if (cfop) parts.push(cfop);
    const uf = ruleUfLabel(f.ufs);
    if (uf) parts.push(uf);
    if (f.validFrom || f.validUntil) parts.push('com vigência');
    return parts.length ? parts.join(' · ') : 'todas as notas, sem vigência';
  }

  /** Carga líquida: o credenciamento e a taxa que o extrato aberto aplica. */
  fillFromExtract(): void {
    const report = this.report();
    this.updateForm({
      descricao: report?.extract?.credenciamentoInterno ?? null,
      percentual: report?.summary?.taxaPredominante ?? this.ruleForm()?.percentual ?? null,
    });
  }

  updateForm(patch: Partial<RuleForm>): void {
    const form = this.ruleForm();
    if (form) {
      if (this.ruleItems() && touchesRuleCriteria(patch)) {
        this.ruleItemsStale.set(true);
      }
      this.ruleForm.set({ ...form, ...patch });
    }
  }
}
