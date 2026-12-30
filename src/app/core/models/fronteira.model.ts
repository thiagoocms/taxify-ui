import { FiscalXmlDivergenceSummaryDTO } from './fiscal-xml.model';

/** O que a linha do extrato tem de diferente. */
export type FronteiraFlag = 'SEM_XML' | 'SO_RESUMO' | 'FORA_DA_TAXA' | 'VALOR_DIFERENTE' | 'NOTA_CANCELADA' | 'DIVERGENCIA_FISCAL';

export const FRONTEIRA_FLAG_LABELS: Record<FronteiraFlag, string> = {
  FORA_DA_TAXA: 'Taxa diferente · a explicar',
  SEM_XML: 'Sem XML no Taxify',
  SO_RESUMO: 'Só o resumo da SEFAZ',
  VALOR_DIFERENTE: 'Valor diferente do XML',
  NOTA_CANCELADA: 'Nota cancelada',
  DIVERGENCIA_FISCAL: 'Divergência fiscal',
};

export const FRONTEIRA_FLAG_HINTS: Record<FronteiraFlag, string> = {
  FORA_DA_TAXA: 'Cobrada com percentual diferente do que o extrato aplica na maioria das notas. Não é erro por si: produto com ST, por exemplo, sai de outra forma. O cálculo do Taxify diz se confere.',
  SO_RESUMO: 'O Taxify só tem o resumo da SEFAZ desta nota — o XML completo ainda não veio (veja a Manifestação)',
  SEM_XML: 'O e-Fisco cobra uma nota que o Taxify não tem — busque o XML no SIEG / SEFAZ ou importe',
  VALOR_DIFERENTE: 'O valor da NF no extrato não bate com o total do XML',
  NOTA_CANCELADA: 'A nota foi cancelada, mas continua cobrada no extrato',
  DIVERGENCIA_FISCAL: 'As checagens fiscais acharam algo na nota (NCM, CFOP, CST...) — pode afetar a cobrança',
};

/** O cálculo do Taxify contra o que o e-Fisco cobrou. */
export type FronteiraResultado = 'CONFERE' | 'COBROU_A_MAIS' | 'COBROU_A_MENOS' | 'NAO_CALCULOU' | 'SEM_REGRA' | 'PENDENTE';

export const RESULTADO_LABELS: Record<FronteiraResultado, string> = {
  CONFERE: 'Confere',
  COBROU_A_MAIS: 'Cobrou a mais',
  COBROU_A_MENOS: 'Cobrou a menos',
  NAO_CALCULOU: 'SEFAZ não calculou',
  SEM_REGRA: 'Sem regra',
  PENDENTE: 'Pendente',
};

export const RESULTADO_HINTS: Record<FronteiraResultado, string> = {
  CONFERE: 'O valor cobrado cai na faixa dos métodos de arredondamento do Taxify (tolerância de R$ 0,03)',
  COBROU_A_MAIS: 'O e-Fisco cobrou acima do cálculo do Taxify — candidata a pedido de revisão (confira a memória de cálculo)',
  COBROU_A_MENOS: 'O e-Fisco cobrou abaixo do cálculo do Taxify — risco de cobrança posterior, não economia',
  NAO_CALCULOU: 'O e-Fisco não cobrou nada onde o Taxify calcula ICMS — risco de cobrança posterior',
  SEM_REGRA: 'Algum item não tem regra na tabela de ICMS — cadastre a alíquota, a ST ou uma fórmula própria',
  PENDENTE: 'Sem o XML completo não há o que calcular ainda',
};

export type FronteiraRuleKind = 'ALIQUOTA_INTERNA' | 'AGREGACAO' | 'ST_MVA' | 'SIMPLES_PERCENTUAL' | 'FORMULA';

export const RULE_KIND_LABELS: Record<FronteiraRuleKind, string> = {
  ALIQUOTA_INTERNA: 'Alíquota interna de PE',
  AGREGACAO: 'Mercadoria com agregação (sem carga líquida)',
  ST_MVA: 'ST com encerramento (MVA)',
  SIMPLES_PERCENTUAL: 'Carga líquida (credenciamento / Simples)',
  FORMULA: 'Fórmula própria',
};

