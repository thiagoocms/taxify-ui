/**
 * Conteúdo da Central de Ajuda: um artigo por tela, o glossário e as perguntas frequentes.
 * Fica junto do código de propósito — quando uma tela muda, o artigo dela muda no mesmo commit.
 */

export interface HelpSection {
  title: string;
  paragraphs?: string[];
  items?: string[];
}

export interface HelpArticle {
  id: string;
  title: string;
  group: 'Notas e documentos' | 'Obrigações e controles' | 'Reforma Tributária' | 'Configuração' | 'Plataforma';
  /** Rota da tela que o artigo explica (o "?" do cabeçalho abre este artigo). */
  route?: string;
  summary: string;
  sections: HelpSection[];
  /** Outros artigos relacionados (ids). */
  related?: string[];
}

export interface GlossaryEntry {
  term: string;
  definition: string;
}

export interface FaqEntry {
  question: string;
  answer: string;
  articleId?: string;
}

export const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'notas-fiscais',
    title: 'NF-e (notas fiscais)',
    group: 'Notas e documentos',
    route: '/notas-fiscais',
    summary: 'Consulte, confira e exporte as NF-e de mercadoria das empresas, de entrada e de saída.',
    sections: [
      {
        title: 'De onde vêm as notas',
        items: [
          'SIEG: entradas e saídas, sincronizadas automaticamente quando o plano tem "Importação de XML fiscal" + "Integração SIEG".',
          'SEFAZ (Distribuição DF-e): entradas e notas em que a empresa é transportadora, com o certificado A1 da empresa, de hora em hora, quando o plano tem "Integração SEFAZ". A SEFAZ não entrega as notas emitidas pela própria empresa.',
          'Upload manual ("Importar XML"): um XML ou um .zip. XML de NFS-e enviado por aqui aparece na tela NFS-e.',
          'A mesma nota vinda de mais de uma fonte é guardada uma vez só. O filtro "Origem" mostra de onde ela veio primeiro.',
        ],
      },
      {
        title: 'Como usar',
        items: [
          'Escolha a empresa e o período. Os cartões de entradas e saídas mostram os totais e filtram a lista ao clicar.',
          'Clique numa nota para ver o resumo, os produtos, os totais, as divergências, a auditoria, os eventos (cancelamento, CC-e, manifestações) e o XML/DANFE.',
          'Conferência: marque a nota como conferida ou com divergência. "Marcar N da página como conferidas" confere em lote.',
          '"Só no SIEG" / "Só na SEFAZ" (filtro de origem) mostram notas que estão numa fonte e não na outra há mais de 48h.',
        ],
      },
      {
        title: 'Cuidados',
        items: [
          'Notas canceladas aparecem na lista, mas ficam fora dos totais.',
          'Uma nota de entrada que a SEFAZ entregou só como resumo ainda não aparece aqui — ela está na tela de Manifestação até o XML completo chegar.',
        ],
      },
    ],
    related: ['manifestacao', 'regras-fiscais', 'notas-servico', 'nfce', 'cte', 'captura'],
  },
  {
    id: 'nfce',
    title: 'NFC-e (nota de consumidor)',
    group: 'Notas e documentos',
    route: '/notas-fiscais',
    summary: 'As NFC-e das empresas, na mesma tela da NF-e, com o filtro de tipo NFC-e.',
    sections: [
      {
        title: 'Onde ver',
        items: [
          'No menu, "NFC-e" abre a lista de NF-e já filtrada por esse tipo (o endereço leva ?tipo=NFCE). O tipo também pode ser trocado na própria tela: NF-e, NFC-e ou NF-e e NFC-e.',
          'A lista, os filtros, os cartões de entradas e saídas, o detalhe e a conferência funcionam como em NF-e. O título da tela mostra o tipo escolhido.',
        ],
      },
      {
        title: 'De onde vêm',
        items: [
          'Upload manual ("Importar XML") e, nos escritórios que usam a captura por NSU do SIEG, o que o NSU entrega para as empresas do escritório.',
          'A mesma NFC-e vinda de mais de uma fonte é guardada uma vez só.',
        ],
      },
      {
        title: 'Cuidados',
        items: [
          'Empresa de varejo pode ter muitas NFC-e: use o período e os filtros para reduzir a lista.',
          'Notas canceladas aparecem na lista, mas ficam fora dos totais.',
          'O CT-e tem tela própria; a lista de NF-e e NFC-e não o mostra.',
        ],
      },
    ],
    related: ['notas-fiscais', 'captura'],
  },
  {
    id: 'cte',
    title: 'CT-e (conhecimento de transporte)',
    group: 'Notas e documentos',
    route: '/ct-e',
    summary: 'Os CT-e em que a empresa participa, com origem (SIEG, SEFAZ ou upload), valores, rota, ICMS, participantes e as NF-e transportadas.',
    sections: [
      {
        title: 'Lista',
        items: [
          'Escolha a empresa e o período (até 366 dias). Atalhos: este mês, mês anterior, últimos 90 dias ou personalizado.',
          'A empresa entra na lista quando participa do CT-e em algum papel: emitente, remetente, expedidor, recebedor, destinatário ou tomador. O filtro "Papel" aceita mais de um.',
          'Outros filtros: situação (autorizado ou cancelado), origem (SIEG, SEFAZ ou upload), chave de uma NF-e transportada e busca por número, nome ou documento de participante. A ordem pode ser por emissão, valor do frete ou número.',
          'Cada linha mostra o CT-e, a emissão, a transportadora e o tomador, a rota e o valor do frete. "Importar XML" envia um CT-e por upload.',
        ],
      },
      {
        title: 'Origem do CT-e',
        items: [
          'Cada CT-e mostra de onde veio: SIEG, SEFAZ (captura direta com o certificado da empresa) e/ou Upload. O mesmo CT-e pode ter mais de uma origem e aparece uma vez só; passe o mouse no selo para ver como e quando chegou.',
          'O CT-e que a SEFAZ entrega só aparece se a empresa participa dele (emitente, remetente, expedidor, recebedor, destinatário ou tomador). Outros modelos de transporte não são gravados.',
          'O CT-e não entra em apuração, auditoria, totais de notas nem relatórios.',
        ],
      },
      {
        title: 'Detalhe',
        items: [
          'Identificação, valores e rota, ICMS, participantes e eventos.',
          'NF-e transportadas: cada chave do CT-e aparece com o link para a nota, quando ela já está no Taxify para a mesma empresa.',
          'Os valores e os textos vêm prontos do servidor; a tela só exibe.',
        ],
      },
      {
        title: 'Cuidados',
        items: ['CT-e cancelado fica na lista, marcado como cancelado.'],
      },
    ],
    related: ['notas-fiscais', 'captura'],
  },
  {
    id: 'captura',
    title: 'Captura de XML',
    group: 'Notas e documentos',
    route: '/captura',
    summary: 'Se a captura de cada empresa está em dia: o que já foi importado, o que falta, de qual fonte e por que falhou.',
    sections: [
      {
        title: 'Situações',
        items: [
          'Em dia: verificada no prazo, sem nota faltando e sem falha.',
          'Pendente: verificada, mas o SIEG informa mais notas do que as que estão no Taxify.',
          'Atrasada: sem verificação completa no prazo (SIEG 24 h; SEFAZ, SEFAZ CT-e e ADN 3 h), ou eventos e NFS-e sem varredura.',
          'Com erro: a última tentativa de alguma etapa falhou; o motivo aparece na linha. Só falha real entra aqui.',
          'Nunca tentada: tem direito à captura, mas a fila ainda não chegou na empresa.',
          'Não configurado: falta o certificado A1 da empresa ou da matriz para a SEFAZ, a SEFAZ CT-e e o ADN. Não é erro e não conta como atenção; uma empresa com o SIEG em dia continua "Em dia".',
          'Fora do plano: o plano vigente não tem a captura do canal. Bloqueada: escritório em somente leitura, com as capturas paradas.',
          'Toda situação aparece com cor e texto.',
        ],
      },
      {
        title: 'Sem certificado',
        items: [
          'O cartão "Sem certificado" conta as empresas sem certificado A1 (com a contagem da SEFAZ, do ADN e do CT-e) e filtra a lista. Ele se alterna com o filtro por situação.',
          'O administrador do escritório vê "Enviar certificado", que abre o cadastro da empresa. Quem tem só o perfil Fiscal vê o aviso para pedir ao administrador.',
          'Uma filial usa o certificado da matriz (mesma raiz de CNPJ). Um certificado vencido é erro, não "Não configurado".',
        ],
      },
      {
        title: 'Canais e fila SIEG',
        items: [
          'SIEG: NF-e e NFS-e; SEFAZ: Distribuição DF-e das entradas; SEFAZ CT-e: CT-e em que a empresa participa, pela distribuição da SEFAZ (quando a captura de CT-e está ligada no ambiente; desligada, aparece como "Fora do plano"); ADN: NFS-e pelo Ambiente Nacional. A situação da empresa é a pior entre os canais configurados.',
          'O detalhe da empresa mostra as etapas, a última e a próxima tentativa da fila SIEG, as notas recebidas e emitidas do mês (vindas do SIEG × informadas pelo SIEG) e a última falha.',
          'A faixa da fila diz se ela está rodando, parada ou desligada neste ambiente. A volta teórica é uma estimativa; a volta observada só aparece depois que todas as empresas foram tentadas.',
        ],
      },
      {
        title: 'Modo da captura SIEG',
        items: [
          'Por período: a captura consulta mês a mês, por empresa.',
          'Por NSU: os documentos chegam em ordem de NSU, para o escritório inteiro. O detalhe mostra o atraso do NSU, a última leitura e, quando houver, a lacuna.',
          'NSU em paralelo: o NSU e o modo por período rodam juntos por um tempo, para comparar o que cada um entrega (veja "Comparação NSU e pedidos de período").',
        ],
      },
      {
        title: 'Saúde do NSU',
        items: [
          'Com o NSU ligado, o painel mostra a saúde do fluxo do escritório: Em ordem, Atenção, Crítico, Primeira carga ou Primeira carga na fila, sempre com o texto e os motivos.',
          'Chave do SIEG ausente, recusada ou trocada aparece com a mensagem pronta. Na primeira carga, o painel mostra quantos NSU faltam e, quando já dá para estimar, o fim previsto.',
          'O administrador do escritório, no modo em paralelo, abre o "relatório do paralelo": a sequência de dias aprovados, as verificações do dia e a tabela dos dias, só com contagens. De lá, o link leva à comparação por empresa (NF-e, NFC-e e NFS-e). Quem encerra o paralelo é a CS Hub.',
          'A chave do SIEG fica em Editar dados do escritório > Integrações. Ao salvar, o SIEG confere a chave: aceita, recusada ou não confirmada (quando o SIEG não respondeu), com a estimativa de documentos da conta. Se a chave já estiver em uso em outro escritório, a tela avisa. Trocar a chave com o NSU ligado pede confirmação: a captura recomeça a primeira carga com a conta nova.',
        ],
      },
      {
        title: 'Sincronizar agora',
        items: [
          'No detalhe da empresa, "Sincronizar agora" pede a captura do SIEG para ela. Com o NSU ligado, o sistema roda um ciclo do NSU na hora e avisa quantas notas chegaram; se ainda faltar nota no mês, o pedido entra na fila por período e o aviso mostra o motivo e a posição estimada.',
          'Quando a busca em todas as fontes está ligada, o botão busca agora no SIEG, na SEFAZ (NF-e e CT-e) e no Ambiente Nacional, respeitando as esperas de cada uma. O aviso mostra uma linha por fonte: "Disparada", "Já em andamento", "Aguardando até HH:mm" (a SEFAZ e o Ambiente Nacional pedem um intervalo entre consultas e o botão não o encurta) ou "Não se aplica" com o motivo (fora do plano, sem certificado, UF não coberta). As fontes disparadas rodam em segundo plano: a tela não atualiza sozinha, então abra o detalhe da empresa mais tarde para ver a última execução de cada canal. O "Capturar agora" da aba Certificado e o da NFS-e nacional continuam disponíveis.',
          'Só administrador e quem tem a permissão de sincronizar notas veem o botão. Com o escritório em somente leitura ele fica desabilitado, com o motivo. O sistema pode recusar pedidos repetidos em seguida; o aviso diz o motivo.',
          'A SEFAZ tem o "Capturar agora" no cadastro da empresa, na seção do certificado; ele consulta também os CT-e. O filtro "Canal" aceita SEFAZ CT-e e o detalhe mostra a última consulta e o CT-e mais recente por origem.',
        ],
      },
      {
        title: 'Quem vê o quê',
        items: ['O administrador vê o escritório inteiro; o perfil Fiscal vê só as empresas da carteira.'],
      },
    ],
    related: ['captura-nsu', 'empresas', 'pendencias'],
  },
  {
    id: 'captura-nsu',
    title: 'Comparação NSU e pedidos de período',
    group: 'Notas e documentos',
    route: '/captura/comparacao',
    summary: 'No período em que o NSU roda junto com o modo por período, o que cada um entregou; e a fila dos meses buscados por período.',
    sections: [
      {
        title: 'Comparação NSU × período',
        items: [
          'Por empresa e por mês, compara as notas que só o NSU ou só o modo por período entregou. Filtros: empresa, tipo e lado (recebidas ou emitidas).',
          'Situações: confere (as mesmas notas); NSU não trouxe (o modo por período achou chaves que o NSU não trouxe em 24 horas); NSU trouxe a mais (chaves que o modo por período não entregou); fora do paralelo (o escritório não usa o NSU, não há o que comparar).',
          '"Ver chaves" lista as chaves de acesso de cada lado, com número, emissão e quando foram vistas pela primeira vez.',
          'Os números e a situação vêm prontos do servidor.',
          'O tipo "NFS-e" também pode ser filtrado: a comparação do paralelo cobre NF-e, NFC-e e NFS-e.',
        ],
      },
      {
        title: 'Pedidos de período',
        items: [
          'Os meses que entraram na fila do SIEG por período: lacunas do NSU, empresas novas, pedidos manuais (o "Sincronizar agora") e recuperação de meses bloqueados. Do mais novo para o mais antigo.',
          'Situações: na fila, em andamento, concluído e desistiu. "Desistiu" quer dizer que o sistema tentou várias vezes e não buscará este mês sozinho de novo.',
          'Filtros: empresa, situação e origem.',
        ],
      },
    ],
    related: ['captura'],
  },
  {
    id: 'notas-servico',
    title: 'NFS-e (notas de serviço)',
    group: 'Notas e documentos',
    route: '/notas-servico',
    summary: 'NFS-e prestadas e tomadas pela empresa, com ISS e retenções federais.',
    sections: [
      {
        title: 'De onde vêm',
        items: [
          'SIEG: uma vez por dia por empresa, os últimos 35 dias (na primeira vez, os últimos 3 meses).',
          'Ambiente Nacional (Sistema Nacional NFS-e): de hora em hora, com o certificado A1 da empresa, quando o plano tem "Integração NFS-e Nacional". Traz as prestadas e as tomadas dos municípios no padrão nacional; cancelamentos marcam a nota como cancelada.',
          'A mesma NFS-e vinda das duas fontes é guardada uma vez só; os atalhos "só no SIEG" / "só no Ambiente Nacional" mostram as que estão numa fonte e não na outra há mais de 48h.',
          '"Buscar este mês no SIEG" traz um mês anterior em segundo plano — o SIEG libera 2 consultas por minuto, então pode levar alguns minutos.',
          'Upload manual pela tela de NF-e (o sistema reconhece a NFS-e e guarda aqui).',
          'Os dois layouts são lidos: o nacional (padrão do Ambiente Nacional) e o ABRASF, usado por muitos municípios.',
        ],
      },
      {
        title: 'Prestada × tomada',
        paragraphs: [
          'Prestada = a empresa é a prestadora do serviço (é ela quem sofre a retenção). Tomada = a empresa contratou o serviço (é ela quem retém e recolhe). O sistema decide pelo CNPJ da empresa na nota.',
        ],
      },
      {
        title: 'Os números do mês',
        items: [
          '"Retido pelos tomadores" (nas prestadas) é o que a empresa pode compensar.',
          '"Retido pela empresa" (nas tomadas) é o que ela precisa recolher.',
          'PIS e COFINS só contam como retidos quando a nota diz que foram retidos; senão são apenas informados.',
        ],
      },
    ],
    related: ['retencoes'],
  },
  {
    id: 'manifestacao',
    title: 'Manifestação do destinatário',
    group: 'Notas e documentos',
    route: '/manifestacao',
    summary: 'As notas de entrada que ainda precisam de Confirmação, Desconhecimento ou Operação não Realizada, com o prazo de cada uma.',
    sections: [
      {
        title: 'O que é',
        paragraphs: [
          'Quem recebe uma NF-e se manifesta na SEFAZ sobre ela. A Ciência da Operação diz "sei que esta nota existe" e libera o XML completo; a manifestação conclusiva diz o que aconteceu: Confirmação (recebi), Desconhecimento (não reconheço esta nota) ou Operação não Realizada (a operação foi acordada mas não aconteceu).',
          'O prazo é de 180 dias a partir da autorização da nota. A lista mostra as notas dos últimos 180 dias sem manifestação conclusiva, com o prazo mais próximo primeiro.',
        ],
      },
      {
        title: 'Como enviar',
        items: [
          'Escolha a empresa, marque as notas e use os botões do topo: Confirmar operação, Só ciência, Não realizada ou Desconhecer.',
          '"Não realizada" pede uma justificativa de 15 a 255 caracteres (exigência da SEFAZ).',
          'O envio é assinado com o certificado A1 da empresa, até 100 notas por vez. O retorno da SEFAZ vem por nota: as registradas saem da lista; as recusadas mostram o motivo na linha.',
          'Uma nota que só tinha o resumo é liberada pela manifestação e o XML completo chega na captura seguinte.',
        ],
      },
      {
        title: 'Cuidados',
        items: [
          'O evento fica registrado na SEFAZ e o emitente vê.',
          'Desconhecimento é para nota que a empresa não reconhece (possível uso indevido do CNPJ). Para devolução ou recusa no recebimento use "Não realizada".',
          'A Ciência sozinha não conclui a manifestação.',
          'Para enviar, o plano precisa de "Manifestação do destinatário" (junto com "Integração SEFAZ") e a empresa precisa de certificado A1 válido.',
        ],
      },
    ],
    related: ['notas-fiscais', 'empresas'],
  },
  {
    id: 'retencoes',
    title: 'Retenções',
    group: 'Obrigações e controles',
    route: '/retencoes',
    summary: 'O que cada cliente tem a recolher e a compensar na competência, com a ação e o vencimento de cada tributo.',
    sections: [
      {
        title: 'De onde vêm',
        items: [
          'NFS-e: ISS retido, IRRF, CSLL, INSS e — quando retidos — PIS e COFINS.',
          'NF-e com o grupo de retenções (retTrib), que aparece quando a nota também cobra serviço.',
          'ICMS-ST das compras, como informativo (vai para a conferência da fronteira).',
          'Tudo é calculado das notas da competência; canceladas ficam fora.',
        ],
      },
      {
        title: 'Naturezas',
        items: [
          'A recolher: a empresa tomou o serviço e reteve. ISS na guia do município de incidência; IRRF em DARF 1708; PIS/COFINS/CSLL em DARF 5952; INSS na EFD-Reinf (R-2010) e DCTFWeb. Vencimento federal no dia 20 do mês seguinte (antecipado no fim de semana).',
          'A compensar: a empresa prestou o serviço e sofreu a retenção. A ação segue o regime da empresa na competência (Simples: ISS no PGDAS-D, INSS na DCTFWeb; Presumido/Real: IRRF e CSLL no IRPJ/CSLL, PIS/COFINS no mês).',
          'Informativo: ICMS-ST das compras.',
          'Provável indevida: IRRF, PIS, COFINS ou CSLL retidos de prestador do Simples Nacional — confira e peça o ajuste ao tomador. Também vira pendência.',
        ],
      },
      {
        title: 'Como usar',
        items: [
          'Sem empresa escolhida a tela mostra toda a carteira. As setas trocam a competência (padrão: mês anterior).',
          'Marque as linhas e use "Marcar como conferidas" — fica registrado quem conferiu e quando.',
          '"Exportar CSV" gera a planilha da tela (abre no Excel em português).',
        ],
      },
      {
        title: 'Limites',
        items: [
          'Feriados não são considerados no vencimento; o ISS vence conforme o município.',
          'Confira antes de emitir as guias: o cálculo depende do que está nas notas.',
        ],
      },
    ],
    related: ['notas-servico', 'pendencias'],
  },
  {
    id: 'pendencias',
    title: 'Pendências',
    group: 'Obrigações e controles',
    route: '/pendencias',
    summary: 'O que falta em cada empresa da carteira, por prioridade, num lugar só.',
    sections: [
      {
        title: 'Como funcionam',
        items: [
          'São recalculadas de hora em hora (ou em "Atualizar agora"). Cada causa vira uma pendência por empresa, sem repetir.',
          'Quando a causa some (ex.: o certificado foi renovado), a pendência fecha sozinha; se a causa voltar, ela reabre.',
          'Resolver ou desconsiderar pede um comentário e registra quem e quando. Uma pendência fechada à mão continua fechada enquanto a causa existir.',
        ],
      },
      {
        title: 'O que vira pendência',
        items: [
          'Certificado A1 vencido (alta) ou vencendo em 30 dias (média).',
          'Captura pela SEFAZ falhando (alta) e captura de NFS-e pelo Ambiente Nacional falhando (alta).',
          'Prazo de manifestação em até 15 dias (alta) e ciência recusada pela SEFAZ (média).',
          'Nota conferida com divergência (média) e regime tributário não informado (média).',
          'Provável retenção indevida (média) e ISS retido sem valor (baixa).',
          'Nota só no SIEG ou só na SEFAZ há mais de 48h (baixa).',
          'Achados da Auditoria tipo malha (a severidade vem da regra).',
          'Certidão SEFAZ-PE positiva (alta; positiva com efeito de negativa, baixa), vencida (alta) ou vencendo em até 15 dias (média).',
        ],
      },
      {
        title: 'Saúde das integrações',
        paragraphs: [
          'Embaixo, as coletas de cada empresa (SEFAZ, NFS-e Nacional e a emissão da Certidão SEFAZ-PE): a última execução, a situação e quantas execuções houve (e quantas falharam) nos últimos 7 dias.',
        ],
      },
    ],
    related: ['retencoes', 'manifestacao', 'empresas', 'certidao-pe'],
  },
  {
    id: 'certidao-pe',
    title: 'Certidão SEFAZ-PE',
    group: 'Obrigações e controles',
    summary: 'A certidão estadual (CRF/CND) de cada empresa de Pernambuco, com validade, situação e PDF, renovada antes de vencer.',
    sections: [
      {
        title: 'O que é',
        paragraphs: [
          'A certidão de regularidade fiscal da SEFAZ-PE é emitida pelo CNPJ no e-Fisco e vale 90 dias. Ela diz se a empresa tem débitos estaduais: negativa (sem débitos), positiva (com débitos) ou positiva com efeito de negativa (débitos suspensos, por exemplo parcelados). Só aparece para empresas com UF = PE e CNPJ no cadastro.',
        ],
      },
      {
        title: 'Onde ver',
        items: [
          'Empresas: a coluna "Certidão PE" mostra o selo (negativa, a vencer, positiva, vencida ou sem certidão), a validade e o link do PDF.',
          'Ficha da empresa, seção "Certidão SEFAZ-PE": a certidão atual, as anteriores e a última tentativa de emissão.',
          'Pendências: positiva (alta), vencida (alta) ou vencendo em até 15 dias (média). A pendência fecha sozinha quando chega uma certidão nova.',
        ],
      },
      {
        title: 'Como emitir',
        items: [
          'Toda segunda-feira o Taxify confere as empresas sem certidão ou com 15 dias ou menos de validade e tenta a emissão no e-Fisco.',
          'Hoje a emissão pública do e-Fisco pede a verificação "confirme que você é humano". O Taxify não resolve captcha: a tentativa fica registrada como "Não emitida" e a pendência avisa.',
          'Para emitir: na ficha da empresa, "Abrir a emissão no e-Fisco", informe o CNPJ, confirme a verificação e baixe o PDF. Depois, "Enviar PDF da certidão": o Taxify lê número, emissão, validade e situação, confere se o CNPJ é o da empresa e guarda o arquivo.',
          'Quem tem a permissão de sincronizar notas pode emitir e enviar o PDF; quem vê empresas vê a certidão.',
        ],
      },
    ],
    related: ['pendencias', 'empresas', 'fronteira'],
  },
  {
    id: 'fechamento',
    title: 'Fechamento do mês',
    group: 'Obrigações e controles',
    route: '/fechamento',
    summary: 'As obrigações de cada empresa no mês, com prazo e situação, e a ficha com os valores que o Taxify já tem para digitar.',
    sections: [
      {
        title: 'O que é',
        paragraphs: [
          'Um painel por mês com as obrigações que se aplicam a cada empresa da carteira, o prazo e a situação (pendente, vence em breve, vencida, entregue). As obrigações vêm de um catálogo confirmado pelo time Fiscal; o que ainda não foi confirmado não aparece.',
          'Os prazos são apoio: confira sempre no portal oficial. Enquanto os feriados do ano não estiverem cadastrados, o prazo considera só os fins de semana, e a tela avisa.',
        ],
      },
      {
        title: 'Ficha da empresa',
        items: [
          'Clique na empresa para abrir a ficha: as obrigações do mês e os valores que o Taxify já calculou (Simples, retenções, Presumido e Fronteira), cada um com a memória de cálculo.',
          'Os valores são prévia, não o valor oficial: servem para conferir e digitar no sistema da obrigação.',
          'Depois de entregar, marque a obrigação como entregue, com valor, data e observação. A marcação pode ser desfeita.',
        ],
      },
      {
        title: 'Pendências',
        items: [
          'Obrigação perto do prazo ou vencida aparece em Pendências, com severidade média.',
          'Quem é ADMIN pode ajustar, no cadastro da empresa, uma obrigação que não se aplica a ela.',
        ],
      },
    ],
    related: ['pendencias', 'apuracao', 'retencoes', 'fronteira'],
  },
  {
    id: 'fronteira',
    title: 'Fronteira PE (e-Fisco)',
    group: 'Obrigações e controles',
    route: '/fronteira',
    summary: 'O ICMS antecipado que o e-Fisco (SEFAZ-PE) cobra nas compras interestaduais, recalculado nota a nota pelo Taxify.',
    sections: [
      {
        title: 'Como importar',
        items: [
          'No e-Fisco, emita o "Extrato de notas fiscais relativas a operações interestaduais sujeitas ao ICMS antecipado" do período e salve o PDF.',
          'Na tela, escolha a empresa (de Pernambuco) e use "Importar extrato do e-Fisco". O período vem do próprio extrato; importar o mesmo período de novo substitui o anterior.',
          'O extrato precisa ser da inscrição estadual da empresa (quando ela tem IE no cadastro).',
          'Sem extrato, a tela mostra a prévia: o ICMS que o Taxify calcula para as entradas interestaduais do mês.',
        ],
      },
      {
        title: 'Como o Taxify calcula',
        items: [
          'Cada item da nota é calculado pela Tabela de ICMS: alíquota interestadual pela origem e pela UF (4%, 7% ou 12%), alíquota interna de PE (modal e exceções por NCM), ST com a MVA ajustada e a carga líquida do credenciamento (o "tipo de cálculo" do e-Fisco, que vale para a empresa credenciada de qualquer regime) ou do Simples (art. 363-A).',
          'Sem encerramento (regime normal) e uso e consumo: como na memória de cálculo do e-Fisco — partida × interna − crédito (a interestadual sobre o produto, sem o frete; do fornecedor do Simples, o crédito outorgado).',
          'Mercadoria com agregação (regra por NCM, como o "Cálculo Mercadoria" do e-Fisco): partida × (1 + agregação) × interna − crédito. Vale no lugar da carga líquida do credenciamento para o que ela cobrir.',
          'Ativo e uso e consumo: pelo CFOP da regra fiscal do produto (1551, 1556...), só o diferencial — sem agregação nem carga líquida. É onde costuma aparecer "cobrou a mais".',
          'Base dupla (arts. 333/336): no regime normal e no ativo/uso e consumo a memória mostra, só como informação, quanto seria pela base dupla — (partida − ICMS destacado) ÷ (1 − interna) × interna − crédito — e a exposição em relação ao e-Fisco. O resultado continua pelo cálculo do e-Fisco; para usar a base dupla, cadastre-a como fórmula própria.',
          'Devolução, remessa e outras saídas ficam sem antecipação; item com ST já retido pelo fornecedor também.',
          'A SEFAZ-PE arredonda de um jeito próprio: o Taxify calcula de 4 formas e a nota confere quando o valor cobrado cai na faixa (tolerância de R$ 0,03).',
          '"Ver cálculo" mostra a memória de cada item: as regras usadas, os valores e a fórmula.',
        ],
      },
      {
        title: 'Fórmula própria',
        items: [
          'Quando quiser calcular diferente, use "Usar fórmula própria" na memória do item (ou "Nova regra" na Tabela de ICMS e fórmulas).',
          'A fórmula usa variáveis da nota, como partida, icms_origem, interna, inter, mva_ajustada e percentual, e aceita 5,5%, parênteses, min, max e arred.',
          'Ela vale para o que você indicar (produto, fornecedor, NCM ou a empresa toda) e fica registrada para as próximas notas. A mais específica vence.',
          '"Substitui qual cálculo" diz qual cálculo padrão ela troca (sem encerramento, ST, carga líquida, uso e consumo). Para deixar uma conta como padrão, crie a fórmula para todas as empresas, sem filtros, e escolha o cálculo. Devolução, remessa e ST já retido nunca são substituídos.',
          'Variáveis do crédito: icms_origem (destacado), credito_sn (o que o fornecedor do Simples transfere) e credito (o destacado ou, sem ele, o do Simples).',
          'Regra nova ou alterada fica "a conferir" até o time fiscal conferir; o resultado que a usa mostra "a conferir".',
        ],
      },
      {
        title: 'Resultados',
        items: [
          'Confere, Cobrou a mais (candidata a pedido de revisão), Cobrou a menos e SEFAZ não calculou (risco, não economia).',
          'Sem regra: algum item não tem alíquota ou regra na tabela — nunca vira "cobrou a mais". Pendente: sem o XML completo (ou só com o resumo da SEFAZ).',
          'Documento de trabalho: não substitui o extrato nem o DAE oficiais. Pauta/PMPF, frete FOB (CT-e) e alíquotas especiais: conferir à parte.',
        ],
      },
      {
        title: 'Valor da guia e relatório',
        items: [
          '"Valor da guia ajustada" = o cobrado no extrato menos o que foi cobrado a mais (o que vai para pedido de revisão). As notas cobradas a menos, sem regra ou pendentes ficam pelo valor cobrado.',
          '"Relatório PDF" gera o relatório do mês para guardar ou mandar ao cliente: o resumo com a guia ajustada, as notas para pedir revisão, todas as notas com o cálculo usado e as regras e fórmulas aplicadas, com o fundamento.',
          '"Exportar CSV" traz as mesmas notas numa planilha (abre no Excel em português).',
          '"Pedido de revisão" (aparece quando há notas cobradas a mais) gera o rascunho para levar à SEFAZ-PE pelo e-Fisco: contribuinte e extrato, o valor contestado e o que entende devido, as notas cobradas a mais com o cálculo, a regra e o fundamento dela, e espaço para a assinatura. Baixe o PDF ou use "Copiar texto" para colar no formulário. Notas com regra "a conferir" vêm marcadas; confira o serviço no e-Fisco, os valores e o enquadramento antes de protocolar.',
        ],
      },
    ],
    related: ['auditoria', 'notas-fiscais', 'retencoes'],
  },
  {
    id: 'auditoria',
    title: 'Auditoria tipo malha',
    group: 'Obrigações e controles',
    route: '/auditoria',
    summary: 'Os cruzamentos que a fiscalização costuma fazer, encontrados antes dela: um laudo por empresa e mês.',
    sections: [
      {
        title: 'O que é verificado',
        items: [
          'Integridade das notas emitidas pela empresa: lacuna na numeração por série, o mesmo número com duas chaves, devolução sem a nota original e entradas que ficaram só com o resumo da SEFAZ.',
          'Coerência dos itens das notas emitidas: CFOP × destino, alíquota interestadual (4% no importado), regime do emitente × CST/CSOSN, CFOP de ST × CST, CEST nos itens com ST e o grupo IBS/CBS das NF-e de 2026.',
          'Anomalias: faturamento do mês acima de 3 vezes a média dos meses anteriores, cancelamento de NFC-e acima de 5% e receita perto do sublimite / limite do Simples Nacional ou do MEI.',
        ],
      },
      {
        title: 'Como funciona',
        items: [
          'Roda sozinha todo dia (05:30) para a competência anterior e a atual das empresas com "Auditoria de notas fiscais" no plano; "Rodar auditoria" roda na hora para qualquer mês.',
          'Cada achado vira uma pendência (aparece também em Pendências): fecha sozinho quando o indício some; resolver ou desconsiderar pede comentário.',
          '"Laudo PDF" e "Exportar CSV" geram o laudo do mês com os achados e os fundamentos.',
        ],
      },
      {
        title: 'Regras e conferência',
        items: [
          'A visão "Regras" mostra cada regra com o fundamento legal, o link oficial e a vigência.',
          'Uma regra que o time fiscal ainda não conferiu gera achados "a conferir"; depois de "Marcar como conferida", os achados passam a ser indícios. Desativar uma regra tira os achados dela das próximas auditorias.',
          'Os achados são indícios para conferência, nunca infração afirmada.',
        ],
      },
      {
        title: 'Ainda não cobre',
        items: ['A malha do Simples (receita das notas × receita declarada no PGDAS-D) depende da importação do PGDAS, que ainda não existe.'],
      },
    ],
    related: ['pendencias', 'notas-fiscais', 'apuracao'],
  },
  {
    id: 'apuracao',
    title: 'Apuração',
    group: 'Obrigações e controles',
    route: '/apuracao',
    summary: 'Faturamento, RBT12, impostos estimados e fechamento do mês de cada empresa da carteira.',
    sections: [
      {
        title: 'Como usar',
        items: [
          'As setas trocam o mês; os chips filtram por regime; os atalhos mostram as empresas com alerta, sem nota de saída, a fechar e fechadas.',
          'Clique numa empresa para ver o detalhe do mês, os 13 meses anteriores e fechar o período.',
        ],
      },
      {
        title: 'Limites',
        items: [
          'É uma estimativa pelas notas importadas (canceladas fora).',
          'Não considera folha (fator R), segregação de ST/monofásico nem receita sem nota — confira no PGDAS/DCTFWeb antes de emitir a guia.',
        ],
      },
    ],
    related: ['empresas'],
  },
  {
    id: 'relatorios',
    title: 'Relatórios e simulação de regimes',
    group: 'Obrigações e controles',
    route: '/relatorios',
    summary: 'Relatório mensal para o cliente, curva ABC de compras e simulação de Simples × Presumido × Real com os números das notas.',
    sections: [
      {
        title: 'Relatório mensal',
        items: [
          'Faturamento, impostos estimados (os mesmos da Apuração), compras, entradas e saídas por CFOP, retenções, pendências abertas, achados da auditoria e a evolução de 13 meses.',
          '"Relatório PDF" gera a versão para enviar ao cliente.',
        ],
      },
      {
        title: 'Curva ABC de compras',
        items: [
          'As compras (notas de entrada, canceladas fora) dos últimos 3, 6 ou 12 meses, por produto ou por fornecedor, do maior para o menor valor.',
          'Curva A: o que soma até 80% do valor; B: até 95%; C: o restante.',
        ],
      },
      {
        title: 'Simulação de regimes',
        items: [
          'Roda as regras da Apuração nos 12 meses até a competência como se a empresa fosse do Simples Nacional, do Lucro Presumido e do Lucro Real, e destaca o de menor carga.',
          'Fora do Simples entram o ISS (alíquota informada) sobre os serviços e o saldo de ICMS destacado nas notas (saídas menos entradas); no Lucro Real, IRPJ e CSLL sobre uma margem de lucro informada.',
          'É uma estimativa: não considera folha (fator R), receitas sem nota, ST/monofásico nem benefícios fiscais. As premissas aparecem embaixo do resultado.',
        ],
      },
    ],
    related: ['apuracao', 'retencoes'],
  },
  {
    id: 'reforma-aliquotas',
    title: 'Reforma Tributária: Alíquotas IBS/CBS',
    group: 'Reforma Tributária',
    route: '/reforma/aliquotas-ibs-cbs',
    summary: 'As alíquotas de referência de IBS e CBS de cada ano e se a conferência das notas aponta diferença naquele ano.',
    sections: [
      {
        title: 'O que a tela mostra',
        items: [
          'Uma linha por ano, com a CBS, o IBS estadual e o IBS municipal (em %), o status, se o ano "Gera achado", o fundamento e o link do ato oficial.',
          'Os avisos no topo dizem quando o ano corrente ou o seguinte não tem alíquota oficial cadastrada: nesses anos a conferência não compara as alíquotas de IBS/CBS das notas.',
        ],
      },
      {
        title: 'Status',
        items: [
          'Lei: existe ato oficial publicado. A conferência compara as alíquotas das notas do ano e aponta erro na diferença.',
          'Pendente: aguardando o ato oficial. Aparece só como referência, sem achado.',
          'Estimativa: número de estudo ou projeção, sem ato. Aparece só como referência, sem achado.',
        ],
      },
      {
        title: 'Cuidados',
        items: [
          'A tela é de consulta para o escritório. Quem cadastra e altera os anos é a plataforma.',
          'Confira o ato oficial pelo link antes de usar o número em qualquer conclusão.',
        ],
      },
    ],
    related: ['reforma-calculadora'],
  },
  {
    id: 'reforma-calculadora',
    title: 'Reforma Tributária: Calculadora IBS/CBS',
    group: 'Reforma Tributária',
    route: '/reforma/calculadora',
    summary: 'Simula o IBS e a CBS de uma operação, com a alíquota do ano e a memória de cálculo. Nada é gravado.',
    sections: [
      {
        title: 'Como usar',
        items: [
          'Informe o ano e a base de cálculo (o valor da operação, sem IBS e CBS). Informe também o cClassTrib (6 dígitos), o NCM (8 dígitos) ou os dois. A data da operação é opcional e só é obrigatória quando o cClassTrib muda de regra dentro do ano.',
          'O resultado traz o total, o valor por tributo (CBS, IBS estadual e IBS municipal), os avisos, as alíquotas do ano com a fonte, a classificação, a situação do NCM e a memória de cálculo, que pode ser copiada.',
          'O cálculo e a memória vêm prontos do Taxify; a tela só exibe. Nada da simulação é gravado.',
        ],
      },
      {
        title: 'Selo Oficial × Referência',
        items: [
          'Oficial: as alíquotas do ano têm ato oficial publicado (status Lei).',
          'Referência: as alíquotas do ano ainda não têm lei (pendente ou estimativa). O número é de referência, não oficial.',
          'Sem alíquota cadastrada para o ano, a simulação não é calculada e a tela diz o motivo.',
        ],
      },
      {
        title: 'Avisos de simulação',
        items: [
          'É uma simulação: não considera Imposto Seletivo, diferimento, crédito, split payment nem regimes específicos.',
          'Sem cClassTrib, a simulação usa tributação integral; o NCM sozinho não muda o cálculo. Com o cClassTrib, a redução vem da tabela oficial carregada; sem a tabela, a tela avisa que não foi possível aplicá-la.',
          'Em 2026 aparece também o aviso do ano de teste, cujo texto ainda deve ser validado pelo Fiscal: trate como referência.',
        ],
      },
    ],
    related: ['reforma-aliquotas', 'notas-fiscais'],
  },
  {
    id: 'reforma-credito-estoque',
    title: 'Reforma Tributária: Crédito de estoque',
    group: 'Reforma Tributária',
    route: '/reforma/credito-estoque',
    summary: 'Levantamento de quais empresas podem ter direito ao crédito presumido de CBS sobre o estoque de 31/12/2026, pelo regime cadastrado.',
    sections: [
      {
        title: 'O que é (e o que não é)',
        paragraphs: [
          'É um levantamento para o time fiscal avisar os clientes. Não é cálculo de crédito: a elegibilidade de cada bem e o valor dependem do inventário e da análise do responsável técnico. A tela traz o texto fixo com a base legal (LC 214/2025, art. 381); a classificação é referência, a validar pelo Fiscal.',
        ],
      },
      {
        title: 'Como ler',
        items: [
          'Classificação pelo regime cadastrado: Hipótese I, Hipóteses II e III, Sem regime (cadastre o regime da empresa) e Fora. O motivo de cada uma aparece no detalhe.',
          'Compras do ano: a soma das compras de 2026 das notas de entrada. A cobertura diz se os meses avaliados têm nota de entrada (completa, parcial ou sem entradas); com cobertura parcial as compras podem estar subestimadas.',
          'Os cartões de classificação e de situação do contato filtram a lista. Há busca por razão social ou CNPJ, filtro de cobertura e ordem. "Exportar CSV" gera a planilha da lista.',
        ],
      },
      {
        title: 'Detalhe e situação do contato',
        items: [
          'O detalhe mostra a classificação com a memória (o regime usado e o critério), as compras por mês, por CST de PIS e os 10 NCM de maior valor. São fatos das notas, sem dizer o que entra no crédito.',
          'Situação do contato: Não avaliada, Avisada, Inventário recebido ou Descartada, com observação opcional e histórico de quem mudou e quando. "Atualizar agora" recalcula a empresa; há um intervalo mínimo entre atualizações.',
        ],
      },
      {
        title: 'Disponibilidade',
        items: [
          'A tela só aparece quando o levantamento está ligado no ambiente. Depois do encerramento do levantamento, a lista e o CSV continuam como histórico, mas não dá mais para atualizar nem mudar a situação.',
          'Alterar a situação e atualizar exigem a permissão de fechar a apuração, e o escritório fora do somente leitura.',
        ],
      },
    ],
    related: ['reforma-aliquotas', 'apuracao', 'empresas'],
  },
  {
    id: 'empresas',
    title: 'Empresas, certificado A1 e captura SEFAZ',
    group: 'Configuração',
    route: '/cadastro/empresas',
    summary: 'Cadastro das empresas, regime tributário, certificado A1 e a captura de notas direto na SEFAZ.',
    sections: [
      {
        title: 'Regime tributário',
        paragraphs: [
          'Informe o regime (com o histórico por período). Ele é usado na Apuração, nas checagens e nas Retenções (como compensar). Sem regime a empresa ganha uma pendência.',
        ],
      },
      {
        title: 'Certificado A1',
        items: [
          'Envie o .pfx com a senha; o arquivo e a senha são guardados cifrados. Uma filial usa o certificado da matriz (mesma raiz de CNPJ).',
          'O certificado é usado na captura pela SEFAZ e para assinar a Ciência e a manifestação.',
          'Vencido ou vencendo em 30 dias vira pendência.',
        ],
      },
      {
        title: 'Captura pela SEFAZ',
        items: [
          'Roda de hora em hora para as empresas com certificado e "Integração SEFAZ" no plano, de qualquer estado. "Capturar agora" roda na hora, respeitando a espera que a SEFAZ exige entre consultas.',
          'CT-e pela SEFAZ: com o mesmo certificado, a captura também busca os CT-e em que a empresa participa. O bloco "CT-e pela SEFAZ" mostra a última consulta, a situação, os CT-e e eventos novos e quando a próxima consulta é liberada; um aviso aparece se a SEFAZ pedir para aguardar.',
          'O painel "Entradas que a SEFAZ entregou só como resumo" mostra as notas ainda sem XML e a situação da Ciência de cada uma; "Reenviar ciência" recoloca na fila uma ciência recusada.',
          'Captura de NFS-e pelo Ambiente Nacional: com "Integração NFS-e Nacional" no plano, roda de hora em hora com o mesmo certificado; o status e o botão "Capturar NFS-e agora" ficam na mesma seção.',
        ],
      },
    ],
    related: ['manifestacao', 'planos'],
  },
  {
    id: 'usuarios',
    title: 'Usuários',
    group: 'Configuração',
    route: '/cadastro/usuarios',
    summary: 'As pessoas do escritório, o perfil de acesso de cada uma e as empresas que ela atende.',
    sections: [
      {
        title: 'Cadastro',
        items: [
          'Informe nome, CPF ou CNPJ, login, e-mail e senha (com o mínimo de caracteres mostrado na tela e no máximo 72 bytes). Ao trocar a senha de uma pessoa, as sessões abertas dela são encerradas e ela recebe um aviso por e-mail.',
          'A sua própria senha se troca em Minha conta, que pede a senha atual.',
          'A lista tem busca por nome.',
        ],
      },
      {
        title: 'Tipo e perfis de acesso',
        items: [
          'O administrador do escritório vê e altera tudo do escritório. Os demais usam perfis de acesso, que definem quais módulos a pessoa vê: Fiscal, Contábil, Financeiro, Departamento pessoal e Gestão (vê tudo, sem alterar). Pode marcar mais de um; sem nenhum, a pessoa só entra no sistema.',
          'O menu esconde o que o perfil não pode usar.',
        ],
      },
      {
        title: 'Carteira',
        items: [
          'Em "Vincular empresa", escolha as empresas que a pessoa atende. Os perfis dizem o que ela faz; a carteira diz em quais empresas. Apuração, Pendências e Retenções mostram só as empresas da carteira.',
        ],
      },
      {
        title: 'Cuidados',
        items: ['Com o escritório em somente leitura, criar e editar usuários fica desabilitado, com o motivo.'],
      },
    ],
    related: ['empresas', 'minha-conta'],
  },
  {
    id: 'minha-conta',
    title: 'Minha conta',
    group: 'Configuração',
    route: '/minha-conta',
    summary: 'A sua senha e os avisos que chegam no seu e-mail.',
    sections: [
      {
        title: 'Senha',
        items: [
          'Informe a senha atual, a nova e a confirmação. A nova precisa ter o mínimo de caracteres mostrado na tela e no máximo 72 bytes.',
          'Ao trocar, você recebe um aviso por e-mail.',
        ],
      },
      {
        title: 'Avisos por e-mail',
        items: [
          'Resumo diário de pendências altas: um e-mail por dia útil, por volta das 7h50 (horário de Recife), com as pendências de severidade alta que surgiram nas empresas da sua carteira. Cada pendência é avisada uma vez; sem novidade, não chega e-mail.',
          'O aviso fica indisponível para quem não tem acesso ao painel de pendências; peça ao administrador um perfil com acesso às notas fiscais.',
        ],
      },
    ],
    related: ['usuarios', 'pendencias'],
  },
  {
    id: 'regras-fiscais',
    title: 'Regras fiscais por produto e retificação',
    group: 'Configuração',
    summary: 'Regras de CFOP, NCM e tributos por produto (e fornecedor), as divergências e a retificação do XML.',
    sections: [
      {
        title: 'Regras',
        items: [
          'Ficam no cadastro da empresa. Uma regra vale para um código de produto — de todos os fornecedores ou de um fornecedor específico (a do fornecedor tem preferência).',
          'O 1º dígito do CFOP segue a operação de cada nota: uma regra 1102 vale como 2102 numa compra interestadual.',
          '"Sugerir regras" propõe regras a partir das notas recebidas, já com o CFOP de entrada equivalente.',
        ],
      },
      {
        title: 'Divergências e retificação',
        items: [
          'Notas de entrada que não batem com a regra aparecem na aba Divergências da nota.',
          '"Retificar" gera uma versão do XML com o CFOP/NCM da regra; as exportações passam a usar essa versão. O DANFE continua mostrando o que foi emitido.',
          'Notas emitidas pela própria empresa não são checadas nem retificadas.',
        ],
      },
    ],
    related: ['notas-fiscais'],
  },
  {
    id: 'planos',
    title: 'Planos e serviços',
    group: 'Configuração',
    route: '/cadastro/planos',
    summary: 'O que cada serviço do plano liga para as empresas que o assinam.',
    sections: [
      {
        title: 'Serviços',
        items: [
          'Importação de XML fiscal: coloca a empresa na importação automática. A fonte vem das integrações abaixo.',
          'Integração SIEG: NF-e (entradas e saídas) e NFS-e pelo SIEG.',
          'Integração SEFAZ (certificado A1): captura das entradas direto na SEFAZ.',
          'Integração NFS-e Nacional: captura das NFS-e prestadas e tomadas direto no Ambiente Nacional, com o certificado A1.',
          'Manifestação do destinatário: Ciência automática na SEFAZ e a tela de Manifestação (precisa da Integração SEFAZ).',
          'Auditoria de notas fiscais: a Auditoria tipo malha roda sozinha todo dia para a empresa.',
          'Acesso multiusuário e Relatórios.',
        ],
      },
    ],
    related: ['empresas'],
  },
  {
    id: 'assinatura',
    title: 'Assinatura e planos do Taxify',
    group: 'Configuração',
    route: '/assinatura',
    summary: 'Veja o plano do seu escritório, compare os planos do Taxify, simule o valor para o número de empresas e peça a contratação ou a troca de plano.',
    sections: [
      {
        title: 'O que a tela mostra',
        items: [
          'A situação do escritório (teste grátis, somente leitura, liberado), o que está em uso (empresas e usuários) e as formas de pagamento previstas.',
          'Um card por plano disponível: limites, módulos incluídos, faixas de preço e o valor para o seu uso, mensal ou anual (quando o plano oferece anual).',
          '"Preço a definir" e "Preço provisório" aparecem como tal: o valor ainda não é final e a CS Hub confirma na contratação.',
          '"Como chegamos neste valor" abre a memória de cálculo: a faixa em que o número de empresas caiu e, no anual, o desconto.',
        ],
      },
      {
        title: 'Seu plano',
        items: [
          'Quando a CS Hub registra o plano do escritório, o bloco "Seu plano" aparece acima dos planos: plano, versão, ciclo (mensal ou anual), início, faixa de empresas contratada, limites com o uso ("12 de 30 empresas"; sem limite aparece "ilimitado") e os módulos incluídos.',
          'O administrador vê também o valor do ciclo (no anual, "equivale a" é só o valor dividido por 12, como texto) e "Como chegamos neste valor", com a conta passo a passo. Os demais perfis veem o plano, o ciclo, a faixa, os limites e os módulos, sem valor.',
          '"Preço provisório" quer dizer que o valor da versão ainda pode mudar; o seu plano continua na versão contratada até a CS Hub fazer a troca com você.',
          '"Acima do limite": o escritório tem mais empresas ou usuários do que o plano permite. Nada é apagado nem inativado. Enquanto a CS Hub não ativar os limites, é só um aviso; depois, novos cadastros ficam bloqueados até o uso ficar abaixo do limite. Para sair do limite, inative empresas (elas não ocupam vaga) ou exclua usuários que não usa, ou peça a troca de plano.',
          '"Faixa divergente": o número de empresas passou da faixa contratada. O valor continua o do contrato e a CS Hub ajusta a faixa.',
          'Escritório liberado antes do registro do plano aparece como "Liberado pela CS Hub", sem plano e sem limite. A cobrança é feita pela CS Hub: não há pagamento nem fatura nesta tela.',
          'No card do plano atual aparece "Seu plano"; o administrador pede a troca escolhendo outro plano e usando "Solicitar troca de plano".',
        ],
      },
      {
        title: 'Simular outro número de empresas',
        paragraphs: ['Digite uma quantidade (de 1 a 100.000) para ver os valores como se o escritório tivesse esse número de empresas. Limpe o campo para voltar ao uso atual. O valor da faixa é o da faixa inteira, não um valor por empresa.'],
      },
      {
        title: 'Pedir a contratação',
        items: [
          'Só o administrador do escritório pede. Os demais perfis veem os planos e são orientados a falar com o administrador.',
          'Escolha o plano e o ciclo e use "Quero contratar". Nesta etapa a contratação online ainda não está disponível: nada é cobrado e nenhum dado de pagamento é pedido. A CS Hub recebe o pedido e entra em contato pelo e-mail ou telefone cadastrados.',
          'Se o escritório já tem um pedido aberto, pedir de novo troca a sua escolha, sem novo aviso à CS Hub.',
          'Sem escolher plano, "Quero conversar com a CS Hub" registra o interesse. O WhatsApp da CS Hub continua como segunda opção.',
          'Escritório suspenso pela CS Hub não contrata por aqui: contratar não tira a suspensão. Fale com a CS Hub.',
        ],
      },
    ],
    related: ['planos', 'minha-conta'],
  },
  {
    id: 'plataforma',
    title: 'Plataforma (administração da CS Hub)',
    group: 'Plataforma',
    route: '/plataforma/escritorios',
    summary: 'O console dos escritórios assinantes, o modo de captura do SIEG, a captura de todos os escritórios e a edição das alíquotas IBS/CBS.',
    sections: [
      {
        title: 'Quem vê',
        paragraphs: ['Só o administrador da plataforma: para os demais perfis o menu não mostra o grupo e as rotas não abrem. Não há dado fiscal dos clientes nestas telas.'],
      },
      {
        title: 'Escritórios',
        items: [
          'Lista com busca por nome ou CNPJ do escritório, filtro de situação, filtro "Plano" (todos, sem plano, com plano ou um plano do catálogo) e o filtro "Só liberados na migração e não revisados". Os filtros e a página ficam na URL; a coluna "Plano" mostra o plano e o ciclo, "Sem plano" ou o selo "Acima do limite".',
          '"Gerenciar" abre o escritório: situação de acesso, teste, dados de contato e o histórico de eventos.',
          'Ações: marcar como revisado, estender o teste, converter em teste, liberar (com prazo opcional), suspender (motivo obrigatório), reativar e cancelar a conta. Suspender e cancelar deixam o escritório em somente leitura e as capturas paradas; os dados não são apagados. Cada ação é registrada com quem fez e quando.',
        ],
      },
      {
        title: 'Plano do escritório',
        items: [
          'No Gerenciar, a seção "Plano" mostra o vínculo atual (plano, versão, ciclo, faixa, valor, limites com o uso, módulos, observação interna e a memória de cálculo) e o histórico de todos os vínculos, do mais novo para o mais antigo.',
          '"Vincular plano" e "Trocar plano": escolha o plano (só os que o escritório poderia ver, com preço definido e a versão publicada vigente), o ciclo (anual só se a versão tem), a faixa (a calculada pelo uso ou uma acima; nunca abaixo), o início do contrato e uma observação interna sem CNPJ nem dado de empresa cliente. O valor é calculado pelo Taxify, nunca digitado, e aparece a cada mudança, com a memória de cálculo, o tipo da troca e se o valor sobe, desce ou fica igual. A troca pede o motivo.',
          'O plano e os limites valem na hora em que o vínculo é gravado; o início é só a data comercial do contrato. Publicar uma versão nova do plano não muda nenhum vínculo: a troca de versão é feita escritório a escritório, escolhendo o plano de novo.',
          'Escritório acima do limite do plano: o aviso mostra os números e o botão vira "Vincular mesmo assim". Nada é apagado nem inativado; só novos cadastros ficam bloqueados até o uso ficar abaixo do limite ou o plano mudar.',
          'Se alguém publicou uma versão nova ou trocou o plano enquanto a tela estava aberta, o Taxify avisa, recarrega e cota de novo antes de gravar.',
          '"Encerrar vínculo" (com motivo) deixa o escritório sem plano e sem limite, como antes do vínculo. Cancelar o escritório ou convertê-lo em teste também encerra o vínculo.',
          'Escritório em teste ou bloqueado só ganha plano junto com "Liberar": ligue "Vincular plano agora" no diálogo. Suspenso, cancelado e o escritório isento (CS Hub) não têm plano.',
          'Os limites do plano só bloqueiam o cadastro depois que a CS Hub ligar a chave de limites no ambiente; antes disso o Taxify só mostra o aviso. Os módulos do plano são só vitrine: nenhum módulo liga ou desliga funcionalidade.',
          'Em "Pedidos de contratação", "Liberar com este plano" abre o Gerenciar do escritório com o plano e o ciclo do pedido preenchidos; ao gravar, o pedido é marcado como tratado.',
        ],
      },
      {
        title: 'Modo de captura do SIEG',
        items: [
          'No escritório, a seção "Modo de captura do SIEG" mostra o modo em vigor: por período, NSU em paralelo (com a data) ou NSU.',
          'Ao ligar o NSU, o modo por período continua em paralelo até a data escolhida, para comparar os dois; depois só o NSU captura.',
          'Se o NSU estiver desligado no ambiente, a troca é gravada, mas nada roda por NSU até ele ser ligado; a tela avisa e mostra o que ficou gravado.',
          'A ficha mostra a situação da chave do SIEG do escritório (nunca a chave) e a lista do que falta para ligar o NSU: ✓ pronto, ✗ pendente.',
          'Saída do paralelo: com o escritório em paralelo, a ficha mostra a data-alvo (e "Atrasado" quando ela passou), a sequência de dias aprovados, as verificações do dia e a tabela dos dias. "Encerrar paralelo" só habilita com o critério cumprido; "Encerrar mesmo assim" pede um motivo da lista e uma confirmação. "Rodar verificação agora" pede uma rodada, que sai no próximo minuto.',
        ],
      },
      {
        title: 'Captura por NSU (saúde)',
        items: [
          'Item "Captura NSU (saúde)" do grupo Plataforma, na rota /plataforma/captura-nsu: o e-mail de alerta aponta para ela.',
          'Saúde por escritório: modo, saúde com os motivos, atraso do NSU, primeira carga, o que o fluxo fez hoje, erros de leitura abertos e o critério do paralelo. Filtros por saúde e modo, ordem e página ficam na URL.',
          'Erros de leitura: os documentos que o leitor não entendeu, com o resumo por motivo e o tipo do XML. "Reprocessar" pede a nova tentativa ao ciclo do NSU do escritório; o resultado aparece na lista depois e um documento pode continuar falhando.',
          'Só nome de escritório, lote, NSU e contagens: nada de empresa, CNPJ, chave de acesso nem a chave do SIEG.',
        ],
      },
      {
        title: 'Captura da plataforma',
        items: [
          'Aparece no menu só quando a visão da plataforma está ligada no ambiente. Mostra a fila do SIEG e a captura de todos os escritórios, com o nome e o estabelecimento das empresas, sem CNPJ. As situações são as da tela Captura de XML.',
        ],
      },
      {
        title: 'Alíquotas IBS/CBS (edição)',
        items: [
          'Cadastro dos anos: ano, status (Lei, Pendente ou Estimativa), as três alíquotas, o fundamento e o link do ato oficial. Com status Lei o fundamento e o link são obrigatórios; com Pendente as alíquotas são opcionais.',
          'Só o status Lei faz a conferência das notas apontar diferença. Não há exclusão: para tirar um ano da conferência, mude o status para Pendente.',
          'Se outra pessoa alterar o ano antes de você salvar, a tela avisa o conflito e é preciso recarregar. O histórico de cada ano guarda quem alterou e quando.',
        ],
      },
    ],
    related: ['captura', 'reforma-aliquotas', 'planos', 'plataforma-planos', 'plataforma-funcionalidades'],
  },
  {
    id: 'plataforma-planos',
    title: 'Planos do Taxify (console da plataforma)',
    group: 'Plataforma',
    route: '/plataforma/planos',
    summary: 'Cadastro dos planos da vitrine, versões, publicação, pré-visualização por escritório e pedidos de contratação.',
    sections: [
      {
        title: 'Plano e versão',
        items: [
          'O plano guarda código (não muda), nome, descrição, ordem, visibilidade e se está ativo. Pública aparece para todos os escritórios; privada só para os escritórios escolhidos. Inativo sai da venda.',
          'Preço, limites e módulos ficam na versão. A versão nasce em rascunho (editável), é publicada (vendida e imutável) e depois fica substituída pela seguinte. Cada plano tem no máximo uma publicada e um rascunho.',
          'Para mudar o que está publicado, use "Nova versão" (cópia da publicada), edite e publique.',
        ],
      },
      {
        title: 'Preço',
        items: [
          'Status: Preço a definir (sem valores), Provisório (com valores e selo) ou Final (o único vendável no pagamento online, em entrega futura).',
          'Modelo: valor fixo mensal ou faixas por número de empresas. A faixa vale inteira (não é valor por empresa), começa em 1, não tem buraco nem sobreposição, e a última termina no limite de empresas ou fica sem teto.',
          'Valores em reais, maiores que zero, com até 2 casas decimais: a tela recusa mais casas, nunca arredonda. O anual é opcional, com desconto de 0 a 100%.',
        ],
      },
      {
        title: 'Módulos e limites',
        paragraphs: ['A lista é fechada no sistema: o console liga ou desliga módulos e ajusta os números, mas não cria regra. Nesta entrega o catálogo é só vitrine e contrato: nada aqui muda o acesso de um escritório.'],
      },
      {
        title: 'Publicar, histórico e pré-visualização',
        items: [
          'Publicar pede o motivo e o registra. O histórico do plano mostra quem fez cada alteração, quando, o motivo e o antes e depois.',
          'A pré-visualização mostra a vitrine como um escritório a veria, com ou sem rascunhos e para um número de empresas simulado.',
        ],
      },
      {
        title: 'Pedidos de contratação',
        paragraphs: ['Lista dos escritórios que pediram para contratar (mais novos primeiro, abertos por padrão). "Marcar como tratado" guarda quem tratou e uma nota curta; não libera o escritório: use as ações da tela de Escritórios.'],
      },
    ],
    related: ['plataforma', 'assinatura'],
  },
  {
    id: 'plataforma-funcionalidades',
    title: 'Funcionalidades (console da plataforma)',
    group: 'Plataforma',
    route: '/plataforma/funcionalidades',
    summary: 'Libera uma funcionalidade por estágio e por escritório, e a desliga em segundos com o kill switch.',
    sections: [
      {
        title: 'Estágios',
        items: [
          'Em desenvolvimento: só os administradores da plataforma. Interna: todos os usuários do escritório da plataforma (CS Hub). Piloto: o CS Hub e os escritórios da lista. Beta: nesta versão, igual ao piloto. Geral: todos os escritórios. Descontinuada: ninguém.',
          'A lista de escritórios é guardada em todos os estágios, mas só vale em Piloto e Beta. O catálogo é fixo no código: o console muda só o estágio, o kill switch e a lista.',
          'Tudo é por escritório (e, em Em desenvolvimento, por usuário): não há recorte por empresa cliente.',
        ],
      },
      {
        title: 'Quem muda o quê',
        items: [
          'Qualquer administrador da plataforma muda o estágio entre Em desenvolvimento, Interna, Piloto, Beta e Descontinuada, edita a lista de escritórios e aciona o kill switch.',
          'Só o dono da plataforma leva uma funcionalidade para Geral, tira de Geral e solta o kill switch das funcionalidades marcadas "Exige dono". Para quem não é dono, esses botões ficam desabilitados com a explicação.',
          'Toda mudança pede o motivo (de 10 a 500 caracteres, sem dado de empresa cliente) e fica no histórico com quem fez e quando.',
        ],
      },
      {
        title: 'Variável de ambiente, kill switch e módulo desligado',
        items: [
          'A variável de ambiente continua como teto: com ela desligada, a funcionalidade fica desligada para todos, seja qual for o estágio. O selo da lista mostra o resultado real: ligada para todos, para o piloto, só para a plataforma, ou desligada e por quê.',
          'O kill switch desliga a funcionalidade para todos, sem mexer no estágio nem na lista; soltá-lo volta ao que o estágio manda. O efeito chega em até cerca de 30 segundos.',
          'Com o módulo desligado no servidor, a tela mostra a faixa "Módulo desligado no servidor": as mudanças não têm efeito até ligar, e as gravações são recusadas.',
          'Se outra pessoa alterar a funcionalidade antes de você gravar, a tela avisa, recarrega os dados e é preciso refazer a mudança.',
        ],
      },
    ],
    related: ['plataforma', 'plataforma-planos'],
  },
];

