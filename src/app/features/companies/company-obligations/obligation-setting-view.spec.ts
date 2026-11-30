import { ObligationSettingDTO, ObligationTypeDTO } from '../../../core/models/obligation-catalog.model';
import { buildRemoveBody, buildSettingBody, competenceText, settingRows } from './obligation-setting-view';

describe('obligation-setting-view', () => {
  const catalog = [{ code: 'DCTFWEB', name: 'DCTFWeb' } as ObligationTypeDTO];
  const settings: ObligationSettingDTO[] = [
    { obligationCode: 'DCTFWEB', mode: 'ALWAYS', fromCompetence: '2026-11' },
    { obligationCode: 'DCTFWEB', mode: 'NEVER', fromCompetence: '2027-03' },
    { obligationCode: 'OUTRA', mode: 'NEVER', fromCompetence: '2026-01' },
  ];

  it('linhas: nome pelo catálogo (ou o código), mais nova primeiro', () => {
    const rows = settingRows(settings, catalog);
    expect(rows.map((r) => `${r.name}:${r.fromText}`)).toEqual([
      'DCTFWeb:a partir de 03/2027',
      'DCTFWeb:a partir de 11/2026',
      'OUTRA:a partir de 01/2026',
    ]);
    expect(rows[0].modeText).toBe('Nunca se aplica');
    expect(rows[1].modeText).toBe('Sempre se aplica');
  });

  it('competência em texto', () => {
    expect(competenceText('2026-11')).toBe('11/2026');
  });

  it('corpo de aplicar exige obrigação, regra e competência', () => {
    expect(buildSettingBody('', 'ALWAYS', '2026-11')).toEqual({ ok: false, message: jasmine.any(String) });
    expect(buildSettingBody('DCTFWEB', '', '2026-11').ok).toBeFalse();
    expect(buildSettingBody('DCTFWEB', 'ALWAYS', '').ok).toBeFalse();
    expect(buildSettingBody('DCTFWEB', 'ALWAYS', '2026-11')).toEqual({
      ok: true,
      body: { obligationCode: 'DCTFWEB', mode: 'ALWAYS', fromCompetence: '2026-11' },
    });
  });

  it('remover envia mode null com a competência do ajuste', () => {
    expect(buildRemoveBody(settings[0])).toEqual({ obligationCode: 'DCTFWEB', mode: null, fromCompetence: '2026-11' });
  });
});
