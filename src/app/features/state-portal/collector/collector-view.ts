import { CollectorPingReply } from '../../../core/models/state-portal-contract';
import { formatDateTimeIso } from '../state-portal-view';

/** Textos da tela da extensão (F-PES-04). */

export const START_CONFIRM =
  'A extensão vai abrir o e-Fisco no seu Chrome (login com o seu certificado) e, na sessão que você abrir, consultar e baixar as saídas das empresas vinculadas, uma requisição por vez e com pelo menos 2,5 s entre elas, até a cota do dia do escritório.\n\nVocê só confirma o captcha da SEFAZ quando a janela aparecer. Ela nunca resolve captcha.';

export interface ExtensionStatusView {
  tone: 'ok' | 'warn' | 'danger' | 'info';
  icon: string;
  title: string;
  detail: string;
}

/** Estado da extensão a partir do ping (ou do motivo de não responder). */
export function extensionStatusView(
  ping: CollectorPingReply | null,
  problem: 'NOT_INSTALLED' | 'NO_REPLY' | 'REFUSED' | null,
): ExtensionStatusView {
  if (!ping) {
    if (problem === 'NO_REPLY') {
      return { tone: 'warn', icon: 'circle-xmark', title: 'A extensão não respondeu', detail: 'Confira em chrome://extensions se ela está ativa e tente de novo.' };
    }
    if (problem === 'REFUSED') {
      return { tone: 'danger', icon: 'circle-xmark', title: 'A extensão recusou a conexão', detail: 'Ela só aceita o endereço oficial do Taxify. Abra o Taxify pelo endereço de sempre.' };
    }
    return {
      tone: 'warn',
      icon: 'circle-minus',
      title: 'Extensão não encontrada neste navegador',
      detail: 'A coleta automática só funciona no Google Chrome com a extensão "Taxify Coletor e-Fisco" instalada. Veja o guia.',
    };
  }
  if (ping.running) {
    return { tone: 'info', icon: 'circle-info', title: `Coletando agora (versão ${ping.version})`, detail: ping.progress ?? 'Rodada em andamento.' };
  }
  if (ping.connected) {
    return { tone: 'ok', icon: 'circle-check', title: `Conectada (versão ${ping.version})`, detail: ping.lastSummary ?? 'Pronta para as rodadas agendadas.' };
  }
  return { tone: 'warn', icon: 'xmark', title: `Instalada, mas desconectada (versão ${ping.version})`, detail: 'Clique em "Importar saídas de PE" para conectar e começar.' };
}

/** "Lida em 05/12/2026 06:40 · 170 empresas do Taxify vinculadas · 13 vinculadas que não estão no Taxify". */
export function linkedStatusText(list: { readAt: string | null; status: string; matchedCount: number; unmatchedCount: number } | null): string {
  if (!list || !list.readAt) return 'A lista de empresas vinculadas ao contador ainda não foi lida.';
  const parts = [`Lida em ${formatDateTimeIso(list.readAt)}`, `${list.matchedCount} empresas do Taxify vinculadas`];
  if (list.unmatchedCount) parts.push(`${list.unmatchedCount} vinculadas que não estão no Taxify`);
  let text = parts.join(' · ');
  if (list.status === 'ERROR') text += '. A última leitura falhou: vale a lista anterior.';
  if (list.status === 'BLOCKED') text += '. A última leitura foi barrada pelo portal (sem contorno): vale a lista anterior.';
  return text;
}
