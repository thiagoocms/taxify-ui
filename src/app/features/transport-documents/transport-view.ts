import { apiErrorCode, apiErrorMessage, httpStatusOf } from '../../core/models/api-error.model';
import { FiscalDocumentStatus } from '../../core/models/fiscal-xml.model';
import {
  CTE_ROLE_LABELS,
  CTE_SOURCE_LABELS,
  CTE_SOURCE_MODE_LABELS,
  CTE_STATUS_LABELS,
  CteRole,
  TRANSPORT_ERROR_FALLBACKS,
  TransportDocumentSummaryDTO,
  TransportParticipantDTO,
  TransportSourceDTO,
} from '../../core/models/transport-document.model';
import { formatDocument } from '../../shared/utils/document-mask';
import { formatLocalDate } from '../../shared/utils/format';

/** Regras de exibição do CT-e (funções puras). Nada de regra fiscal: só texto e ordem do que o backend mandou. */

/** Papéis da empresa, o principal primeiro. */
export function orderedRoles(roles: readonly CteRole[] | null | undefined, primary: CteRole | null | undefined): CteRole[] {
  const list = [...new Set(roles ?? [])];
  if (primary && !list.includes(primary)) list.push(primary);
  return list.sort((a, b) => Number(b === primary) - Number(a === primary));
}

export function roleLabel(role: string | null | undefined): string {
  return role ? ((CTE_ROLE_LABELS as Record<string, string>)[role] ?? role) : '—';
}

export function statusLabel(status: FiscalDocumentStatus | null | undefined): string {
  return status ? CTE_STATUS_LABELS[status] : '—';
}

/** "PE → SP"; só uma UF vira "PE → —". Sem as duas, "—". */
export function routeText(origin: string | null | undefined, destination: string | null | undefined): string {
  if (!origin && !destination) return '—';
  return `${origin || '—'} → ${destination || '—'}`;
}

/** "3 NF-e transportadas · 2 no Taxify"; "Nenhuma NF-e informada" quando não há. */
export function nfeRefsText(row: Pick<TransportDocumentSummaryDTO, 'nfeRefCount' | 'linkedNfeCount'>): string {
  const total = row.nfeRefCount ?? 0;
  if (!total) return 'Nenhuma NF-e informada';
  const linked = row.linkedNfeCount ?? 0;
  const base = `${total} ${total === 1 ? 'NF-e transportada' : 'NF-e transportadas'}`;
  return linked ? `${base} · ${linked} no Taxify` : `${base} · nenhuma no Taxify`;
}

/** Nome e documento do participante (o CPF já vem mascarado da API; a máscara de CNPJ é só de exibição). */
export function participantLine(participant: TransportParticipantDTO | null | undefined): string {
  if (!participant) return '—';
  const name = participant.name?.trim();
  const document = participant.document ? formatDocument(participant.document) : '';
  return [name, document].filter(Boolean).join(' · ') || '—';
}

/** Descrição pronta do backend; sem ela, o próprio código; sem nenhum dos dois, traço. Nada é montado no front. */
export function describedCode(label: string | null | undefined, code: string | null | undefined): string {
  return label?.trim() || code?.trim() || '—';
}

export interface SourceBadgeView {
  label: string;
  /** Dica do selo: "SEFAZ · pela distribuição da SEFAZ · primeira vez em 29/11/2026". */
  title: string;
}

/** Selos de origem do CT-e, na ordem do backend, sem repetir a origem. Sem origens, lista vazia (nada é inventado). */
export function sourceBadges(sources: readonly TransportSourceDTO[] | null | undefined): SourceBadgeView[] {
  const seen = new Set<string>();
  const badges: SourceBadgeView[] = [];
  for (const item of sources ?? []) {
    if (!item?.source || seen.has(item.source)) continue;
    seen.add(item.source);
    const label = (CTE_SOURCE_LABELS as Record<string, string>)[item.source] ?? item.source;
    const parts = [label];
    const mode = item.mode ? CTE_SOURCE_MODE_LABELS[item.mode] : null;
    if (mode) parts.push(mode);
    if (item.firstSeenAt) parts.push(`primeira vez em ${formatLocalDate(item.firstSeenAt)}`);
    badges.push({ label, title: parts.join(' · ') });
  }
  return badges;
}

/** Aviso de "dados resumidos" (CT-e copiado sem a leitura completa do XML). */
export const SUMMARY_ONLY_NOTICE =
  'Dados resumidos: este CT-e foi copiado sem a leitura completa do XML. Papéis, tomador, rota e NF-e transportadas podem estar incompletos.';

/**
 * Texto do erro da tela de CT-e: a `message` da API quando vier; senão o texto de reserva do `code`; senão um texto
 * por situação (sem conexão, 404, outro).
 */
export function transportErrorText(error: unknown): string {
  const message = apiErrorMessage(error);
  if (message) return message;
  const code = apiErrorCode(error);
  if (code && TRANSPORT_ERROR_FALLBACKS[code]) return TRANSPORT_ERROR_FALLBACKS[code];
  const status = httpStatusOf(error);
  if (status === 0) return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente de novo.';
  if (status === 404) return 'CT-e não encontrado.';
  return 'Não foi possível carregar os CT-e. Tente de novo.';
}
