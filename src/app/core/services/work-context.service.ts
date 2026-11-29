import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { catchError, finalize, map, Observable, of, shareReplay, Subject, tap } from 'rxjs';
import {
  LEGACY_COMPANY_KEY,
  StoredWorkContext,
  WORK_CONTEXT_KEY,
  WORK_CONTEXT_VERSION,
  WorkCompany,
  WorkPeriod,
} from '../models/work-context.model';
import { CompanyDTO } from '../models/company.model';
import {
  IntervalOptions,
  isWorkMonth,
  IntervalResolution,
  MonthResolution,
  parseWorkPeriod,
  resolveInterval,
  resolveMonth,
} from '../../shared/utils/work-period';
import { AuthService } from './auth.service';
import { CompanyService } from './company.service';

interface WorkContextState {
  company: WorkCompany | null;
  period: WorkPeriod | null;
}

const EMPTY: WorkContextState = { company: null, period: null };

/** O mínimo que o contexto guarda da empresa (CTX-RN-03). */
export function toWorkCompany(company: Pick<CompanyDTO, 'id' | 'name' | 'documentNumber' | 'uf'>): WorkCompany | null {
  return company.id
    ? { id: company.id, name: company.name ?? '', documentNumber: company.documentNumber ?? '', uf: company.uf ?? null }
    : null;
}

function toCompanyDTO(company: WorkCompany): CompanyDTO {
  return {
    id: company.id,
    name: company.name,
    documentNumber: company.documentNumber,
    documentType: company.documentNumber.replace(/\D/g, '').length > 11 ? 'CNPJ' : 'CPF',
    uf: company.uf,
  };
}

function parseWorkCompany(value: unknown): WorkCompany | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const raw = value as Record<string, unknown>;
  return typeof raw['id'] === 'string' && raw['id']
    ? toWorkCompany({
        id: raw['id'],
        name: typeof raw['name'] === 'string' ? raw['name'] : '',
        documentNumber: typeof raw['documentNumber'] === 'string' ? raw['documentNumber'] : '',
        uf: typeof raw['uf'] === 'string' ? raw['uf'] : null,
      })
    : null;
}

/**
 * Contexto de trabalho: a empresa e o período escolhidos acompanham o usuário entre as telas (spec do contexto,
 * CTX-RN-01 a 25). Fica na aba (sessionStorage), preso ao par usuário + escritório do token; nada vai ao servidor.
 * Só uma escolha explícita escreve (`remember`, `rememberPeriod`); o padrão da tela ao abrir nunca escreve.
 * Substitui o `CurrentCompanyService`, que continua como reexportação por uma release.
 */
@Injectable({ providedIn: 'root' })
export class WorkContextService {
  private readonly auth = inject(AuthService);
  private readonly companies = inject(CompanyService);

  private readonly state = signal<WorkContextState>(this.restore());
  /** Empresas que o servidor já confirmou nesta carga de página (uma revalidação por carga, CTX-RN-19). */
  private readonly confirmed = new Set<string>();
  private readonly pending = new Map<string, Observable<CompanyDTO>>();
  private readonly invalidatedSubject = new Subject<string>();

  /** A empresa do contexto, no formato do autocomplete (só id, nome, CNPJ e UF). */
  readonly company = computed<CompanyDTO | null>(() => {
    const company = this.state().company;
    return company ? toCompanyDTO(company) : null;
  });
  readonly workCompany = computed(() => this.state().company);
  readonly period = computed(() => this.state().period);
  /** Há algo a mostrar no cabeçalho e a limpar. */
  readonly hasContext = computed(() => !!this.state().company || !!this.state().period);

  constructor() {
    // Entrou ou saiu de qualquer jeito (logout, novo login, 401): não sobra contexto (CTX-RN-21).
    this.auth.sessionReset$.pipe(takeUntilDestroyed()).subscribe(() => this.clear());
    effect(() => {
      if (!this.auth.isAuthenticated()) {
        untracked(() => this.clear());
      }
    });
  }

  /** Escolha explícita da empresa; `null` não faz nada (limpar o campo da tela não esquece, CTX-RN-09). */
  remember(company: CompanyDTO | null): void {
    const next = company ? toWorkCompany(company) : null;
    if (!next) {
      return;
    }
    this.confirmed.add(next.id); // veio da API: o servidor acabou de aceitar
    if (next.id === this.state().company?.id) {
      return;
    }
    this.update({ ...this.state(), company: next });
  }

