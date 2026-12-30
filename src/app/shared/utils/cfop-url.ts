import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Event, NavigationCancel, NavigationEnd, NavigationError, Router } from '@angular/router';
import { filter, take } from 'rxjs';
import { cfopsToParam } from './cfop';

const navigationDone = (event: Event): boolean =>
  event instanceof NavigationEnd || event instanceof NavigationCancel || event instanceof NavigationError;

/** Espera a transição de visualização em andamento (se houver) terminar; sem a API, um intervalo curto. */
function afterViewTransition(run: () => void): void {
  const active = (document as Document & { activeViewTransition?: { finished: Promise<unknown> } | null }).activeViewTransition;
  if (active) {
    active.finished.then(run, run);
  } else {
    setTimeout(run, 600);
  }
}

/**
 * Escreve `?cfops=` na URL sem criar entrada no histórico, preservando os outros parâmetros (CF-RN-30/31).
 * `onOpen`: chamada do ngOnInit. Na abertura da tela (valores inválidos descartados, CF-RN-33) a reescrita espera a navegação inicial e a transição
 * de visualização dela terminarem: uma navegação nova no meio colide com o `withViewTransitions()` e a transição
 * pulada vira um `AbortError` sem tratamento no console (`Location.replaceState` também dispara navegação do router).
 * A promessa recusada de uma navegação substituída é engolida.
 */
export function replaceCfopsInUrl(
  router: Router,
  route: ActivatedRoute,
  cfops: () => readonly string[],
  destroyRef: DestroyRef,
  onOpen = false,
): void {
  replaceListParamsInUrl(router, route, () => ({ cfops: cfopsToParam(cfops()) }), destroyRef, onOpen);
}

/** Igual a {@link replaceCfopsInUrl}, para vários parâmetros de lista de uma vez (`cfops`, `ufs`): uma única navegação, sem uma cancelar a outra. */
export function replaceListParamsInUrl(
  router: Router,
  route: ActivatedRoute,
  params: () => Readonly<Record<string, string | null>>,
  destroyRef: DestroyRef,
  onOpen = false,
): void {
  let destroyed = false;
  destroyRef.onDestroy(() => (destroyed = true));

  const apply = (): void => {
    const wanted = params();
    const current = route.snapshot.queryParamMap;
    if (destroyed || Object.entries(wanted).every(([key, value]) => value === current.get(key))) {
      return;
    }
    router
      .navigate([], { relativeTo: route, queryParams: wanted, queryParamsHandling: 'merge', replaceUrl: true })
      .catch(() => undefined);
  };

  if (router.getCurrentNavigation()) {
    router.events.pipe(filter(navigationDone), take(1), takeUntilDestroyed(destroyRef)).subscribe(() => afterViewTransition(apply));
  } else if (onOpen) {
    // O ngOnInit de uma rota lazy já roda com a navegação "concluída" para o router, mas a transição ainda anima.
    afterViewTransition(apply);
  } else {
    apply();
  }
}
