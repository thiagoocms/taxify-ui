import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { FirmAccessService } from '../../core/services/firm-access.service';
import { HelpCenterComponent } from './help-center.component';

function setup(platformAdmin: boolean, id: string | null = null) {
  const params = new BehaviorSubject(convertToParamMap(id ? { id } : {}));
  TestBed.configureTestingModule({
    imports: [HelpCenterComponent],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { paramMap: params } },
      { provide: FirmAccessService, useValue: { platformAdmin: signal(platformAdmin) } },
    ],
  });
  const fixture = TestBed.createComponent(HelpCenterComponent);
  fixture.detectChanges();
  return fixture.componentInstance;
}

describe('HelpCenterComponent: tópico da Plataforma', () => {
  it('admin da plataforma vê na lista, na busca e por URL', () => {
    const component = setup(true, 'plataforma');
    expect(component.articlesOf('Plataforma').length).toBe(3);
    component.search.setValue('suspender');
    expect(component.articles().some((a) => a.id === 'plataforma')).toBeTrue();
    expect(component.view()).toEqual({ kind: 'article', id: 'plataforma' });
  });

  it('não-admin não vê na lista, nem na busca, nem por URL', () => {
    const component = setup(false, 'plataforma');
    expect(component.articlesOf('Plataforma').length).toBe(0);
    component.search.setValue('suspender');
    expect(component.articles().some((a) => a.id === 'plataforma')).toBeFalse();
    expect(component.view().kind).toBe('tutorial');
  });
});
