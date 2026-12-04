import { CollectorPingReply } from '../../../core/models/state-portal-contract';

export type IndicatorAction = 'start' | 'menu' | 'install';

export interface IndicatorView {
  /** "e-Fisco: conectado · importando 12/38". */
  label: string;
  tone: 'ok' | 'info' | 'warn' | 'danger' | 'neutral';
  action: IndicatorAction;
  /** Nome acessível do botão (diz o que o clique faz). */
  ariaLabel: string;
}

/** "10:42" de um ISO com fuso (já no horário de Recife), sem conversão. */
export function clockOf(iso: string | null | undefined): string | null {
  const match = /T(\d{2}):(\d{2})/.exec(iso ?? '');
  return match ? `${match[1]}:${match[2]}` : null;
}

/**
 * Indicador do e-Fisco na barra do topo (decisão do Tony, 04/12): conectado e importando, em dia, sessão expirada,
 * desconectado ou instalar a extensão. Só texto; o estado vem do ping da extensão.
 */
export function indicatorView(ping: CollectorPingReply | null, notInstalled: boolean): IndicatorView {
  if (!ping) {
    return notInstalled
      ? { label: 'e-Fisco: instalar extensão', tone: 'neutral', action: 'install', ariaLabel: 'e-Fisco: instalar a extensão do Chrome (abre o guia)' }
      : { label: 'e-Fisco: extensão sem resposta', tone: 'warn', action: 'install', ariaLabel: 'e-Fisco: a extensão não respondeu (abre o guia)' };
  }
  if (ping.running) {
    const count = ping.progressTotal ? ` · importando ${ping.progressDone ?? 0}/${ping.progressTotal}` : ' · importando';
    return { label: `e-Fisco: conectado${count}`, tone: 'info', action: 'menu', ariaLabel: `e-Fisco: conectado${count}. Abre o progresso e o botão Parar` };
  }
  if (ping.session === 'EXPIRED') {
    return { label: 'e-Fisco: sessão expirada', tone: 'danger', action: 'start', ariaLabel: 'e-Fisco: sessão expirada. Clique para entrar e confirmar o captcha' };
  }
  if (!ping.connected) {
    return { label: 'e-Fisco: desconectado', tone: 'warn', action: 'start', ariaLabel: 'e-Fisco: desconectado. Clique para conectar e importar as saídas de PE' };
  }
  const time = clockOf(ping.lastOkAt);
  if (ping.mode === 'CATCH_UP') {
    return { label: `e-Fisco: conectado · carga pendente${time ? ' · ' + time : ''}`, tone: 'warn', action: 'menu', ariaLabel: 'e-Fisco: conectado, ainda há dias atrasados. Abre o progresso' };
  }
  return {
    label: time ? `e-Fisco: em dia · ${time}` : 'e-Fisco: conectado',
    tone: 'ok',
    action: 'menu',
    ariaLabel: `e-Fisco: ${time ? 'em dia, última importação às ' + time : 'conectado'}. Abre o progresso`,
  };
}
