import { DestroyRef } from '@angular/core';
import { fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { replaceCfopsInUrl } from './cfop-url';

describe('replaceCfopsInUrl', () => {
  const destroyRef = { onDestroy: () => () => undefined } as unknown as DestroyRef;
  const route = (param: string | null) => ({ snapshot: { queryParamMap: convertToParamMap(param === null ? {} : { cfops: param }) } }) as unknown as ActivatedRoute;

  function setup(navigating: boolean, navigate: jasmine.Spy) {
    const events = new Subject<unknown>();
    const router = { events, getCurrentNavigation: () => (navigating ? {} : null), navigate } as unknown as Router;
    return { router, events };
  }

  it('ação do usuário (fora da navegação): navigate com replaceUrl e merge, na hora', () => {
    const navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    replaceCfopsInUrl(setup(false, navigate).router, route('1102,11'), () => ['1102'], destroyRef);
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { cfops: '1102' }, queryParamsHandling: 'merge', replaceUrl: true }));
  });

  it('na abertura: espera o fim da navegação inicial e da transição antes de reescrever (evita o AbortError)', fakeAsync(() => {
    const navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    const { router, events } = setup(true, navigate);
    replaceCfopsInUrl(router, route('1102,11'), () => ['1102'], destroyRef);
    tick(1000);
    expect(navigate).not.toHaveBeenCalled();
    events.next(new NavigationEnd(1, '/x', '/x'));
    expect(navigate).not.toHaveBeenCalled();
    tick(700);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({ cfops: '1102' });
  }));

  it('sem nenhum CFOP válido o parâmetro sai da URL (cfops: null)', () => {
    const navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    replaceCfopsInUrl(setup(false, navigate).router, route('abc'), () => [], destroyRef);
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({ cfops: null });
  });

  it('URL já certa: não faz nada; recusa de navegação substituída é engolida', async () => {
    const navigate = jasmine.createSpy('navigate').and.rejectWith(new Error('Transition was skipped'));
    const { router } = setup(false, navigate);
    replaceCfopsInUrl(router, route('1102'), () => ['1102'], destroyRef);
    expect(navigate).not.toHaveBeenCalled();
    replaceCfopsInUrl(router, route(null), () => ['1102'], destroyRef);
    expect(navigate).toHaveBeenCalledTimes(1);
    await Promise.resolve();
  });
});
