import { Pipe, PipeTransform } from '@angular/core';
import { formatLocalDate, formatLocalDateTime, formatLocalDayMonthTime, formatLocalMonthYear, formatLocalTime } from '../utils/format';

export type DisplayDateStyle = 'date' | 'datetime' | 'time' | 'daymonthtime' | 'monthyear';

/**
 * Único jeito de exibir data/hora nos templates (substitui o `date` do Angular, que usa o fuso do navegador).
 * Sempre America/Recife; string sem offset já é hora local e sai como está. Vazio vira "—" (hora: "").
 */
@Pipe({ name: 'displayDate' })
export class DisplayDatePipe implements PipeTransform {
  transform(value: string | null | undefined, style: DisplayDateStyle = 'datetime'): string {
    switch (style) {
      case 'date':
        return formatLocalDate(value);
      case 'monthyear':
        return formatLocalMonthYear(value);
      case 'time':
        return formatLocalTime(value);
      case 'daymonthtime':
        return formatLocalDayMonthTime(value);
      default:
        return formatLocalDateTime(value);
    }
  }
}