/** O cálculo padrão que uma fórmula própria substitui; vazio = qualquer um. */
export type FronteiraAplicaEm = 'SEM_ENCERRAMENTO' | 'MERCADORIA' | 'ST' | 'CARGA_LIQUIDA' | 'USO_CONSUMO';

export const APLICA_EM_LABELS: Record<FronteiraAplicaEm, string> = {
  SEM_ENCERRAMENTO: 'Sem encerramento (regime normal)',
  MERCADORIA: 'Mercadoria com agregação',
  ST: 'Com encerramento (ST)',
  CARGA_LIQUIDA: 'Carga líquida (credenciamento / Simples)',
  USO_CONSUMO: 'Uso e consumo / ativo',
};

export interface FronteiraRuleDTO {
  id: string;
  companyId?: string | null;
  kind: FronteiraRuleKind;
  descricao?: string | null;
  ncm?: string | null;
  cest?: string | null;
  codigoProduto?: string | null;
  cnpjFornecedor?: string | null;
  /** CFOPs em que a regra vale (fornecedor, efetivo ou de entrada); vazio = qualquer CFOP. Sempre presente na saída. */
  cfops: string[];
  /** UFs do fornecedor em que a regra vale; vazio = qualquer UF. Sempre presente na saída. */
  ufs: string[];
  aliquota?: number | null;
  mva?: number | null;
  percentual?: number | null;
  /** Mercadoria com agregação: % sobre a base (20 = coeficiente 1,20). */
  agregacao?: number | null;
  /** SUL_SUDESTE, DEMAIS ou vazio (qualquer origem). */
  regiaoOrigem?: string | null;
  /** true = só fornecedor do Simples; false = só quem não é; vazio = qualquer. */
  fornecedorSimples?: boolean | null;
  formula?: string | null;
  /** Fórmula: o cálculo padrão que ela substitui (vazio = todos; devolução, remessa e ST retido nunca). */
  aplicaEm?: FronteiraAplicaEm | null;
  fundamento?: string | null;
  link?: string | null;
  validFrom?: string | null;
  validUntil?: string | null;
  enabled: boolean;
  reviewed: boolean;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  createdBy?: string | null;
  createdDate?: string | null;
}

export type FronteiraRuleInput = Omit<FronteiraRuleDTO, 'id' | 'enabled' | 'reviewed' | 'reviewedBy' | 'reviewedAt' | 'createdBy' | 'createdDate' | 'cfops' | 'ufs'> & {
  /** O front sempre manda a lista (vazia = qualquer CFOP). */
  cfops?: string[] | null;
  /** O front sempre manda a lista (vazia = qualquer UF). */
  ufs?: string[] | null;
};

export interface FronteiraCfopCountDTO {
  cfop: string;
  tipo: 'FORNECEDOR' | 'ENTRADA';
  itens: number;
  /** Quantos dos itens contados têm este CFOP vindo de retificação (FR-RV-05). Ausente = 0. */
  itensRetificados?: number;
}

export interface FronteiraUfCountDTO {
  uf: string;
  itens: number;
}

export type FronteiraCfopSource = 'RECTIFIED' | 'PRODUCT_RULE' | 'SUPPLIER';

/** Troca de CFOP de uma nota retificada: o que o fornecedor emitiu e o retificado. */
export interface FronteiraCfopSwapDTO {
  fornecedor: string;
  retificado: string;
}

export interface FronteiraRuleItemDTO {
  documentId: string;
  numero: string;
  dataEmissao: string;
  fornecedorNome: string | null;
  cnpjFornecedor: string | null;
  uf: string | null;
  linhaExtrato: number | null;
  numeroItem: number;
  codigo: string | null;
  descricao: string | null;
  ncm: string | null;
  cest: string | null;
  cfopFornecedor: string | null;
  cfopEfetivo: string | null;
  cfopEntrada: string | null;
  retificada: boolean;
  /** FR-RV-01/03 (aditivos: podem faltar). */
  cfopRetificado?: boolean;
  cfopOrigem?: FronteiraCfopSource | null;
  cfopOrigemLabel?: string | null;
  valorProduto: number;
  tratamentoAtual: string;
  tratamentoAtualLabel: string;
  valorAtual: number | null;
  semEfeito: boolean;
}