export const GLOSSARY: GlossaryEntry[] = [
  { term: 'ABRASF', definition: 'Layout de NFS-e usado por muitos municípios antes do padrão nacional. O sistema lê as versões 1.0 e 2.x.' },
  { term: 'Ciência da Operação', definition: 'Evento 210210 em que o destinatário diz à SEFAZ que sabe da nota. Libera o XML completo, mas não conclui a manifestação.' },
  { term: 'Competência', definition: 'O mês a que um valor pertence (ex.: 2026-10). Nas retenções é o mês da nota; nas NFS-e, a competência informada nela.' },
  { term: 'Confirmação da Operação', definition: 'Evento 210200: o destinatário confirma que recebeu a mercadoria. É uma manifestação conclusiva.' },
  { term: 'Desconhecimento da Operação', definition: 'Evento 210220: o destinatário não reconhece a nota (possível uso indevido do CNPJ). O emitente é avisado.' },
  { term: 'Distribuição DF-e', definition: 'Serviço da SEFAZ (NFeDistribuicaoDFe) que entrega, com o certificado A1, as notas em que a empresa é interessada.' },
  { term: 'Manifestação conclusiva', definition: 'Confirmação, Desconhecimento ou Operação não Realizada — a resposta que o destinatário deve dar em até 180 dias.' },
  { term: 'NFS-e nacional', definition: 'NFS-e no padrão do Ambiente Nacional (Sistema Nacional NFS-e), com chave de acesso de 50 dígitos.' },
  { term: 'NSU', definition: 'Número sequencial único da distribuição: a SEFAZ entrega os documentos em sequência e o sistema continua do último NSU lido.' },
  { term: 'Operação não Realizada', definition: 'Evento 210240: a operação foi acordada mas não aconteceu (devolução, recusa no recebimento). Exige justificativa.' },
  { term: 'Origem', definition: 'De onde a nota veio primeiro: SIEG, SEFAZ ou upload manual.' },
  { term: 'Prestada / tomada', definition: 'Na NFS-e: prestada quando a empresa é a prestadora do serviço; tomada quando ela contratou o serviço.' },
  { term: 'RBT12', definition: 'Receita bruta dos 12 meses anteriores — base das faixas do Simples Nacional.' },
  { term: 'Resumo (resNFe)', definition: 'O que a SEFAZ entrega ao destinatário antes da Ciência: chave, emitente, valor e data — sem itens. A nota fica "só resumo" até o XML completo chegar.' },
  { term: 'Retificação', definition: 'Versão do XML gerada pelo sistema com o CFOP/NCM das regras. As exportações usam essa versão; o original é preservado.' },
  { term: 'retTrib', definition: 'Grupo de retenções federais da NF-e (PIS, COFINS, CSLL, IRRF e INSS retidos).' },
];

