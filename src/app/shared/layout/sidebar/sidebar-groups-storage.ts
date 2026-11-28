import { MENU_GROUP_IDS, MenuGroupId } from './sidebar-menu';

/** Estado de abrir/fechar de cada grupo: só o que o usuário escolheu (MENU-RN-05). */
export type GroupStates = Partial<Record<MenuGroupId, boolean>>;

export function sidebarStorageKey(userId: string): string {
  return `taxify.sidebar.groups.v1.${userId}`;
}

/** Texto gravado para estados. Qualquer coisa fora do formato (JSON inválido, id desconhecido, não booleano) é ignorada. */
export function parseGroupStates(raw: string | null): GroupStates {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
    const states: GroupStates = {};
    for (const id of MENU_GROUP_IDS) {
      const stored = (value as Record<string, unknown>)[id];
      if (typeof stored === 'boolean') states[id] = stored;
    }
    return states;
  } catch {
    return {};
  }
}

/** Lê do `localStorage`; storage indisponível ou lançando erro = sem preferência (nunca quebra a tela). */
export function readGroupStates(userId: string | null): GroupStates {
  if (!userId) return {};
  try {
    return parseGroupStates(localStorage.getItem(sidebarStorageKey(userId)));
  } catch {
    return {};
  }
}

/** Grava só os ids conhecidos com booleano; erro de storage (modo privado, cota) é engolido, sem log. */
export function writeGroupStates(userId: string | null, states: GroupStates): void {
  if (!userId) return;
  try {
    const clean: GroupStates = {};
    for (const id of MENU_GROUP_IDS) {
      const value = states[id];
      if (typeof value === 'boolean') clean[id] = value;
    }
    localStorage.setItem(sidebarStorageKey(userId), JSON.stringify(clean));
  } catch {
    // preferência é conveniência: segue sem gravar
  }
}