export interface FronteiraRuleItemsDTO {
  periodo: string;
  totalItens: number;
  totalNotas: number;
  itensSemEfeito: number;
  page: number;
  size: number;
  cfopsDoMes: FronteiraCfopCountDTO[];
  /** UFs dos itens que passam em todos os critérios menos a UF (contagem desc., depois sigla). */
  ufsDoMes: FronteiraUfCountDTO[];
  itens: FronteiraRuleItemDTO[];
}

export interface FormulaCheckDTO {
  ok: boolean;
  message?: string | null;
  /** Campo → o que ele é. */
  variables: Record<string, string>;
  /** O valor da fórmula com {@link valores}. */
  resultado?: number | null;
  valores: Record<string, number>;
  /** true = valores de exemplo; false = os do item da nota. */
  exemplo: boolean;
}

/** Nome legível de cada campo da fórmula; rate = alíquota (entra como fração). */
export interface FormulaField {
  label: string;
  rate: boolean;
  hint?: string;
}

export const FORMULA_FIELDS: Record<string, FormulaField> = {
  partida: { label: 'Base de partida', rate: false },
  valor_produto: { label: 'Valor do produto', rate: false },
  ipi: { label: 'IPI', rate: false },
  frete: { label: 'Frete', rate: false },
  despesas: { label: 'Seguro e outras despesas', rate: false },
  icms_origem: { label: 'ICMS destacado', rate: false },
  credito: { label: 'Crédito', rate: false },
  credito_sn: { label: 'Crédito do Simples (XML)', rate: false },
  st_retido: { label: 'ST retido', rate: false },
  interna: { label: 'Interna de PE', rate: true },
  inter: { label: 'Interestadual', rate: true },
  aliquota_origem: { label: 'Alíquota da nota', rate: true },
  mva: { label: 'MVA original', rate: true },
  mva_ajustada: { label: 'MVA ajustada', rate: true },
  agregacao: { label: 'Agregação', rate: true },
  percentual: { label: 'Carga líquida', rate: true },
};

/** Operadores e funções aceitos na fórmula — para o painel de ajuda. */
export const FORMULA_OPERATORS: { token: string; insert: string; label: string }[] = [
  { token: '+', insert: ' + ', label: 'soma' },
  { token: '−', insert: ' - ', label: 'subtrai (ou -)' },
  { token: '×', insert: ' * ', label: 'multiplica (ou *)' },
  { token: '÷', insert: ' / ', label: 'divide (ou /)' },
  { token: '( )', insert: '()', label: 'agrupa — resolve primeiro o que está dentro' },
  { token: '%', insert: '%', label: 'percentual: 5,5% = 0,055' },
];

export const FORMULA_FUNCTIONS: { token: string; insert: string; label: string }[] = [
  { token: 'min(a; b)', insert: 'min(; )', label: 'o menor dos valores' },
  { token: 'max(a; b)', insert: 'max(; )', label: 'o maior dos valores — ex.: max(conta; 0) nunca fica negativo' },
  { token: 'arred(x)', insert: 'arred()', label: 'arredonda a 2 casas' },
];

export const FORMULA_EXAMPLES: { label: string; formula: string }[] = [
  { label: 'Padrão do regime normal, como o e-Fisco', formula: 'partida * interna - credito' },
  { label: 'Mercadoria com agregação, como o e-Fisco', formula: 'partida * (1 + agregacao) * interna - credito' },
  { label: 'Diferencial de alíquotas simples', formula: 'partida * (interna - inter)' },
  { label: 'Base dupla (arts. 333/336), mais alta que o e-Fisco', formula: '(partida - icms_origem) / (1 - interna) * interna - credito' },
  { label: 'Carga líquida fixa de 5,5%', formula: 'partida * 5,5%' },
  { label: 'Carga líquida da regra', formula: 'partida * percentual' },
  { label: 'ST com MVA ajustada', formula: 'partida * (1 + mva_ajustada) * interna - credito' },
  { label: 'Diferencial menos o crédito do Simples, nunca negativo', formula: 'max(partida * (interna - inter) - credito_sn; 0)' },
];

