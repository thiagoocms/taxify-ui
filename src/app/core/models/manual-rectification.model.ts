import { ApiErrorBody } from './api-error.model';

/** Retificação unitária: o analista corrige os códigos de um item direto na nota (spec 2026-12-30-retificacao-unitaria-nota). */

export type RectificationField =
  | 'CFOP'
  | 'NCM'
  | 'ORIGEM'
  | 'CST_ICMS'
  | 'CSOSN'
  | 'ALIQUOTA_ICMS'
  | 'CEST'
  | 'CST_IPI'
  | 'ALIQUOTA_IPI'
  | 'CST_PIS'
  | 'ALIQUOTA_PIS'
  | 'CST_COFINS'
  | 'ALIQUOTA_COFINS'
  | 'CST_IBSCBS'
  | 'CLASS_TRIB';

export type RectificationOrigin = 'EMITIDO' | 'REGRA' | 'MANUAL';
export type RectificationBlockReason =
  | 'CANCELADA'
  | 'PROPRIA'
  | 'NAO_NFE'
  | 'SEM_XML'
  | 'BLOQUEADO'
  | 'SEM_PERMISSAO'
  | 'DESLIGADA';
export type RuleScope = 'FORNECEDOR' | 'GERAL';
export type ConflictDecision = 'MANTER_MANUAL' | 'USAR_REGRA';
export type RectificationAction = 'CORRIGIDO' | 'ALTERADO' | 'DESFEITO' | 'CONFLITO_MANTIDO' | 'CONFLITO_REGRA';

export interface FieldConflict {
  valorRegra: string;
  regraAtualizadaEm: string | null;
}

export interface RectificationFieldState {
  campo: RectificationField;
  rotulo: string;
  emitido: string | null;
  regra: string | null;
  manual: string | null;
  efetivo: string | null;
  origem: RectificationOrigin;
  sobrepoeRegra: boolean;
  conflito: FieldConflict | null;
  editavel: boolean;
  motivoNaoEditavel?: string | null;
  opcoes: string[];
  corrigidoPor?: string | null;
  corrigidoEm?: string | null;
  motivo?: string | null;
}

export interface RectificationItemState {
  numeroItem: number;
  codigo: string;
  descricao?: string | null;
  regraId: string | null;
  regraEscopo: RuleScope | null;
  campos: RectificationFieldState[];
}

export interface RectificationState {
  documentId: string;
  versao: number;
  podeEditar: boolean;
  motivoNaoEditavel: RectificationBlockReason | null;
  podeAplicarNaRegra: boolean;
  lookbackDays: number;
  retificada: boolean;
  retificadaManualmente: boolean;
  conflitos: number;
  ultimaAlteracao: { usuarioNome: string; em: string; motivo: string } | null;
  itens: RectificationItemState[];
}

export interface RectificationChange {
  numeroItem: number;
  campo: RectificationField;
  /** `null` desfaz o campo. */
  valor: string | null;
}

export interface ManualRectificationInput {
  versao: number;
  motivo: string;
  alteracoes: RectificationChange[];
  aplicarNaRegra?: number[];
}

export interface UndoAllInput {
  versao: number;
  motivo: string;
}

export interface ConflictDecisionItem {
  numeroItem: number;
  campo: RectificationField;
  decisao: ConflictDecision;
}

export interface ResolveConflictsInput {
  versao: number;
  motivo: string;
  decisoes: ConflictDecisionItem[];
}

export interface RectificationEvent {
  id: string;
  acao: RectificationAction;
  numeroItem: number;
  codigo: string;
  campo: RectificationField;
  rotulo: string;
  valorEmitido: string | null;
  valorAntes: string | null;
  valorDepois: string | null;
  valorRegra: string | null;
  motivo: string;
  regraAtualizada: boolean;
  usuarioNome: string;
  em: string;
}

