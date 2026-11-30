import { ObligationSettingDTO, ObligationSettingSaveDTO, ObligationTypeDTO, SETTING_MODE_LABELS, SettingMode } from '../../../core/models/obligation-catalog.model';

/** Ajuste de obrigação por empresa (FM-RN-03): regras de exibição e montagem do corpo, funções puras. */

export interface SettingRow {
  obligationCode: string;
  name: string;
  modeText: string;
  fromText: string;
  setting: ObligationSettingDTO;
}

/** "2026-11" → "11/2026". */
export function competenceText(competence: string): string {
  const match = /^(\d{4})-(\d{2})/.exec(competence ?? '');
  return match ? `${match[2]}/${match[1]}` : competence || '—';
}

/** Linhas da lista: nome da obrigação pelo catálogo (sem ele, o código), mais novas primeiro dentro de cada código. */
export function settingRows(settings: ObligationSettingDTO[], catalog: ObligationTypeDTO[]): SettingRow[] {
  const names = new Map(catalog.map((type) => [type.code, type.name]));
  return [...settings]
    .sort((a, b) => a.obligationCode.localeCompare(b.obligationCode) || b.fromCompetence.localeCompare(a.fromCompetence))
    .map((setting) => ({
      obligationCode: setting.obligationCode,
      name: names.get(setting.obligationCode) ?? setting.obligationCode,
      modeText: SETTING_MODE_LABELS[setting.mode] ?? setting.mode,
      fromText: `a partir de ${competenceText(setting.fromCompetence)}`,
      setting,
    }));
}

export type SettingBuild = { ok: true; body: ObligationSettingSaveDTO } | { ok: false; message: string };

/** Corpo do PUT para aplicar um ajuste novo. */
export function buildSettingBody(code: string, mode: string, fromCompetence: string): SettingBuild {
  if (!code) return { ok: false, message: 'Escolha a obrigação.' };
  if (mode !== 'ALWAYS' && mode !== 'NEVER') return { ok: false, message: 'Escolha se a obrigação sempre ou nunca se aplica.' };
  if (!/^\d{4}-\d{2}$/.test(fromCompetence)) return { ok: false, message: 'Informe a competência inicial.' };
  return { ok: true, body: { obligationCode: code, mode: mode as SettingMode, fromCompetence } };
}

/** Corpo do PUT que remove o ajuste que começa na competência. */
export function buildRemoveBody(setting: ObligationSettingDTO): ObligationSettingSaveDTO {
  return { obligationCode: setting.obligationCode, mode: null, fromCompetence: setting.fromCompetence };
}