export interface FronteiraItemCalcDTO {
  numeroItem: number;
  codigo?: string | null;
  descricao?: string | null;
  ncm?: string | null;
  cfop?: string | null;
  /** FR-RV-01/03 (aditivos: podem faltar). O cfopEntrada é o que o cálculo usou. */
  cfopEfetivo?: string | null;
  cfopEntrada?: string | null;
  cfopOrigem?: FronteiraCfopSource | null;
  cfopOrigemLabel?: string | null;
  cfopRetificado?: boolean;
  tratamento: string;
  tratamentoLabel: string;
  partida: number;
  valor: number;
  minimo: number;
  maximo: number;
  conferido: boolean;
  regras: string[];
  memoria: string[];
  semRegraMotivo?: string | null;
  /** Os valores do item que uma fórmula pode usar (para testar a fórmula nele). */
  variaveis: Record<string, number>;
  /** Ajuste manual (aditivos: podem faltar). `valor`/`minimo`/`maximo` já vêm com o ajuste. */
  valorCalculado?: number | null;
  ajuste?: FronteiraAjuste | null;
  selo?: string | null;
}

export interface FronteiraNoteCalcDTO {
  valor: number;
  minimo: number;
  maximo: number;
  conferido: boolean;
  semRegra: boolean;
  itens: FronteiraItemCalcDTO[];
  /** Ajuste manual (aditivos: podem faltar). `valor`/`minimo`/`maximo` já vêm com o ajuste. */
  valorCalculado?: number | null;
  ajuste?: FronteiraAjuste | null;
  ajustado?: boolean;
  itensAjustados?: number;
  selo?: string | null;
  calculoMudou?: boolean;
}

export interface FronteiraPeriodDTO {
  periodo: string;
  numeroExtrato?: string | null;
  icmsDevido: number;
  notas: number;
  importedAt: string;
}

export interface FronteiraExtractDTO {
  periodo: string;
  numeroExtrato?: string | null;
  inscricaoEstadual?: string | null;
  razaoSocial?: string | null;
  are?: string | null;
  codigoReceita?: string | null;
  credenciamentoAntecipacao?: string | null;
  credenciamentoInterno?: string | null;
  /** O PDF do extrato está guardado: "Ver PDF" abre. */
  temPdf?: boolean;
  dataVencimento?: string | null;
  emitidoEm?: string | null;
  icmsARecolher?: number | null;
  icmsPago?: number | null;
  icmsEmProcesso?: number | null;
  icmsAutuado?: number | null;
  icmsMandadoSeguranca?: number | null;
  icmsAnistiado?: number | null;
  icmsRegDebito?: number | null;
  fileName?: string | null;
  importedAt: string;
  importedBy: string;
}

export interface FronteiraSummaryDTO {
  notas: number;
  valorNotas: number;
  icmsDevido: number;
  /** % sobre o valor da NF que a maioria das notas pagou (o do credenciamento); null com poucas notas. */
  taxaPredominante?: number | null;
  foraDaTaxa: number;
  icmsForaDaTaxa: number;
  /** Quanto as notas fora da taxa pagaram acima (ou abaixo) da taxa predominante. */
  diferencaForaDaTaxa: number;
  semXml: number;
  valorDiferente: number;
  canceladas: number;
  comDivergencia: number;
  semCobranca: number;
  icmsCalculado: number;
  /** Soma do que o e-Fisco cobrou acima do cálculo do Taxify. */
  cobradoAMais: number;
  /** Soma do que cobrou abaixo (ou não cobrou) — risco, não economia. */
  cobradoAMenos: number;
  confere: number;
  aMais: number;
  aMenos: number;
  naoCalculou: number;
  semRegra: number;
  pendentes: number;
  aConferir: number;
  /** A guia depois dos ajustes: o cobrado menos o que vai para revisão (o cobrado a menos fica como cobrado). */
  valorGuia: number;
}

export interface FronteiraNoteRefDTO {
  documentId: string;
  /** UF do emitente no XML. */
  emitenteUf?: string | null;
  emitenteNome?: string | null;
  issueDate?: string | null;
  valorTotalNota?: number | null;
  naturezaOperacao?: string | null;
  cfops: string[];
  /** FR-RV-02 (aditivos: podem faltar). */
  cfopRetificado?: boolean;
  cfopTrocas?: FronteiraCfopSwapDTO[];
  cancelada: boolean;
  divergencias?: FiscalXmlDivergenceSummaryDTO | null;
  /** Chave de acesso da NF-e (44 dígitos). */
  chaveAcesso?: string | null;
}