export const MANUAL_RECTIFICATION_ERRORS = {
  reasonRequired: 'error.fiscalXml.manualRectification.reason.required',
  valueInvalid: 'error.fiscalXml.manualRectification.value.invalid',
  notWritable: 'error.fiscalXml.manualRectification.field.not.writable',
  sameValue: 'error.fiscalXml.manualRectification.same.value',
  ruleCfopRequired: 'error.fiscalXml.manualRectification.rule.cfop.required',
  ruleForbidden: 'error.fiscalXml.manualRectification.rule.forbidden',
  disabled: 'error.fiscalXml.manualRectification.disabled',
  itemNotFound: 'error.fiscalXml.manualRectification.item.not.found',
  notAllowed: 'error.fiscalXml.manualRectification.not.allowed',
  versionConflict: 'error.fiscalXml.manualRectification.version.conflict',
  noConflict: 'error.fiscalXml.manualRectification.no.conflict',
} as const;

/** Textos de reserva (pt) por code, para quando a API não manda a `message`. */
export const MANUAL_RECTIFICATION_FALLBACK: Record<string, string> = {
  [MANUAL_RECTIFICATION_ERRORS.reasonRequired]: 'Informe o motivo da correção (de 10 a 500 caracteres).',
  [MANUAL_RECTIFICATION_ERRORS.valueInvalid]: 'Valor inválido para o campo.',
  [MANUAL_RECTIFICATION_ERRORS.notWritable]: 'Este campo não pode receber este valor sem mudar a estrutura do XML.',
  [MANUAL_RECTIFICATION_ERRORS.sameValue]: 'O campo já está com este valor.',
  [MANUAL_RECTIFICATION_ERRORS.ruleCfopRequired]: 'Para criar a regra do produto, corrija também o CFOP de entrada.',
  [MANUAL_RECTIFICATION_ERRORS.ruleForbidden]:
    'Você não tem permissão para alterar regras fiscais. Salve sem "aplicar às próximas notas".',
  [MANUAL_RECTIFICATION_ERRORS.disabled]: 'A correção manual não está disponível para este escritório.',
  [MANUAL_RECTIFICATION_ERRORS.itemNotFound]: 'Item não encontrado nesta nota.',
  [MANUAL_RECTIFICATION_ERRORS.notAllowed]: 'Esta nota não pode ser corrigida.',
  [MANUAL_RECTIFICATION_ERRORS.versionConflict]: 'Outro usuário alterou esta nota agora há pouco. Recarregue e confira.',
  [MANUAL_RECTIFICATION_ERRORS.noConflict]: 'Este campo não tem conflito com a regra.',
};

export const REASON_MIN = 10;
export const REASON_MAX = 500;

export const BLOCK_REASON_TEXT: Record<RectificationBlockReason, string> = {
  CANCELADA: 'Nota cancelada: não pode ser corrigida.',
  PROPRIA: 'Nota emitida pela própria empresa: corrija com uma carta de correção (CC-e).',
  NAO_NFE: 'Só NF-e pode ser corrigida por aqui.',
  SEM_XML: 'O XML original está indisponível.',
  BLOQUEADO: 'O escritório está em somente leitura.',
  SEM_PERMISSAO: 'Você não tem permissão para corrigir notas.',
  DESLIGADA: 'Correção manual não liberada.',
};

export const ACTION_LABELS: Record<RectificationAction, string> = {
  CORRIGIDO: 'Corrigido',
  ALTERADO: 'Alterado',
  DESFEITO: 'Desfeito',
  CONFLITO_MANTIDO: 'Correção mantida',
  CONFLITO_REGRA: 'Regra adotada',
};

/** O botão e a ação só existem quando o backend liberou a edição (flag desligada vem `DESLIGADA`). */
export function canShowEdit(state: RectificationState | null): boolean {
  return !!state && state.podeEditar;
}

/** Texto sobre por que a nota não edita; `null` quando nada deve ser dito (flag desligada some em silêncio). */
export function blockedNotice(state: RectificationState | null): string | null {
  if (!state || state.podeEditar || !state.motivoNaoEditavel || state.motivoNaoEditavel === 'DESLIGADA') {
    return null;
  }
  return BLOCK_REASON_TEXT[state.motivoNaoEditavel];
}

/** A tela só mostra algo da retificação manual quando há o que ver ou o que fazer. */
export function hasManualContent(state: RectificationState | null): boolean {
  return !!state && (state.podeEditar || state.retificadaManualmente || state.conflitos > 0);
}

