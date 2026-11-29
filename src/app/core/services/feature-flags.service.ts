import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable, Injector, signal } from '@angular/core';
import { catchError, map, Observable, of, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FEATURE_APPLICATION, FEATURE_FALLBACK, FeatureMapDTO } from '../models/feature-flag.model';

/**
 * Fonte única das funcionalidades ligadas para o usuário da sessão (`GET /features/me`, ROM-RN-12): menus e guards
 * leem daqui. Em erro mantém o último mapa; sem mapa vale o padrão seguro (comportamento de antes do rollout). O
 * backend continua a fonte da verdade: rota de feature desligada responde 404. Limpo no logout.
 */
@Injectable({ providedIn: 'root' })
export class FeatureFlagsService {
  private readonly injector = inject(Injector);
  private readonly url = `${environment.apiUrl}/features/me`;

  private readonly state = signal<FeatureMapDTO | null>(null);
  private inFlight: Observable<FeatureMapDTO | null> | null = null;
  private generation = 0;

  /** O mapa recebido (nulo = ainda sem resposta). */
  readonly map = this.state.asReadonly();

  /** Chave ligada? Lê o sinal: usável dentro de `computed`. Sem mapa (ou chave ausente), o padrão seguro. */
  isEnabled(key: string): boolean {
    const value = this.state()?.features?.[key];
    return typeof value === 'boolean' ? value : (FEATURE_FALLBACK[key] ?? false);
  }

  refresh(): Observable<FeatureMapDTO | null> {
    if (!this.inFlight) {
      const generation = this.generation;
      const params = new HttpParams().set('application', FEATURE_APPLICATION);
      const request = this.injector
        .get(HttpClient)
        .get<FeatureMapDTO>(this.url, { params })
        .pipe(
          map((features) => {
            if (generation !== this.generation) return null;
            this.state.set(features && typeof features.features === 'object' ? features : null);
            return this.state();
          }),
          catchError(() => of(generation === this.generation ? this.state() : null)),
          tap({
            finalize: () => {
              if (this.inFlight === request) this.inFlight = null;
            },
          }),
          shareReplay({ bufferSize: 1, refCount: false }),
        );
      this.inFlight = request;
    }
    return this.inFlight;
  }

  reload(): void {
    this.refresh().subscribe();
  }

  /** Para os guards: espera a primeira leitura quando ainda não houve. */
  ensureLoaded(): Observable<FeatureMapDTO | null> {
    const current = this.state();
    return current ? of(current) : this.refresh();
  }

  clear(): void {
    this.generation++;
    this.inFlight = null;
    this.state.set(null);
  }
}