export interface FronteiraLineDTO {
  linha: number;
  registro?: string | null;
  dataPassagem?: string | null;
  numeroNota: string;
  uf?: string | null;
  cnpjEmitente: string;
  valorNota: number;
  icmsDevido: number;
  /** ICMS devido / valor da NF, em %. */
  taxa?: number | null;
  diferencaParaTaxa?: number | null;
  flags: FronteiraFlag[];
  nota?: FronteiraNoteRefDTO | null;
  resultado: FronteiraResultado;
  /** false = usou regra ainda "a conferir". */
  conferido: boolean;
  /** ICMS cobrado − cálculo do Taxify. */
  diferenca?: number | null;
  calculo?: FronteiraNoteCalcDTO | null;
}

export interface FronteiraUnchargedDTO {
  documentId: string;
  numero?: string | null;
  emitenteNome?: string | null;
  emitenteCnpj?: string | null;
  emitenteUf?: string | null;
  issueDate?: string | null;
  valorTotalNota?: number | null;
  cfops: string[];
  cfopRetificado?: boolean;
  cfopTrocas?: FronteiraCfopSwapDTO[];
  /** Prévia: o ICMS que o Taxify calcula para a nota. */
  calculo?: FronteiraNoteCalcDTO | null;
}

/** Totais das linhas do extrato que casam com o filtro de CFOP (nota inteira; as mesmas contas do resumo). */
export interface FronteiraCfopTotalsDTO {
  notes: number;
  invoicesAmount: number;
  icmsCharged: number;
  icmsCalculated: number;
  chargedAbove: number;
  chargedBelow: number;
  unchargedCount: number;
  unchargedPreview: number;
}

/** Recorte por CFOP e/ou UF: o relatório continua inteiro e este bloco diz quais linhas casam. Null sem `cfops` e sem `ufs`. */
export interface FronteiraCfopFilterDTO {
  /** A lista canônica (normalizada, sem repetidos, em ordem crescente). */
  cfops: string[];
  /** UFs do recorte (lista canônica); [] sem UF. Aditivo: pode faltar. */
  ufs?: string[];
  /** `linha` de cada linha do extrato que casa. */
  matchingLines: number[];
  /** `documentId` de cada entrada sem cobrança que casa. */
  matchingUncharged: string[];
  /** Linhas do extrato sem nota casada: nunca casam com o filtro de CFOP. */
  linesWithoutXml: number;
  totals: FronteiraCfopTotalsDTO;
}

export interface FronteiraReportDTO {
  companyId: string;
  companyName: string;
  periodo: string;
  /** null = nenhum extrato importado para o período. */
  extract?: FronteiraExtractDTO | null;
  summary?: FronteiraSummaryDTO | null;
  lines: FronteiraLineDTO[];
  semCobranca: FronteiraUnchargedDTO[];
  /** Soma da prévia das entradas que o extrato ainda não cobra. */
  previaIcms: number;
  periodos: FronteiraPeriodDTO[];
  cfopFilter?: FronteiraCfopFilterDTO | null;
  /** Resumo dos ajustes manuais do mês (aditivo: pode faltar). */
  ajustes?: { linhas: FronteiraAjusteTotais; semCobranca: FronteiraAjusteTotais } | null;
}

/** Uma linha de "Tipos de Cálculo" do e-Fisco: CNAE, CREDENCIAMENTO, MERCADORIA... */
export interface EfiscoCalculationTypeDTO {
  tipo: string;
  codigo?: string | null;
  prioridade: number;
  interrompe: boolean;
  descricao?: string | null;
}

/** Um item da memória do e-Fisco. Alíquotas em fração (0,205); a carga líquida em % (5,5). */
export interface EfiscoMemoryItemDTO {
  mercadoria?: string | null;
  calculo?: string | null;
  valorItem?: number | null;
  partida?: number | null;
  coefAgregacao?: number | null;
  base?: number | null;
  aliquotaInterna?: number | null;
  aliquotaInterestadual?: number | null;
  percentualCargaLiquida?: number | null;
  credito?: number | null;
  icms?: number | null;
}

/** A memória de cálculo que o e-Fisco mostra para a nota (buscada pelo registro do extrato). */
export interface EfiscoMemoryDTO {
  registro: string;
  chaveAcesso?: string | null;
  regras?: string | null;
  buscadaEm: string;
  tipos: EfiscoCalculationTypeDTO[];
  itens: EfiscoMemoryItemDTO[];
  icmsTotal: number;
  texto: string;
}