/** Tira a máscara que a tela aceita (NCM com pontos) e espaços; o backend recebe só dígitos. */
export function normalizeFieldValue(field: RectificationField, raw: string): string {
  const value = raw.trim();
  if (field === 'NCM' || field === 'CEST') {
    return value.replace(/[.\-\s]/g, '');
  }
  return value;
}

export function reasonValid(reason: string): boolean {
  const length = reason.trim().length;
  return length >= REASON_MIN && length <= REASON_MAX;
}

export function fieldKey(numeroItem: number, campo: RectificationField): string {
  return `${numeroItem}|${campo}`;
}

/** Rascunho do editor: valor digitado (string) ou `null` (desfazer o campo). Campo ausente = sem mudança. */
export type Drafts = Record<string, string | null>;

/** Monta as alterações do PUT a partir do rascunho, descartando o que não muda o valor efetivo. */
export function buildChanges(state: RectificationState, drafts: Drafts): RectificationChange[] {
  const changes: RectificationChange[] = [];
  for (const item of state.itens) {
    for (const field of item.campos) {
      const key = fieldKey(item.numeroItem, field.campo);
      if (!(key in drafts)) {
        continue;
      }
      const draft = drafts[key];
      if (draft === null) {
        if (field.origem === 'MANUAL') {
          changes.push({ numeroItem: item.numeroItem, campo: field.campo, valor: null });
        }
        continue;
      }
      const value = normalizeFieldValue(field.campo, draft);
      if (value && value !== (field.efetivo ?? '')) {
        changes.push({ numeroItem: item.numeroItem, campo: field.campo, valor: value });
      }
    }
  }
  return changes;
}

/** Itens que podem ir para a regra do produto: têm mudança de valor (não só desfazer). */
export function itemsWithValueChange(changes: RectificationChange[]): number[] {
  return [...new Set(changes.filter((c) => c.valor !== null).map((c) => c.numeroItem))].sort((a, b) => a - b);
}

/** Conflitos abertos, na ordem da nota, para a tela de decisão. */
export function openConflicts(state: RectificationState | null): { item: RectificationItemState; field: RectificationFieldState }[] {
  const list: { item: RectificationItemState; field: RectificationFieldState }[] = [];
  for (const item of state?.itens ?? []) {
    for (const field of item.campos) {
      if (field.conflito) {
        list.push({ item, field });
      }
    }
  }
  return list;
}

export function conflictNotice(count: number): string {
  return `${count} campo(s) corrigido(s) manualmente divergem da regra do produto alterada depois. Decida se mantém a correção ou usa a regra.`;
}

/** Mensagem do erro: a da API quando vier, senão o texto de reserva pelo code. */
export function manualErrorMessage(body: ApiErrorBody | null): string | null {
  if (!body) {
    return null;
  }
  if (typeof body.message === 'string' && body.message.trim()) {
    return body.message;
  }
  return (body.code && MANUAL_RECTIFICATION_FALLBACK[body.code]) || null;
}

/** Erro que pertence a um campo (`numeroItem` + `campo` no topo do corpo): a tela marca o campo. */
export function fieldErrorOf(body: ApiErrorBody | null): { key: string; message: string } | null {
  const numeroItem = body?.['numeroItem'];
  const campo = body?.['campo'];
  if (!body || typeof numeroItem !== 'number' || typeof campo !== 'string') {
    return null;
  }
  return { key: fieldKey(numeroItem, campo as RectificationField), message: manualErrorMessage(body) ?? 'Valor inválido.' };
}

export function versionConflictOf(body: ApiErrorBody | null): number | null {
  if (body?.code !== MANUAL_RECTIFICATION_ERRORS.versionConflict) {
    return null;
  }
  return typeof body['versaoAtual'] === 'number' ? (body['versaoAtual'] as number) : -1;
}

/** Selo exibido por campo: de onde vem o valor efetivo. */
export function originLabel(field: RectificationFieldState): string {
  switch (field.origem) {
    case 'MANUAL':
      return field.sobrepoeRegra ? 'Corrigido manualmente (sobrepõe a regra)' : 'Corrigido manualmente';
    case 'REGRA':
      return 'Pela regra';
    default:
      return 'Como emitido';
  }
}