export const FAQ: FaqEntry[] = [
  {
    question: 'Por que uma nota de entrada aparece só com resumo?',
    answer: 'A SEFAZ só libera o XML completo ao destinatário depois de uma manifestação. Com "Manifestação do destinatário" no plano o Taxify envia a Ciência sozinho e busca o XML na captura seguinte; sem ela, a nota fica completa quando vier pelo SIEG ou por upload.',
    articleId: 'manifestacao',
  },
  {
    question: 'Por que a captura pela SEFAZ não roda para uma empresa?',
    answer: 'Ela precisa de certificado A1 válido (dela ou da matriz), de UF coberta pela captura e de "Importação de XML fiscal" + "Integração SEFAZ" no plano. O status da última captura fica no cadastro da empresa e em Pendências.',
    articleId: 'empresas',
  },
  {
    question: 'Por que uma retenção saiu como "provável indevida"?',
    answer: 'A empresa prestadora é do Simples Nacional e a nota traz retenção de IRRF, PIS, COFINS ou CSLL — retenções que, salvo exceções, não se aplicam ao Simples. Confira e, se for o caso, peça o ajuste ao tomador.',
    articleId: 'retencoes',
  },
  {
    question: 'Resolvi uma pendência e ela voltou. Por quê?',
    answer: 'Se a causa desaparece e depois aparece de novo (ex.: um novo certificado também vencendo), a pendência reabre. Enquanto a causa continuar a mesma, uma pendência fechada à mão fica fechada.',
    articleId: 'pendencias',
  },
  {
    question: 'As NFS-e de um mês antigo não aparecem.',
    answer: 'A busca diária no SIEG cobre os últimos 35 dias. Em NFS-e, vá até o mês e use "Buscar este mês no SIEG" — roda em segundo plano e pode levar alguns minutos.',
    articleId: 'notas-servico',
  },
  {
    question: 'Qual a diferença entre Desconhecimento e Operação não Realizada?',
    answer: 'Desconhecimento é para nota que a empresa não reconhece. Operação não Realizada é para uma operação que existiu, mas não se concretizou (devolução, recusa no recebimento) — e exige justificativa.',
    articleId: 'manifestacao',
  },
];