  /** Escolha explícita do período (chip, datas aplicadas, setas do mês, URL). */
  rememberPeriod(period: WorkPeriod | null): void {
    const next = parseWorkPeriod(period);
    if (!next || JSON.stringify(next) === JSON.stringify(this.state().period)) {
      return;
    }
    this.update({ ...this.state(), period: next });
  }

  /** O mês de uma tela mensal e o aviso de quando o período não converte (CTX-RN-14 e 15). */
  monthFor(defaultMonth: string, today: Date = new Date()): MonthResolution {
    return resolveMonth(this.state().period, defaultMonth, today);
  }

  /**
   * Abertura de uma tela mensal: o `?mes=` válido da URL vence e passa a ser o contexto; sem ele vale o contexto
   * (ou o padrão da tela, com o aviso quando o período não converte). Valor inválido da URL é ignorado (CTX-RN-10).
   */
  initMonth(urlMonth: string | null, defaultMonth: string, linkedCompany = false, today: Date = new Date()): MonthResolution {
    if (isWorkMonth(urlMonth)) {
      // Link com empresa: o mês só vira contexto depois que o servidor aceitar a empresa (`applyLinkedCompany`, CTX-RN-11).
      if (!linkedCompany) {
        this.rememberPeriod({ kind: 'month', month: urlMonth });
      }
      return { month: urlMonth, notice: null };
    }
    return this.monthFor(defaultMonth, today);
  }

  /**
   * Empresa do link (`?empresa=`): vale mais que o contexto e passa a ser o contexto. Empresa de outro escritório ou
   * fora da carteira (404) deixa a tela e o contexto como estavam, sem toast (CTX-RN-10 e 11).
   */
  applyLinkedCompany(control: FormControl<CompanyDTO | null>, companyId: string | null, linkedPeriod: WorkPeriod | null = null): void {
    if (!companyId) {
      return;
    }
    this.lookup(companyId).subscribe({
      next: (company) => {
        this.remember(company);
        this.rememberPeriod(linkedPeriod);
        control.setValue(company);
      },
      error: () => undefined,
    });
  }

  /** O período de uma tela de intervalo; `null` = sem período no contexto, a tela usa o padrão (CTX-RN-16). */
  rangeFor(options: IntervalOptions, today: Date = new Date()): IntervalResolution | null {
    return resolveInterval(this.state().period, options, today);
  }

  /** "Limpar" do cabeçalho: apaga empresa e período; a tela aberta mantém os filtros dela (CTX-RN-20). */
  clear(): void {
    this.confirmed.clear();
    this.pending.clear();
    this.state.set(EMPTY);
    this.removeStorage();
  }

  /** Apaga só a empresa (404/403 na revalidação): o período fica (CTX-RN-19). */
  private dropCompany(id: string): void {
    if (this.state().company?.id !== id) {
      return;
    }
    this.confirmed.delete(id);
    this.update({ ...this.state(), company: null });
    this.invalidatedSubject.next(id);
  }

  /**
   * Confere no servidor, uma vez por carga de página, que a empresa do contexto ainda é acessível. 404 ou 403
   * apagam só a empresa, sem toast; erro de rede ou 5xx não apaga nada (CTX-RN-19).
   */
  revalidate(): void {
    const company = this.state().company;
    if (company) {
      this.confirm(company.id).subscribe();
    }
  }

  isConfirmed(companyId: string): boolean {
    return this.confirmed.has(companyId);
  }

  /**
   * Busca a empresa em silêncio (uma chamada por empresa, compartilhada). 404/403 apagam a empresa do contexto se
   * for ela (CTX-RN-19); o erro segue para quem chamou, que decide (nunca vira toast).
   */
  lookup(companyId: string): Observable<CompanyDTO> {
    const existing = this.pending.get(companyId);
    if (existing) {
      return existing;
    }
    const request = this.companies.getById(companyId, true).pipe(
      tap({
        next: () => this.confirmed.add(companyId),
        error: (error: { status?: number }) => {
          if (error?.status === 404 || error?.status === 403) {
            this.dropCompany(companyId);
          }
        },
      }),
      finalize(() => this.pending.delete(companyId)),
      shareReplay(1),
    );
    this.pending.set(companyId, request);
    return request;
  }

