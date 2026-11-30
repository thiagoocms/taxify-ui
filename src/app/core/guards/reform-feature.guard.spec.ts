import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { Observable, of } from 'rxjs';
import { FEATURE_KEYS } from '../models/feature-flag.model';
import { FeatureFlagsService } from '../services/feature-flags.service';
import { ibsCbsSimulationGuard, monthClosingGuard, stockCreditGuard } from './reform-feature.guard';

/** Com a funcionalidade desligada para o usuário, a rota não abre (o menu também esconde). */
function run(guard: typeof stockCreditGuard, enabledKeys: string[]): Promise<boolean | UrlTree> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: FeatureFlagsService, useValue: { ensureLoaded: () => of(null), isEnabled: (key: string) => enabledKeys.includes(key) } },
    ],
  });
  return new Promise((resolve) => {
    TestBed.runInInjectionContext(() => {
      (guard({} as never, {} as never) as Observable<boolean | UrlTree>).subscribe(resolve);
    });
  });
}

describe('stockCreditGuard', () => {
  it('ligado: entra (também encerrado, como histórico)', async () => {
    expect(await run(stockCreditGuard, [FEATURE_KEYS.stockCredit])).toBeTrue();
  });

  it('desligado, ou ligada só a outra funcionalidade: volta para /home', async () => {
    const off = await run(stockCreditGuard, [FEATURE_KEYS.ibsCbsCalculator]);
    expect(TestBed.inject(Router).serializeUrl(off as UrlTree)).toBe('/home');
  });
});

describe('ibsCbsSimulationGuard', () => {
  it('ligada: entra', async () => {
    expect(await run(ibsCbsSimulationGuard, [FEATURE_KEYS.ibsCbsCalculator])).toBeTrue();
  });

  it('desligada: volta para /home', async () => {
    const result = await run(ibsCbsSimulationGuard, []);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/home');
  });
});

describe('monthClosingGuard', () => {
  it('ligada: entra', async () => {
    expect(await run(monthClosingGuard, [FEATURE_KEYS.monthClosingBoard])).toBeTrue();
  });

  it('desligada: volta para /home', async () => {
    const result = await run(monthClosingGuard, [FEATURE_KEYS.stockCredit]);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/home');
  });
});
