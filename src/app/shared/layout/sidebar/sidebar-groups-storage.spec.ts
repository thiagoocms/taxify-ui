import { parseGroupStates, readGroupStates, sidebarStorageKey, writeGroupStates } from './sidebar-groups-storage';

describe('estado dos grupos do menu (localStorage)', () => {
  afterEach(() => localStorage.removeItem(sidebarStorageKey('u-101')));

  it('chave por usuário', () => {
    expect(sidebarStorageKey('u-101')).toBe('taxify.sidebar.groups.v1.u-101');
  });

  it('CT-MENU-07: JSON inválido = sem preferência; valor não booleano e id desconhecido são ignorados', () => {
    expect(parseGroupStates('{lixo')).toEqual({});
    expect(parseGroupStates('[true]')).toEqual({});
    expect(parseGroupStates('{"documents":"sim","xpto":false,"reform":false}')).toEqual({ reform: false });
    expect(parseGroupStates(null)).toEqual({});
  });

  it('CT-MENU-05: grava e lê só os booleanos dos grupos conhecidos', () => {
    writeGroupStates('u-101', { documents: false, reform: false, xpto: true } as never);
    expect(JSON.parse(localStorage.getItem(sidebarStorageKey('u-101'))!)).toEqual({ documents: false, reform: false });
    expect(readGroupStates('u-101')).toEqual({ documents: false, reform: false });
    expect(readGroupStates('u-102')).toEqual({});
  });

  it('sem userId não lê nem grava', () => {
    const set = spyOn(Storage.prototype, 'setItem');
    writeGroupStates(null, { documents: false });
    expect(set).not.toHaveBeenCalled();
    expect(readGroupStates(null)).toEqual({});
  });

  it('CT-MENU-08: storage lançando SecurityError não quebra nem loga', () => {
    spyOn(Storage.prototype, 'getItem').and.throwError('SecurityError');
    spyOn(Storage.prototype, 'setItem').and.throwError('QuotaExceededError');
    const consoleSpies = [spyOn(console, 'error'), spyOn(console, 'warn'), spyOn(console, 'log')];
    expect(readGroupStates('u-101')).toEqual({});
    expect(() => writeGroupStates('u-101', { documents: false })).not.toThrow();
    consoleSpies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });
});