  /**
   * A empresa é acessível? Só 404/403 respondem não; erro de rede ou 5xx deixam seguir (a tela mostra o erro dela).
   * Telas consultam com a empresa do contexto ou do link só depois disto, para não gerar toast (CTX-RN-11 e 19).
   */
  confirm(companyId: string): Observable<boolean> {
    if (this.confirmed.has(companyId)) {
      return of(true);
    }
    return this.lookup(companyId).pipe(
      map(() => true),
      catchError((error: { status?: number }) => of(!(error?.status === 404 || error?.status === 403))),
    );
  }

  /** Emite o id da empresa do contexto que o servidor recusou (404/403) e foi apagada. */
  readonly invalidated$ = this.invalidatedSubject.asObservable();

  /**
   * Liga o campo "Empresa" da tela à empresa do contexto. Chame depois de assinar o valueChanges da própria
   * tela, para que preencher o campo já dispare a busca.
   * - campo vazio ao abrir: preenche com a empresa do contexto (se `accept` aceitar);
   * - escolher uma empresa no campo: passa a ser a do contexto. Limpar o campo não esquece - só não preenche;
   * - empresa do contexto que o servidor recusou (404/403): o campo é esvaziado, sem aviso.
   */
  bind(
    control: FormControl<CompanyDTO | null>,
    destroyRef: DestroyRef,
    accept: (company: CompanyDTO) => boolean = () => true,
  ): void {
    const current = control.value;
    const last = this.company();
    if (current && typeof current === 'object' && current.id) {
      if (accept(current)) {
        this.remember(current);
      }
    } else if (last && accept(last)) {
      // Empresa de um storage ainda não confirmada: o campo só é preenchido (e a busca só sai) depois do servidor aceitar.
      if (this.isConfirmed(last.id!)) {
        control.setValue(last);
      } else {
        this.confirm(last.id!)
          .pipe(takeUntilDestroyed(destroyRef))
          .subscribe((ok) => {
            if (ok && !control.value) {
              control.setValue(last);
            }
          });
      }
    }

    control.valueChanges.pipe(takeUntilDestroyed(destroyRef)).subscribe((value) => {
      // Texto sendo digitado (string) ou campo limpo: ainda não escolheu, não mexe.
      if (value && typeof value === 'object' && value.id && accept(value)) {
        this.remember(value);
      }
    });

    this.invalidated$.pipe(takeUntilDestroyed(destroyRef)).subscribe((id) => {
      if (control.value?.id === id) {
        control.setValue(null);
      }
    });
  }

  private update(next: WorkContextState): void {
    this.state.set(next);
    this.persist(next);
  }

  private persist(state: WorkContextState): void {
    const userId = this.auth.userId();
    const tenantId = this.auth.tenantId();
    if (!userId || !tenantId) {
      return; // sem o par do token não há a quem prender o contexto: vale só na memória
    }
    const stored: StoredWorkContext = { v: WORK_CONTEXT_VERSION, userId, tenantId, ...state };
    try {
      sessionStorage.setItem(WORK_CONTEXT_KEY, JSON.stringify(stored));
    } catch {
      // Sem storage (aba privada, bloqueado): vale só enquanto a página estiver aberta.
    }
  }

  private removeStorage(): void {
    try {
      sessionStorage.removeItem(WORK_CONTEXT_KEY);
      sessionStorage.removeItem(LEGACY_COMPANY_KEY);
    } catch {
      // sem storage
    }
  }

  /** Lê o storage: descarta o que não é deste usuário e escritório e migra a chave antiga (CTX-RN-05 e 21). */
  private restore(): WorkContextState {
    try {
      const raw = sessionStorage.getItem(WORK_CONTEXT_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as Partial<StoredWorkContext>;
        const userId = this.auth.userId();
        const tenantId = this.auth.tenantId();
        if (stored?.v === WORK_CONTEXT_VERSION && userId && tenantId && stored.userId === userId && stored.tenantId === tenantId) {
          return { company: parseWorkCompany(stored.company), period: parseWorkPeriod(stored.period) };
        }
        sessionStorage.removeItem(WORK_CONTEXT_KEY);
        return EMPTY;
      }
      const legacy = sessionStorage.getItem(LEGACY_COMPANY_KEY);
      if (legacy) {
        sessionStorage.removeItem(LEGACY_COMPANY_KEY);
        const company = this.auth.isAuthenticated() ? parseWorkCompany(JSON.parse(legacy)) : null;
        if (company) {
          const migrated = { company, period: null };
          this.persist(migrated);
          return migrated;
        }
      }
    } catch {
      // storage bloqueado ou JSON adulterado: começa vazio
    }
    return EMPTY;
  }
}
