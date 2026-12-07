import { DisplayDatePipe } from './display-date.pipe';

describe('DisplayDatePipe', () => {
  const pipe = new DisplayDatePipe();

  it('formata no horário de Recife', () => {
    expect(pipe.transform('2026-12-08T01:30:00Z')).toBe('07/12/2026 22:30');
    expect(pipe.transform('2026-12-07T10:35:00-03:00', 'time')).toBe('10:35');
    expect(pipe.transform('2026-12-07T10:35:00', 'datetime')).toBe('07/12/2026 10:35');
    expect(pipe.transform('2026-12-09', 'date')).toBe('09/12/2026');
    expect(pipe.transform('2026-12-01', 'monthyear')).toBe('12/2026');
    expect(pipe.transform(null)).toBe('—');
  });
});
