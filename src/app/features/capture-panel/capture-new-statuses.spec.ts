import { convertToParamMap } from '@angular/router';
import {
  CAPTURE_STATUS_HINTS,
  CAPTURE_STATUS_LABELS,
  CAPTURE_STATUS_ORDER,
  CAPTURE_STATUS_TONES,
  CapturePanelRowDTO,
  CaptureStatus,
} from '../../core/models/capture-panel.model';
import { filterFromParams } from './capture-url';
import { CAPTURE_STATUS_ICONS, needsCertificate } from './capture-view';

const NEW_STATUSES: CaptureStatus[] = ['NOT_APPLICABLE', 'INCOMPLETE_REGISTRATION'];

describe('situações "Não se aplica" e "Cadastro incompleto"', () => {
  it('têm rótulo, descrição, ícone e lugar na ordem (texto, não só cor)', () => {
    for (const status of NEW_STATUSES) {
      expect(CAPTURE_STATUS_ORDER).toContain(status);
      expect(CAPTURE_STATUS_LABELS[status]).toBeTruthy();
      expect(CAPTURE_STATUS_HINTS[status]).toBeTruthy();
      expect(CAPTURE_STATUS_ICONS[status]).toBeTruthy();
    }
    expect(CAPTURE_STATUS_LABELS.NOT_APPLICABLE).toBe('Não se aplica');
    expect(CAPTURE_STATUS_LABELS.INCOMPLETE_REGISTRATION).toBe('Cadastro incompleto');
    expect(CAPTURE_STATUS_HINTS.INCOMPLETE_REGISTRATION).toContain('UF');
  });

  it('"Não se aplica" é neutro e "Cadastro incompleto" é aviso', () => {
    expect(CAPTURE_STATUS_TONES.NOT_APPLICABLE).toBe('');
    expect(CAPTURE_STATUS_TONES.INCOMPLETE_REGISTRATION).toBe('warn');
  });

  it('o filtro situacao= da URL aceita os dois valores', () => {
    const filter = filterFromParams(convertToParamMap({ situacao: ['INCOMPLETE_REGISTRATION', 'NOT_APPLICABLE', 'XYZ'] }), 'firm');
    expect(filter.situacao).toEqual(['NOT_APPLICABLE', 'INCOMPLETE_REGISTRATION']);
  });

  it('não pedem certificado nem ação de corrigir', () => {
    const row = (status: string) =>
      ({ status, channels: { SIEG: { status: 'EM_DIA' }, SEFAZ: { status }, ADN: { status }, SEFAZ_CTE: { status } } }) as unknown as CapturePanelRowDTO;
    expect(needsCertificate(row('NOT_APPLICABLE'))).toBeFalse();
    expect(needsCertificate(row('INCOMPLETE_REGISTRATION'))).toBeFalse();
  });
});