// ---------------------------------------------------------------- Ajustar ICMS da nota

export type FronteiraAjusteNivel = 'NOTA' | 'ITEM';
export type FronteiraAjusteModo = 'ZERAR' | 'VALOR';

export interface FronteiraAjuste {
  id: string;
  versao: number;
  nivel: FronteiraAjusteNivel;
  numeroItem: number | null;
  modo: FronteiraAjusteModo;
  valorAjustado: number;
  valorCalculadoNoAjuste: number | null;
  /** O cálculo do Taxify de agora (null = ficou sem regra). */
  valorCalculadoAtual: number | null;
  calculoMudou: boolean;
  selo: string;
  motivo: string;
  criadoPor: string;
  criadoEm: string;
  ajustadoPor: string;
  ajustadoEm: string;
}

export interface FronteiraAjusteInput {
  companyId: string;
  periodo: string;
  documentId: string;
  /** null = nível NOTA. */
  numeroItem: number | null;
  modo: FronteiraAjusteModo;
  /** ZERAR: null; VALOR: o valor (>= 0, até 2 casas). */
  valor: number | null;
  motivo: string;
  /** null = criar; número = editar o ajuste ativo do mesmo alvo. */
  versao: number | null;
}

export type FronteiraAjusteAcao = 'CRIADO' | 'ALTERADO' | 'DESFEITO';

export interface FronteiraAjusteEvento {
  id: string;
  ajusteId: string;
  acao: FronteiraAjusteAcao;
  nivel: FronteiraAjusteNivel;
  numeroItem: number | null;
  modo: FronteiraAjusteModo;
  valorCalculado: number | null;
  /** null no DESFEITO. */
  valorAjustado: number | null;
  /** null no CRIADO; no DESFEITO, o valor removido. */
  valorAjustadoAnterior: number | null;
  motivo: string | null;
  usuarioNome: string;
  em: string;
}

export interface FronteiraAjusteTotais {
  notas: number;
  itens: number;
  icmsCalculadoOriginal: number;
  icmsAjustado: number;
  diferenca: number;
  calculoMudou: number;
}

export const AJUSTE_MOTIVO_MIN = 10;
export const AJUSTE_MOTIVO_MAX = 500;
export const AJUSTE_VALOR_MAX = 999_999_999.99;
export const AJUSTE_MOTIVO_PLACEHOLDER = 'Ex.: Benefício fiscal: crédito presumido conforme Decreto nº 00.000/0000, art. 0º';

export const AJUSTE_ERRORS = {
  valueInvalid: 'error.fronteira.adjustment.value.invalid',
  reasonRequired: 'error.fronteira.adjustment.reason.required',
  sameValue: 'error.fronteira.adjustment.same.value',
  noteNotFound: 'error.fronteira.adjustment.note.not.found',
  itemNotFound: 'error.fronteira.adjustment.item.not.found',
  notFound: 'error.fronteira.adjustment.not.found',
  notAllowed: 'error.fronteira.adjustment.not.allowed',
  levelConflict: 'error.fronteira.adjustment.level.conflict',
  versionConflict: 'error.fronteira.adjustment.version.conflict',
} as const;

/** Textos de reserva por code (a `message` da API vence quando vem). */
export const AJUSTE_ERROR_FALLBACKS: Record<string, string> = {
  [AJUSTE_ERRORS.valueInvalid]: 'Informe um valor maior ou igual a zero, com até duas casas decimais.',
  [AJUSTE_ERRORS.reasonRequired]: `Informe o motivo do ajuste (de ${AJUSTE_MOTIVO_MIN} a ${AJUSTE_MOTIVO_MAX} caracteres).`,
  [AJUSTE_ERRORS.sameValue]: 'O valor informado é igual ao calculado pelo Taxify; não há o que ajustar.',
  [AJUSTE_ERRORS.noteNotFound]: 'Nota não encontrada no relatório deste período.',
  [AJUSTE_ERRORS.itemNotFound]: 'Item não encontrado nesta nota.',
  [AJUSTE_ERRORS.notFound]: 'Ajuste não encontrado.',
};
