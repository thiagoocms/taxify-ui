import { inject, Injectable, NgZone } from '@angular/core';
import { COLLECTOR_EXTENSION_ID, COLLECTOR_MESSAGES, CollectorConnectMessage, CollectorPingReply } from '../models/state-portal-contract';

/** API mínima do `chrome.runtime` que a página usa (`externally_connectable`). */
interface ChromeRuntimeLike {
  sendMessage(extensionId: string, message: unknown, callback: (reply: unknown) => void): void;
  lastError?: { message?: string };
}

export type ExtensionReply<T> = { ok: true; value: T } | { ok: false; reason: 'NOT_INSTALLED' | 'NO_REPLY' | 'REFUSED'; message: string | null };

const TIMEOUT_MS = 4000;

function runtime(): ChromeRuntimeLike | null {
  const chromeGlobal = (globalThis as { chrome?: { runtime?: ChromeRuntimeLike } }).chrome;
  return chromeGlobal?.runtime && typeof chromeGlobal.runtime.sendMessage === 'function' ? chromeGlobal.runtime : null;
}

/**
 * Ponte com a extensão "Taxify Coletor e-Fisco" (PES-RN-23): a página do Taxify entrega o token do coletor por
 * `chrome.runtime.sendMessage(ID, …)`. Só funciona no Chrome com a extensão instalada; a extensão aceita mensagens só
 * do domínio do Taxify. O token nunca é guardado pela página (nem em `localStorage`).
 */
@Injectable({ providedIn: 'root' })
export class CollectorExtensionService {
  readonly extensionId = COLLECTOR_EXTENSION_ID;
  private readonly zone = inject(NgZone);

  /** Sem a API (outro navegador ou extensão ausente), `NOT_INSTALLED`. */
  send<T>(message: unknown): Promise<ExtensionReply<T>> {
    const api = runtime();
    if (!api || !this.extensionId) {
      return Promise.resolve({ ok: false, reason: 'NOT_INSTALLED', message: null });
    }
    return new Promise((resolve) => {
      let settled = false;
      const timer = this.zone.runOutsideAngular(() =>
        setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve({ ok: false, reason: 'NO_REPLY', message: null });
          }
        }, TIMEOUT_MS),
      );
      try {
        api.sendMessage(this.extensionId, message, (reply: unknown) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (api.lastError || reply == null) {
            resolve({ ok: false, reason: 'NOT_INSTALLED', message: api.lastError?.message ?? null });
            return;
          }
          const body = reply as { ok?: boolean; error?: string };
          resolve(body.ok ? { ok: true, value: reply as T } : { ok: false, reason: 'REFUSED', message: body.error ?? null });
        });
      } catch {
        settled = true;
        clearTimeout(timer);
        resolve({ ok: false, reason: 'NOT_INSTALLED', message: null });
      }
    });
  }

  ping(): Promise<ExtensionReply<CollectorPingReply>> {
    return this.send<CollectorPingReply>({ type: COLLECTOR_MESSAGES.ping });
  }

  connect(token: string, expiresAt: string, start: boolean): Promise<ExtensionReply<CollectorPingReply>> {
    const message: CollectorConnectMessage = { type: COLLECTOR_MESSAGES.connect, token, expiresAt, start };
    return this.send<CollectorPingReply>(message);
  }

  disconnect(): Promise<ExtensionReply<CollectorPingReply>> {
    return this.send<CollectorPingReply>({ type: COLLECTOR_MESSAGES.disconnect });
  }

  /** "Parar" (mesmo efeito do botão da extensão: `STOPPED_BY_USER`). */
  stop(): Promise<ExtensionReply<CollectorPingReply>> {
    return this.send<CollectorPingReply>({ type: COLLECTOR_MESSAGES.stop });
  }
}
