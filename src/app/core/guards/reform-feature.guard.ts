import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { FEATURE_KEYS } from '../models/feature-flag.model';
import { FeatureFlagsService } from '../services/feature-flags.service';

/** Guard de uma funcionalidade: lê o mapa de `GET /features/me`; desligada volta ao início (o backend responde 404 de qualquer jeito). */
export function featureGuard(key: string): CanActivateFn {
  return () => {
    const flags = inject(FeatureFlagsService);
    const router = inject(Router);
    return flags.ensureLoaded().pipe(map(() => (flags.isEnabled(key) ? true : router.createUrlTree(['/home']))));
  };
}

/** Crédito de estoque só com a funcionalidade `taxify.reform.stock-credit` ligada para o usuário. */
export const stockCreditGuard: CanActivateFn = featureGuard(FEATURE_KEYS.stockCredit);

/** Calculadora de IBS/CBS só com a funcionalidade `taxify.reform.ibs-cbs-calculator` ligada para o usuário. */
export const ibsCbsSimulationGuard: CanActivateFn = featureGuard(FEATURE_KEYS.ibsCbsCalculator);

/** Fechamento do mês só com a funcionalidade `taxify.fiscal.month-closing-board` ligada para o usuário. */
export const monthClosingGuard: CanActivateFn = featureGuard(FEATURE_KEYS.monthClosingBoard);
