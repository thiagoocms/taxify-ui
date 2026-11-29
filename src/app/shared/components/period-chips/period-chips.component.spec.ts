import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { DateRange } from '../../utils/period-filter';
import { PeriodChipsComponent } from './period-chips.component';

describe('PeriodChipsComponent', () => {
  let fixture: ComponentFixture<PeriodChipsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [PeriodChipsComponent] });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    fixture = TestBed.createComponent(PeriodChipsComponent);
    fixture.componentRef.setInput('period', 'custom');
    fixture.componentRef.setInput('from', '2026-11-01');
    fixture.componentRef.setInput('to', '2026-11-30');
    fixture.detectChanges();
  });

  it('o "Aplicar" do personalizado envia pelo submit do DOM, sem submit nativo', () => {
    const applied: DateRange[] = [];
    fixture.componentInstance.rangeApply.subscribe((range) => applied.push(range));
    const form = fixture.nativeElement.querySelector('form.filters-custom') as HTMLFormElement;
    const event = new Event('submit', { cancelable: true });
    form.dispatchEvent(event);
    expect(event.defaultPrevented).toBeTrue();
    expect(applied).toEqual([{ inicio: '2026-11-01', fim: '2026-11-30' }]);
  });
});