/** Um passo de um tutorial: o que fazer e, quando há, a tela onde se faz. */
export interface TutorialStep {
  title: string;
  text: string;
  route?: string;
  /** Rótulo do botão que abre a tela (padrão: "Abrir a tela"). */
  routeLabel?: string;
}

/** Um fluxo de trabalho de ponta a ponta, que atravessa várias telas. */
export interface HelpTutorial {
  id: string;
  title: string;
  summary: string;
  minutes: number;
  prerequisites: string[];
  steps: TutorialStep[];
  /** O que costuma dar errado e como sair. */
  pitfalls?: string[];
  /** Artigos relacionados (ids). */
  related?: string[];
}

export const HELP_TUTORIALS: HelpTutorial[] = [
  {
    id: 'tutorial-nova-empresa',
    title: 'Cadastrar uma empresa nova',
    summary: 'Do cadastro até as notas chegando sozinhas: dados, regime, certificado A1, plano e quem atende a empresa.',
    minutes: 10,
    prerequisites: [
      'CNPJ, inscrição estadual (quando houver) e regime tributário da empresa.',
      'O certificado A1 da empresa (.pfx) e a senha — ou o da matriz, que vale para as filiais.',
    ],
    steps: [
      {
        title: 'Crie a empresa',
        text: 'Em Empresas, use "Nova empresa" e preencha documento, nome, inscrição estadual e municipal, CNAE e endereço. A UF decide telas como a Fronteira PE.',
        route: '/cadastro/empresas',
        routeLabel: 'Abrir Empresas',
      },
      {
        title: 'Informe o regime tributário',
        text: 'Na seção de regime, escolha o regime e a data a partir da qual ele vale. Ele é usado na Apuração, nas checagens e nas Retenções; sem regime a empresa ganha uma pendência.',
      },
      {
        title: 'Envie o certificado A1',
        text: 'Em "Certificado A1 e captura pela SEFAZ", envie o .pfx com a senha (ficam guardados cifrados). Ele é usado na captura de notas e para assinar a Ciência e a manifestação.',
      },
      {
        title: 'Assine um plano',
        text: 'Em Assinaturas, use "Nova assinatura" e escolha o plano. Os serviços do plano ligam as integrações: Importação de XML fiscal, SIEG, SEFAZ, NFS-e Nacional, Manifestação e Auditoria.',
      },
      {
        title: 'Vincule quem atende a empresa',
        text: 'Em Usuários, abra o usuário e use "Vincular empresa". A empresa passa a aparecer na carteira dele (Apuração, Pendências, Retenções).',
        route: '/cadastro/usuarios',
        routeLabel: 'Abrir Usuários',
      },
      {
        title: 'Confira se as notas estão chegando',
        text: 'No cadastro da empresa, "Capturar agora" roda a captura pela SEFAZ na hora (respeitando a pausa de 1h da SEFAZ). Depois veja as notas em NF-e e a situação das coletas em Pendências → Saúde das integrações.',
        route: '/pendencias',
        routeLabel: 'Abrir Pendências',
      },
    ],
    pitfalls: [
      'A captura não roda: falta certificado válido, ou o plano não tem "Importação de XML fiscal" + "Integração SEFAZ".',
      'Filial sem certificado próprio usa o da matriz (mesma raiz de CNPJ) — não precisa enviar de novo.',
      'A SEFAZ não entrega as notas emitidas pela própria empresa: as saídas vêm pelo SIEG ou por upload.',
    ],
    related: ['empresas', 'planos'],
  },
  {
    id: 'tutorial-fronteira',
    title: 'Conferir a Fronteira PE do mês',
    summary: 'O ICMS antecipado que o e-Fisco cobra, conferido nota a nota: buscar o extrato, ver o que diverge, comparar com a memória do e-Fisco e decidir.',
    minutes: 15,
    prerequisites: [
      'Empresa de Pernambuco, com a inscrição estadual no cadastro.',
      'O certificado do contador (e-CPF A1) cadastrado nas Integrações do escritório — para o Taxify buscar o extrato e a memória sozinho.',
      'As notas de entrada do mês importadas (XML completo).',
    ],
    steps: [
      {
        title: 'Cadastre o certificado do contador (uma vez só)',
        text: 'No botão "Editar dados do escritório" (canto superior), seção Integrações → "e-Fisco PE · certificado do contador", envie o e-CPF A1. Com ele, o Taxify busca o extrato de todas as empresas de PE todo dia às 7h.',
      },
      {
        title: 'Escolha o mês e a empresa',
        text: 'Na Fronteira PE, escolha o mês nas setas e a empresa. Se o extrato do mês ainda não veio, use "Sincronizar com e-Fisco" (ou "Importar extrato do e-Fisco" com o PDF baixado à mão).',
        route: '/fronteira',
        routeLabel: 'Abrir Fronteira PE',
      },
      {
        title: 'Leia o resumo',
        text: 'Os cartões mostram o cobrado no extrato, o cálculo do Taxify, o cobrado a mais e o cobrado a menos. Os atalhos filtram a lista: cobrou a mais, confere, divergência fiscal, taxa diferente.',
      },
      {
        title: 'Abra o "Ver cálculo" das notas que divergem',
        text: 'O modal mostra o Taxify, o cobrado e a diferença. Em "Buscar cálculo do e-Fisco", o Taxify traz a memória do e-Fisco e compara etapa por etapa: base de partida, agregação, carga líquida ou alíquotas e o ICMS. O que difere fica destacado.',
      },
      {
        title: 'Decida: adotar, ajustar ou contestar',
        text: 'Se o e-Fisco estiver certo, "Adotar o cálculo do e-Fisco" abre a regra já preenchida para as próximas notas — confira e salve. Se a empresa tem um cálculo próprio (ex.: diferencial de alíquota na industrialização em vez da carga líquida), use "Usar fórmula própria" — ela recalcula o mês e as próximas notas. Se o Taxify estiver certo, use o PDF do extrato ("Ver PDF") e a memória para pedir a revisão.',
      },
      {
        title: 'Feche com a guia e o relatório',
        text: 'O cartão "Valor da guia ajustada" mostra quanto pagar depois dos ajustes (o cobrado menos o que vai para revisão). "Relatório PDF" e "Exportar CSV" geram o relatório do mês, com as notas, o cálculo usado e as regras e fórmulas, para guardar e mandar ao cliente.',
      },
      {
        title: 'Confira as regras "a conferir"',
        text: 'Em "Tabela de ICMS e fórmulas", as regras novas ou alteradas ficam "a conferir" até o time fiscal marcar. Enquanto isso, os resultados que as usam também aparecem "a conferir".',
      },
    ],
    pitfalls: [
      '"Sem regra": algum item não tem alíquota ou regra na tabela — nunca vira "cobrou a mais"; cadastre a regra.',
      '"Pendente": a nota não tem o XML completo (só o resumo da SEFAZ). Veja a Manifestação.',
      'O e-Fisco calcula por mercadoria dele, não item a item: numa nota com vários itens ele pode mostrar um grupo só; a comparação usa a soma dos itens.',
      'Desafio do Cloudflare ou login recusado param a sincronização e o motivo aparece na tela: tente mais tarde ou importe o PDF à mão.',
    ],
    related: ['fronteira', 'notas-fiscais'],
  },
  {
    id: 'tutorial-notas-mes',
    title: 'Importar e auditar as notas do mês',
    summary: 'Garantir que todas as notas do mês chegaram, conferir as divergências e deixar a malha limpa.',
    minutes: 15,
    prerequisites: ['Empresa com plano de Importação de XML fiscal e as integrações (SIEG e/ou SEFAZ).'],
    steps: [
      {
        title: 'Veja se tudo chegou',
        text: 'Em NF-e, escolha a empresa e o período. Os cartões de entradas e saídas mostram os totais. O filtro "Origem" com "Só no SIEG" / "Só na SEFAZ" mostra as notas que estão numa fonte e não na outra há mais de 48h.',
        route: '/notas-fiscais',
        routeLabel: 'Abrir NF-e',
      },
      {
        title: 'Importe o que faltar',
        text: '"Importar XML" aceita um XML ou um .zip. A mesma nota vinda de mais de uma fonte é guardada uma vez só; XML de NFS-e enviado por aqui aparece na tela NFS-e.',
      },
      {
        title: 'Trate as divergências',
        text: 'O chip de divergência mostra as entradas que não batem com as regras fiscais por produto. Abra a nota, veja a aba Divergências e, se for o caso, use "Retificar" para gerar o XML com o CFOP/NCM da regra.',
      },
      {
        title: 'Confira as notas',
        text: 'Marque cada nota como conferida ou com divergência — ou "Marcar N da página como conferidas" para conferir em lote. Nota conferida com divergência vira pendência.',
      },
      {
        title: 'Rode a auditoria do mês',
        text: 'Em Auditoria, escolha a competência e a empresa. Ela roda sozinha todo dia às 05:30; "Rodar auditoria" roda na hora. Os achados aparecem por grupo e viram pendências.',
        route: '/auditoria',
        routeLabel: 'Abrir Auditoria',
      },
      {
        title: 'Gere o laudo',
        text: '"Laudo PDF" e "Exportar CSV" trazem os achados do mês com os fundamentos — para guardar ou mostrar ao cliente.',
      },
    ],
    pitfalls: [
      'Entrada que aparece só com resumo: falta a manifestação — veja o tutorial de Manifestação.',
      'Notas canceladas aparecem na lista mas ficam fora dos totais.',
      'Achados de uma regra "a conferir" são indícios ainda não validados pelo time fiscal.',
    ],
    related: ['notas-fiscais', 'regras-fiscais', 'auditoria'],
  },
  {
    id: 'tutorial-manifestacao',
    title: 'Fazer a manifestação do destinatário',
    summary: 'Responder à SEFAZ sobre as notas de entrada dentro do prazo e liberar o XML completo das que vieram só com resumo.',
    minutes: 5,
    prerequisites: [
      'Plano com "Manifestação do destinatário" (junto com "Integração SEFAZ").',
      'Certificado A1 válido da empresa (ou da matriz).',
    ],
    steps: [
      {
        title: 'Abra a lista da empresa',
        text: 'Em Manifestação, escolha a empresa. A lista traz as notas dos últimos 180 dias sem manifestação conclusiva, com o prazo mais próximo primeiro.',
        route: '/manifestacao',
        routeLabel: 'Abrir Manifestação',
      },
      {
        title: 'Comece pelos prazos',
        text: 'O atalho de prazo mostra as notas que vencem em breve. Os outros separam as sem ciência, as só com ciência e as que vieram só com o resumo.',
      },
      {
        title: 'Marque e envie',
        text: 'Marque as notas e use o botão certo: "Confirmar operação" (recebi), "Só ciência" (libera o XML, mas não conclui), "Não realizada" (a operação não aconteceu — pede justificativa de 15 a 255 caracteres) ou "Desconhecer" (não reconheço a nota). Até 100 notas por vez.',
      },
      {
        title: 'Veja o retorno',
        text: 'A SEFAZ responde nota a nota: as registradas saem da lista; as recusadas mostram o motivo na linha.',
      },
      {
        title: 'Confira o XML completo',
        text: 'A nota que só tinha o resumo é liberada pela manifestação e o XML completo chega na captura seguinte — aí ela entra em NF-e com os itens.',
        route: '/notas-fiscais',
        routeLabel: 'Abrir NF-e',
      },
    ],
    pitfalls: [
      'O evento fica registrado na SEFAZ e o emitente vê — não dá para desfazer.',
      'Devolução ou recusa no recebimento é "Não realizada", não "Desconhecer".',
      'Prazo em até 15 dias vira pendência alta.',
    ],
    related: ['manifestacao', 'notas-fiscais'],
  },
  {
    id: 'tutorial-fechamento',
    title: 'Fechar a apuração e as retenções do mês',
    summary: 'O fechamento mensal da carteira: impostos estimados, retenções a recolher e a compensar e o relatório para o cliente.',
    minutes: 20,
    prerequisites: ['As notas do mês importadas (NF-e e NFS-e).', 'O regime tributário de cada empresa informado.'],
    steps: [
      {
        title: 'Revise as retenções',
        text: 'Em Retenções, a competência padrão é o mês anterior; sem empresa escolhida aparece a carteira toda. Veja o que recolher (com o vencimento) e o que compensar. O atalho "provável indevida" mostra retenções de prestador do Simples que merecem ajuste.',
        route: '/retencoes',
        routeLabel: 'Abrir Retenções',
      },
      {
        title: 'Marque o que já foi conferido',
        text: 'Marque as linhas e use "Marcar como conferidas" (fica registrado quem e quando). "Exportar CSV" gera a planilha para emitir as guias.',
      },
      {
        title: 'Confira a apuração da carteira',
        text: 'Em Apuração, as setas trocam o mês e os atalhos mostram as empresas com alerta, sem nota de saída, a fechar e fechadas.',
        route: '/apuracao',
        routeLabel: 'Abrir Apuração',
      },
      {
        title: 'Feche o mês de cada empresa',
        text: 'Clique na empresa para ver o detalhe do mês e os 13 meses anteriores e feche o período.',
      },
      {
        title: 'Envie o relatório ao cliente',
        text: 'Em Relatórios, o relatório mensal traz faturamento, impostos, compras, CFOPs, retenções, pendências e achados. "Relatório PDF" gera a versão para enviar.',
        route: '/relatorios',
        routeLabel: 'Abrir Relatórios',
      },
    ],
    pitfalls: [
      'A apuração é uma estimativa pelas notas: não considera folha (fator R), segregação de ST/monofásico nem receita sem nota — confira no PGDAS/DCTFWeb antes de emitir a guia.',
      'Feriados não entram no vencimento; o ISS vence conforme o município.',
    ],
    related: ['retencoes', 'apuracao', 'relatorios'],
  },
  {
    id: 'tutorial-pendencias',
    title: 'Tratar pendências e achados da auditoria',
    summary: 'Zerar o que falta na carteira por prioridade, registrando o porquê de cada decisão.',
    minutes: 10,
    prerequisites: ['Empresas atribuídas a você (a carteira).'],
    steps: [
      {
        title: 'Abra as pendências da carteira',
        text: 'Em Pendências, deixe a empresa vazia para ver toda a carteira, ou escolha uma. Os chips filtram por situação e severidade; os cartões, por tipo. Comece pelas de severidade alta.',
        route: '/pendencias',
        routeLabel: 'Abrir Pendências',
      },
      {
        title: 'Resolva a causa',
        text: 'Abra a pendência para ir até a tela da causa (certificado, nota, manifestação, retenção). Quando a causa some, a pendência fecha sozinha no próximo recálculo (de hora em hora, ou "Atualizar agora").',
      },
      {
        title: 'Resolva ou desconsidere à mão quando for o caso',
        text: '"Resolver" e "Desconsiderar" pedem um comentário e registram quem e quando. Uma pendência fechada à mão fica fechada enquanto a causa for a mesma.',
      },
      {
        title: 'Trate os achados da auditoria',
        text: 'Em Auditoria, os achados aparecem por grupo, com o fundamento. Resolva, desconsidere ou reabra — o mesmo achado é a pendência em Pendências.',
        route: '/auditoria',
        routeLabel: 'Abrir Auditoria',
      },
      {
        title: 'Acompanhe as integrações',
        text: 'Embaixo, em Pendências, a saúde das integrações mostra a última coleta da SEFAZ e da NFS-e Nacional de cada empresa e as falhas dos últimos 7 dias.',
      },
    ],
    pitfalls: [
      'Pendência que volta: a causa apareceu de novo (ex.: um novo certificado também vencendo).',
      'Uma regra da auditoria pode ser desativada na visão "Regras" — os achados dela saem das próximas auditorias.',
    ],
    related: ['pendencias', 'auditoria'],
  },
];

export function findTutorial(id: string | null | undefined): HelpTutorial | undefined {
  return HELP_TUTORIALS.find((tutorial) => tutorial.id === id);
}

/** Artigos do grupo Plataforma são internos da CS Hub: só o admin da plataforma os vê (lista, busca, URL e relacionados). */
export function isArticleVisible(article: HelpArticle | undefined, platformAdmin: boolean): boolean {
  return !!article && (platformAdmin || article.group !== 'Plataforma');
}

export function findArticle(id: string | null | undefined): HelpArticle | undefined {
  return HELP_ARTICLES.find((article) => article.id === id);
}
