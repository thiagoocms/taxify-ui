import {
  blockedNotice,
  buildChanges,
  fieldErrorOf,
  hasManualContent,
  itemsWithValueChange,
  manualErrorMessage,
  normalizeFieldValue,
  openConflicts,
  reasonValid,
  RectificationFieldState,
  RectificationState,
  versionConflictOf,
} from './manual-rectification.model';

function field(over: Partial<RectificationFieldState>): RectificationFieldState {
  return { campo: 'CFOP', rotulo: 'CFOP', emitido: '6101', regra: null, manual: null, efetivo: '6101', origem: 'EMITIDO', sobrepoeRegra: false, conflito: null, editavel: true, opcoes: [], ...over };
}

function state(over: Partial<RectificationState> = {}, fields: RectificationFieldState[] = [field({})]): RectificationState {
  return {
    documentId: 'd1', versao: 0, podeEditar: true, motivoNaoEditavel: null, podeAplicarNaRegra: true, lookbackDays: 30,
    retificada: false, retificadaManualmente: false, conflitos: 0, ultimaAlteracao: null,
    itens: [{ numeroItem: 1, codigo: 'TEC-001', regraId: null, regraEscopo: null, campos: fields }],
    ...over,
  };
}

describe('manual-rectification.model', () => {
  it('motivo: 10 a 500 caracteres depois do strip', () => {
    expect(reasonValid('curto')).toBeFalse();
    expect(reasonValid('   123456789   ')).toBeFalse();
    expect(reasonValid('1234567890')).toBeTrue();
    expect(reasonValid('x'.repeat(500))).toBeTrue();
    expect(reasonValid('x'.repeat(501))).toBeFalse();
  });

  it('NCM e CEST perdem pontos e espaços; CFOP só o strip', () => {
    expect(normalizeFieldValue('NCM', ' 5208.11.00 ')).toBe('52081100');
    expect(normalizeFieldValue('CEST', '12.345.67')).toBe('1234567');
    expect(normalizeFieldValue('CFOP', ' 2101 ')).toBe('2101');
  });

  it('buildChanges: só o que muda o efetivo; null só em campo manual; valor igual some', () => {
    const s = state({}, [
      field({ campo: 'CFOP', efetivo: '6101' }),
      field({ campo: 'NCM', efetivo: '52081200' }),
      field({ campo: 'CEST', efetivo: '1234567', origem: 'MANUAL', manual: '1234567' }),
      field({ campo: 'CST_PIS', efetivo: '04', origem: 'EMITIDO' }),
    ]);
    const changes = buildChanges(s, {
      '1|CFOP': '2101',
      '1|NCM': '5208.11.00',
      '1|CEST': null,
      '1|CST_PIS': null,
    });
    expect(changes).toEqual([
      { numeroItem: 1, campo: 'CFOP', valor: '2101' },
      { numeroItem: 1, campo: 'NCM', valor: '52081100' },
      { numeroItem: 1, campo: 'CEST', valor: null },
    ]);
    expect(buildChanges(s, { '1|CFOP': '6101' })).toEqual([]);
  });

  it('itemsWithValueChange ignora desfazer', () => {
    expect(itemsWithValueChange([{ numeroItem: 2, campo: 'CFOP', valor: '2101' }, { numeroItem: 1, campo: 'NCM', valor: null }, { numeroItem: 2, campo: 'NCM', valor: '1' }])).toEqual([2]);
  });

  it('flag desligada: sem aviso e sem conteúdo; bloqueio mostra o texto', () => {
    const off = state({ podeEditar: false, motivoNaoEditavel: 'DESLIGADA' });
    expect(blockedNotice(off)).toBeNull();
    expect(hasManualContent(off)).toBeFalse();
    expect(blockedNotice(state({ podeEditar: false, motivoNaoEditavel: 'CANCELADA' }))).toContain('cancelada');
    expect(hasManualContent(state({ podeEditar: false, retificadaManualmente: true }))).toBeTrue();
  });

  it('openConflicts lista só campos com conflito', () => {
    const s = state({ conflitos: 1 }, [field({}), field({ campo: 'NCM', conflito: { valorRegra: '1', regraAtualizadaEm: null } })]);
    expect(openConflicts(s).map((c) => c.field.campo)).toEqual(['NCM']);
  });

  it('erros: message da API vence; reserva por code; campo e versão', () => {
    expect(manualErrorMessage({ code: 'error.fiscalXml.manualRectification.same.value', message: 'Já está com este valor.' })).toBe('Já está com este valor.');
    expect(manualErrorMessage({ code: 'error.fiscalXml.manualRectification.same.value' })).toContain('já está');
    expect(fieldErrorOf({ code: 'x', message: 'm', numeroItem: 2, campo: 'CFOP' })).toEqual({ key: '2|CFOP', message: 'm' });
    expect(fieldErrorOf({ code: 'x' })).toBeNull();
    expect(versionConflictOf({ code: 'error.fiscalXml.manualRectification.version.conflict', versaoAtual: 4 })).toBe(4);
    expect(versionConflictOf({ code: 'outro' })).toBeNull();
  });
});
