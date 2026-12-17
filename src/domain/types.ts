/**
 * Contrato de tipos da Áurea Custódia.
 *
 * Espelha fielmente o modelo de dados do MVP monolítico (aurea-mvp-teste.html,
 * seedState linhas 853-882) e a correspondência com o schema de 9 tabelas
 * descrita na Seção 2.5 do documento técnico.
 *
 * CONVENÇÕES INEGOCIÁVEIS — valem em todo o projeto:
 *
 *  - Dinheiro é SEMPRE inteiro em centavos. R$ 285,00 é 28500, nunca 285.0.
 *    Ponto flutuante erra centavos; inteiro nunca erra. A formatação para
 *    exibição acontece num único lugar: `brl()` em domain/money.ts.
 *
 *  - Datas existem em duas formas, e a distinção é semântica:
 *      * `Timestamp` (number, Date.now()) para tudo que precisa de ordenação
 *        ou janela de tempo — negociações, médias de 7 dias, mediana 24h.
 *      * `DateBR` (string 'dd/mm/aaaa') para campos congelados por regra de
 *        negócio — a data de emissão do recibo não muda quando a moeda troca
 *        de dono.
 *
 *  - Identificadores são sequenciais e persistentes, gerados a partir de
 *    `state.seq`: RO-000001 (moeda), REC-000001 (recibo, espelha a moeda),
 *    RO-ENV-0001 (protocolo de envio).
 */

/** Milissegundos desde a época Unix (Date.now()). */
export type Timestamp = number

/** Data já formatada para exibição no padrão brasileiro: 'dd/mm/aaaa'. */
export type DateBR = string

/** Valor monetário inteiro, em centavos. R$ 285,00 === 28500. */
export type Cents = number

/** Chave de usuário no estado. No MVP é o e-mail; em produção vira U-0001. */
export type UserEmail = string

// ---------------------------------------------------------------------------
// Moedas e recibos de custódia
// ---------------------------------------------------------------------------

/**
 * Situação física do item dentro da operação de custódia.
 * 'Recebido' = chegou ao centro; 'Armazenado' = já em cofre.
 */
export type StatusFisico = 'Recebido' | 'Armazenado'

/** Situação do registro digital. No MVP toda moeda validada nasce 'Validado'. */
export type StatusDigital = 'Validado'

/**
 * Situação do recibo.
 * 'Ativo' = em custódia e negociável;
 * 'Extinto' = moeda retirada fisicamente (bloco 10), recibo invalidado de forma irreversível;
 * 'Bloqueado' = bloqueado por inadimplência financeira ou restrição administrativa (bloco C-5).
 */
export type StatusRecibo = 'Ativo' | 'Extinto' | 'Bloqueado'

/**
 * Recibo de custódia. Relação 1:1 com a moeda — desnormalização consciente
 * descrita na Seção 2.5 do documento técnico.
 *
 * Chamava-se `Nft` até 10/09/2026. O jurídico proibiu a palavra em 09/09/2026
 * (D-4), e o nome do tipo conta porque este repositório é público — quem lê o
 * código lê o produto. A troca zerou o banco pela subida de STORE_KEY para
 * `aurea-market-v7`, o que só é barato enquanto não há cliente real.
 */
export interface Recibo {
  /** Deriva do código da moeda: RO-000042 -> REC-000042. */
  codigo: string
  /** Hash curto no formato 0xA1B2...C3D4. SIMULADO — não há blockchain. */
  hash: string
  /** Congelada na emissão: não muda quando a moeda troca de dono. */
  dataEmissao: DateBR
  status: StatusRecibo
}

/** Moeda física em custódia, com seu recibo embutido. */
export interface Coin {
  /** Código sequencial global da moeda: 'RO-000042'. */
  id: string
  /** Chave do catálogo COIN_TYPES. */
  tipoMoeda: string
  ano: number
  /** Data de aquisição pelo dono ATUAL — reescrita a cada transferência. */
  entrada: DateBR
  statusFisico: StatusFisico
  statusDigital: StatusDigital
  valorEstimado: Cents
  /** Protocolo de envio que originou a moeda: 'RO-ENV-0001'. */
  protocolo: string
  /** true quando a moeda já mudou de dono ao menos uma vez ('Alienado' na auditoria). */
  transferido?: boolean
  recibo: Recibo
}

// ---------------------------------------------------------------------------
// Usuário
// ---------------------------------------------------------------------------

/** Preferências de segurança e notificação (tela 3.2). */
export interface UserSettings {
  twoFA: boolean
  notifEnvios: boolean
  notifNegociacoes: boolean
  notifNovidades: boolean
}

export interface User {
  name: string
  /** Saldo em centavos. */
  balance: Cents
  /**
   * Senha sobrescrita pelo usuário. Ausente = vale a senha padrão de ACCOUNTS.
   * PORT FIEL: continua em texto puro, como no MVP. A troca por hash é a
   * Etapa 2 da migração (Seção 4.4 do documento técnico) e está fora deste escopo.
   */
  pass?: string
  coins: Coin[]
  lastAccess?: Timestamp
  prevAccess?: Timestamp
  settings?: UserSettings
}

// ---------------------------------------------------------------------------
// Mercado
// ---------------------------------------------------------------------------

/**
 * Oferta de venda — UM registro por moeda. Ofertas do mesmo anúncio
 * compartilham `lotId`, o que permite a compra parcial de um lote.
 */
export interface SellOffer {
  id: string
  coinId: string
  seller: UserEmail
  /** Preço unitário pedido. */
  price: Cents
  obs: string
  /** Agrupa as moedas publicadas no mesmo anúncio: 'LOT-<ts>-<rand>'. */
  lotId: string
  createdAt: Timestamp
  /**
   * Chave do catálogo COIN_TYPES da moeda anunciada.
   *
   * DESNORMALIZAÇÃO DELIBERADA: o tipo já está em `Coin.tipoMoeda`, mas o livro
   * de ordens precisa saber o que está à venda SEM varrer o inventário de todos
   * os usuários a cada volta do motor de casamento. Como a moeda anunciada não
   * pode trocar de tipo, a cópia nunca diverge do original.
   */
  tipoMoeda: string
  /**
   * Momento que define a vez na fila. Nasce igual a `createdAt` e é reescrito
   * quando o preço muda ou a quantidade aumenta (decisão F-3, 13/09/2026).
   * `createdAt` nunca muda: é a data do cadastro, para histórico e extrato.
   */
  prioridadeEm?: Timestamp
}

/** Oferta de compra (bid), com preço-limite e quantidade restante. */
/**
 * Como o comprador banca a oferta de compra (22/09/2026).
 *
 * Até aqui só existia `saldo`: publicar um bid exigia dinheiro na conta, e a
 * quantidade era reduzida ao que o caixa aguentava. Era coerente — o débito
 * acontece sozinho no casamento — mas trancava quem não quis deixar dinheiro
 * parado na plataforma.
 *
 * - `saldo`    dinheiro já em conta, debitado no casamento. O comportamento antigo.
 * - `prepago`  o comprador paga a oferta ANTES, e o valor fica preso a ela. No
 *              casamento a compra acontece sozinha, como no saldo.
 * - `pospago`  nada é pago na publicação. Quando a oferta casa, nasce uma
 *              `ReservaDeCompra` com prazo: pagou dentro do prazo, a moeda é
 *              dele; não pagou, a fila anda e a moeda vai para o próximo.
 */
export type ModalidadeOfertaCompra = 'saldo' | 'prepago' | 'pospago'

export interface BuyOrder {
  id: string
  buyer: UserEmail
  /** Preço-limite unitário. */
  price: Cents
  /** Quantidade ainda não preenchida. Chega a 0 e a ordem é removida. */
  qty: number
  createdAt: Timestamp
  /** Ausente vale `saldo`: é o que todo bid publicado antes de 22/09/2026 era. */
  modalidade?: ModalidadeOfertaCompra
  /**
   * Pré-pago: quanto já entrou de verdade para esta oferta, confirmado pelo
   * gateway. É dinheiro preso a ESTE bid, e não saldo da conta — por isso não
   * fica em `User.balance`, onde seria gasto em qualquer outra compra.
   *
   * Nunca é escrito por tela: só pela conciliação do pagamento.
   */
  pagoAntecipadoCents?: Cents
  /**
   * Momento que define a vez na fila. Nasce igual a `createdAt` e é reescrito
   * quando o preço muda ou a quantidade aumenta (decisão F-3, 13/09/2026).
   * `createdAt` nunca muda: é a data do cadastro, para histórico e extrato.
   */
  prioridadeEm?: Timestamp
  /**
   * Tipo de moeda que este bid quer comprar. É o que separa os livros: uma
   * oferta de compra de "Direitos Humanos" nunca casa com uma venda de
   * "Entrega da Bandeira Olímpica", por mais que o preço cruze.
   */
  tipoMoeda: string
}

/** Negociação concluída. */
export interface Trade {
  price: Cents
  qty: number
  date: Timestamp
  buyer: UserEmail
  seller: UserEmail
  /**
   * Comissão TOTAL da negociação (comprador + vendedor), congelada no momento
   * da gravação — a coluna `fee` de `aurea.trades` (Decisão F-1, 13/09/2026).
   */
  fee?: Cents
  /** Comissão cobrada do comprador nesta negociação, congelada. */
  feeComprador?: Cents
  /** Comissão cobrada do vendedor nesta negociação, congelada. */
  feeVendedor?: Cents
  /**
   * Tipo negociado. Sem ele, média de 7 dias, mediana de 24h e os gráficos
   * misturariam preços de moedas diferentes numa série só — uma Bandeira de
   * R$ 285 e uma Direitos Humanos de R$ 450 na mesma média não descrevem
   * mercado nenhum.
   */
  tipoMoeda: string
  /**
   * Códigos das moedas da negociação ('RO-000042'), um por unidade (T5, 22/11/2026, migration 059). Liga a comissão
   * à moeda no KPI de margem. Negociação anterior à migration fica sem código (`null`/ausente): não se inventa.
   */
  coinIds?: string[] | null
}

/**
 * Visão agregada das ofertas de venda de um mesmo anúncio.
 * Derivada de `sellOffers` em tempo de leitura — nunca persistida.
 */
export interface Lot {
  lotId: string
  seller: UserEmail
  price: Cents
  obs: string
  createdAt: Timestamp
  prioridadeEm?: Timestamp
  coinIds: string[]
  /** Tipo das moedas do lote — todas iguais, garantido na publicação. */
  tipoMoeda: string
}

// ---------------------------------------------------------------------------
// Envios para custódia (wizard 1.3)
// ---------------------------------------------------------------------------

/** As 5 etapas do envio, em ordem. A ordem do array É a máquina de estados. */
export const ETAPAS_ENVIO = [
  'Protocolo gerado',
  'Envio postado',
  'Recebido pela custódia',
  'Em análise física',
  'Recibo emitido',
] as const

export type EtapaEnvio = (typeof ETAPAS_ENVIO)[number]

export interface Envio {
  /** Código sequencial: 'RO-ENV-0001'. */
  protocolo: string
  userEmail: UserEmail
  tipoMoeda: string
  ano: number
  quantidade: number
  codigoRastreio: string | null
  dataPostagem: Timestamp | null
  dataRecebimento: Timestamp | null
  etapaAtual: EtapaEnvio
  createdAt: Timestamp
  /** IDs das moedas criadas quando a etapa chega a 'Recibo emitido'. */
  codigosAtivosGerados: string[]
  /** Ausente em registros antigos equivale a envio postal. */
  origem?: 'envio_postal' | 'cadastro_sem_envio'
  /** Dados informados no cadastro sem envio, usados para iniciar a bancada. */
  pesoInicialMg?: number | null
  caixaInicial?: string | null
  observacao?: string | null
  /**
   * O primeiro mês de custódia já foi pago FORA do sistema, embutido no preço da venda direta (Gabriel,
   * 14/11/2026). Só o cadastro sem envio liga isto. Na análise, a fatura de entrada das moedas APROVADAS nasce
   * paga, com a entrada de dinheiro rotulada (`custodia_recebida_fora`) — ver `cobrarEntradaNoAcervo`.
   * Ausente equivale a `false`.
   */
  primeiroMesPago?: boolean
  /** Data em que o envio foi desconsiderado após 3 dias sem postagem. */
  desconsideradoEm?: Timestamp | null
  /** Motivo da desconsideração / cancelamento do envio. */
  motivoDesconsideracao?: string | null
  /**
   * Cancelamento do envio a pedido do cliente ou da equipe (frente H, 17/11/2026) — migration 056.
   *
   * O cancelamento TAMBÉM grava `desconsideradoEm`: é isso que faz as guardas que já existiam para o
   * "envio encerrado sem moeda" (rastreio, frete, bancada, listas) valerem para o cancelado sem edição.
   * Estes três campos só dizem quem encerrou e por quê. Ausentes em envio nunca cancelado.
   */
  canceladoEm?: Timestamp | null
  canceladoPor?: 'cliente' | 'equipe' | null
  motivoCancelamento?: string | null
}

// ---------------------------------------------------------------------------
// Análise física na estação de validação (frente E)
// ---------------------------------------------------------------------------

export type VereditoAnalise = 'aprovada' | 'recusada'

/**
 * O procedimento de análise de UMA moeda na bancada.
 *
 * Tem identidade própria (`RO-ANL-0001`), distinta do código da moeda, porque
 * uma moeda recusada nunca vira ativo e mesmo assim precisa ter registro — é
 * ela que explica ao cliente por que o pacote está voltando.
 *
 * A lista `AppState.analises` é APPEND-ONLY, como `trades` e `deposits`:
 * análise não se corrige, se refaz. Quando a reanálise existir, ela entra como
 * um registro novo apontando para a mesma moeda, e o anterior continua lá.
 *
 * Os campos entram no hash na ordem de CAMPOS_DA_ANALISE (domain/analise.ts).
 * Acrescentar campo aqui NÃO muda o hash; acrescentar naquela lista muda todos
 * os hashes seguintes.
 */
export interface Analise {
  /** Identidade do procedimento: 'RO-ANL-0001'. */
  protocolo: string
  /** Envio que trouxe a moeda: 'RO-ENV-0001'. */
  protocoloEnvio: string
  /** Moeda gerada quando aprovada: 'RO-000042'. `null` quando recusada. */
  codigoMoeda: string | null
  /** Recibo da moeda: 'REC-000042'. `null` quando recusada. */
  codigoRecibo: string | null
  tipoMoeda: string
  ano: number
  /**
   * Peso aferido em MILIGRAMAS INTEIROS. Nunca gramas com vírgula: '27.0' e
   * '27' são o mesmo peso e são textos diferentes, e texto diferente é hash
   * diferente. Mesma razão do `Cents` para dinheiro.
   */
  pesoMg: number
  veredito: VereditoAnalise
  /** Obrigatório quando recusada; `null` quando aprovada. */
  motivoRecusa: string | null
  /** Quem operou a bancada. */
  operador: string
  /**
   * Quem homologou. Hoje é sempre igual a `operador` — papel único (D7c).
   * O campo já existe para que a segregação de função, quando chegar, não
   * mude a fórmula do hash e não invalide recibo já emitido.
   */
  aprovador: string
  /** Caixa física onde a cápsula ficou: 'EB-001'. Desde 11/12/2026 vai impressa no recibo do cliente. */
  caixa: string | null
  /** Posição da cápsula dentro da caixa, quando anotada. */
  posicao: number | null
  /** Relógio do SERVIDOR, nunca o do notebook da bancada. */
  validadoEm: Timestamp
  /** Caminho no armazenamento: 'analises/RO-000042/RO-ANL-0001.webm'. */
  caminhoVideo: string | null
  /** Hash da análise anterior — GENESIS na primeira. */
  hashAnterior: string
  /** SHA-256 desta análise. É o que vai para o recibo da moeda. */
  hash: string
  /**
   * Como esta moeda entrou: pela bancada ou por cadastro direto.
   *
   * FORA da fórmula do hash de propósito — `domain/analise.ts` documenta que
   * acrescentar campo aqui sem tocar em `CAMPOS_DA_ANALISE` é seguro e não muda
   * hash nenhum. Quem realmente denuncia a origem de dentro do hash é o
   * `protocoloEnvio`, que vale `RO-DIR-nnnn` no cadastro direto e `RO-ENV-nnnn`
   * na bancada, e ESSE campo está na fórmula. Este aqui é o rótulo legível.
   *
   * Opcional porque análise gravada antes de 20/09/2026 não o tem; ausente
   * lê-se como 'bancada'.
   */
  origem?: OrigemDaAnalise
  /** Por que houve cadastro direto. `null` na bancada. */
  observacao?: string | null
}

/**
 * Por onde a moeda entrou no acervo.
 *
 * 'bancada' é o caminho normal: envio postal, fila, pesagem e veredito.
 * 'cadastro_direto' é a moeda que já estava no armazém e já fora conferida fora
 * do sistema — acervo anterior à plataforma, entrega em mãos, acervo próprio.
 */
export type OrigemDaAnalise = 'bancada' | 'cadastro_direto'

// ---------------------------------------------------------------------------
// Taxa de custódia
// ---------------------------------------------------------------------------

/* ---------------------------------------------------------------------------
 * Depósitos em conta
 * ------------------------------------------------------------------------- */

/**
 * Dinheiro que ENTROU pelo Mercado Pago (Pix ou cartão), confirmado pela conciliação.
 *
 * Não é só o depósito em conta: todo pagamento externo entra aqui — custódia, compra, retirada, frete —, e o
 * serviço pago sai em seguida do saldo pelo seu próprio lançamento. O registro existe porque o extrato da
 * conta precisa explicar de onde veio o dinheiro.
 *
 * NADA AQUI É SIMULADO (Gabriel, 25/10/2026). Até 03/11/2026 o extrato chamava toda entrada de "Depósito
 * simulado em conta", resto da época do MVP sem gateway, e o Gabriel via o rótulo em pagamentos reais. Desde
 * então a entrada guarda de que pagamento veio (`origem`, `metodo`, `refExterna`) e o extrato diz o que ela
 * foi. As 11 entradas anteriores ganharam a origem pela migration 049, casadas com as intenções do gateway.
 */
export interface Deposit {
  userEmail: UserEmail
  valor: Cents
  date: Timestamp
  /** O tipo de operação que trouxe o dinheiro; `null` só em registro sem intenção correspondente. */
  origem?: OrigemDeposito | null
  /** Por onde o dinheiro veio. */
  metodo?: 'pix' | 'cartao' | null
  /** A referência do pagamento no gateway (`external_reference` da intenção). */
  refExterna?: string | null
}

/** De que operação veio uma entrada de dinheiro — os tipos de intenção de pagamento do gateway. */
export type OrigemDeposito =
  | 'deposito'
  | 'compra_direta'
  | 'plano_custodia'
  | 'fatura_custodia'
  | 'assinatura_custodia'
  | 'retirada'
  | 'oferta_prepaga'
  | 'reserva_compra'
  | 'frete_envio'
  /**
   * O primeiro mês de custódia que o cliente pagou numa venda direta, fora do sistema (14/11/2026). Não passa
   * pelo gateway: nasce e é gasto na mesma transação, então o saldo do cliente não muda.
   */
  | 'custodia_recebida_fora'

export type StatusPagamento = 'Pago' | 'Pendente'


// ---------------------------------------------------------------------------
// Estado global
// ---------------------------------------------------------------------------

/** Contadores sequenciais persistentes dos códigos. */
export interface Seq {
  coin: number
  envio: number
  /** Contador de 'RO-ANL-0001'. Ausente em estado gravado antes da frente E. */
  analise?: number
}

/* ---------------------------------------------------------------------------
 * Saques de recursos (Sessão B-4)
 * ------------------------------------------------------------------------- */

export type StatusSaque = 'solicitado' | 'em_processamento' | 'pago' | 'falhou'

export interface Saque {
  id: string
  userEmail: UserEmail
  valorTotal: Cents
  taxa: Cents
  valorLiquido: Cents
  dadosBancarios: DadosBancarios
  status: StatusSaque
  motivoFalha?: string | null
  criadoEm: Timestamp
  previsaoPagamentoEm: Timestamp
  pagoEm?: Timestamp | null
  comprovanteRef?: string | null
  atualizadoEm: Timestamp
  /**
   * Como o dinheiro foi (ou será) enviado — 14/10/2026. `mercadopago` = Pix pela API de Payouts,
   * `manual` = a equipe pagou por fora e registrou o comprovante. Nulo = ainda não aprovado.
   */
  canal?: CanalDoSaque | null
  /** Quem aprovou e quando (e-mail da equipe). Nulo enquanto estiver `solicitado`. */
  aprovadoPor?: string | null
  aprovadoEm?: Timestamp | null
  /** Id do payout no Mercado Pago (`POP…`) e da transação dentro dele (`TOP…`). */
  payoutId?: string | null
  payoutTransacaoId?: string | null
  /** Quantas vezes o envio foi tentado: a referência no Mercado Pago muda a cada tentativa. */
  tentativas?: number
  /** Última coisa que o Mercado Pago disse (status e detalhe), para a equipe ler. */
  detalheGateway?: string | null
}

export type CanalDoSaque = 'mercadopago' | 'manual'

/* ---------------------------------------------------------------------------
 * Faturamento mensal de custódia (Sessão B-5 / Bloco 8)
 * ------------------------------------------------------------------------- */

export type StatusFatura = 'paga' | 'pendente' | 'atrasada' | 'cancelada'
export type FormaPagamentoFatura = 'saldo' | 'pix' | 'cartao'

export interface FaturaCustodia {
  id: string
  userEmail: UserEmail
  competencia: string // 'AAAA-MM'
  quantidadeMoedas: number
  moedaIds: string[]
  valorCents: Cents
  status: StatusFatura
  dataEmissao: Timestamp
  dataVencimento: Timestamp
  dataPagamento?: Timestamp | null
  formaPagamento?: FormaPagamentoFatura | null
  paymentIntentId?: string | null
}

/**
 * O estado inteiro do sistema — o que o MVP guardava numa única chave
 * compartilhada e que aqui vive na camada de persistência (src/server/store).
 * É serializável em JSON por construção: nada de Date, Map, Set ou undefined.
 */
export interface AppState {
  users: Record<UserEmail, User>
  sellOffers: SellOffer[]
  buyOrders: BuyOrder[]
  trades: Trade[]
  envios: Envio[]
  seq: Seq
  /** Histórico de aportes de saldo, na ordem em que aconteceram. */
  deposits: Deposit[]
  /** Análises da bancada, append-only, na ordem em que foram fechadas (frente E). */
  analises: Analise[]
  /** Histórico de solicitações de saque de recursos (Sessão B-4). */
  saques?: Saque[]
  /** Histórico de faturas de custódia mensal (Sessão B-5). */
  faturasCustodia?: FaturaCustodia[]
}

// ---------------------------------------------------------------------------
// Cotações de cripto (página 2.3)
// ---------------------------------------------------------------------------

/** Um ponto da série diária de cotações, em centavos de BRL. */
export interface CryptoPoint {
  /** Início do dia (00:00:00 local) em ms — ver dayStamp() em domain/dates.ts. */
  t: Timestamp
  btc: Cents
  eth: Cents
  usdt: Cents
}

export interface CryptoData {
  series: CryptoPoint[]
  lastUpdate: Timestamp
  /** true quando a série veio do fallback simulado, não da CoinGecko. */
  simulated: boolean
}

// ---------------------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------------------

/** Tipo de moeda comemorativa aceito em custódia. */
export interface CoinType {
  key: string
  anoPadrao: number
  tiragem: string
  /**
   * Pasta em que a moeda aparece nas telas de compra e de venda. Existe porque
   * a lista corrida de tipos já não cabe na tela e vai crescer a cada ativo
   * novo — agrupar é o que mantém a escolha navegável.
   */
  categoria: string
  /** true quando o tipo pode ser anunciado e comprado no marketplace. */
  negociavel: boolean
  /** Ficha técnica curta, exibida no cartão do lote e no seletor de tipo. */
  detail: string
  /**
   * Peso de catálogo da moeda, em MILIGRAMAS INTEIROS. Nunca gramas com vírgula —
   * '7.0' e '7' são o mesmo peso e são textos diferentes, e texto diferente é
   * hash diferente (mesma razão do `Cents` para dinheiro).
   *
   * Serve de padrão ao cadastro direto, em que a moeda já está no armazém e não
   * passa pela balança da bancada: registrar 0 ali seria dizer no laudo que a
   * moeda não pesa nada. Quando a bancada pesa de verdade, vale o valor aferido,
   * não este.
   *
   * Só preenchido onde a ficha técnica declara o peso. Tipo sem peso publicado
   * fica sem o campo, e aí o formulário pede o número a quem registra — melhor
   * pedir do que inventar especificação de moeda num documento de custódia.
   */
  pesoPadraoMg?: number
}

// ---------------------------------------------------------------------------
// Resultados de operações de negócio
// ---------------------------------------------------------------------------

/**
 * Uma execução do motor de casamento de ordens.
 * `matchOrders` muta o estado e devolve o que foi preenchido, para que a
 * camada de API possa montar a mensagem exibida ao usuário.
 */
export interface MatchResult {
  /** true se ao menos uma negociação foi executada. */
  matched: boolean
  /** Negociações criadas nesta execução. */
  trades: Trade[]
}

/** Envelope padrão de resposta das rotas de API que mutam o estado. */
export interface ActionResult<T = unknown> {
  ok: boolean
  /** Mensagem pronta para o toast. */
  message?: string
  error?: string
  data?: T
}

/* === Publicação · Agente C === */

/** Modalidade de retirada da moeda física (decisão D-1). */
export type ModalidadeRetirada = 'comum' | 'segura'

/**
 * Estados do ciclo de vida da retirada física da moeda:
 * solicitada -> paga -> separacao -> postada -> entregue (ou cancelada).
 */
export type StatusRetirada =
  | 'solicitada'
  | 'paga'
  | 'separacao'
  | 'postada'
  | 'entregue'
  | 'cancelada'

/**
 * Snapshot do endereço de destino congelado no momento da solicitação de retirada.
 * Não é uma referência dinâmica ao cadastro — se o cliente alterar o endereço
 * posteriormente, a etiqueta e os documentos já emitidos permanecem vinculados ao endereço confirmado.
 */
export interface EnderecoEntrega {
  nome: string
  cpfOuCnpj: string
  logradouro: string
  numero: string
  complemento?: string
  bairro: string
  cidade: string
  uf: string
  cep: string
  telefone: string
}

/** Registro de transição de estado da retirada. */
export interface EventoHistoricoRetirada {
  de: StatusRetirada | null
  para: StatusRetirada
  data: Timestamp
  motivo?: string
  autor?: string
}

/**
 * Solicitação e operação de retirada física da moeda de custódia.
 */
export interface Retirada {
  /** Identificador único da retirada: 'RET-000001'. */
  id: string
  /** Código sequencial global da moeda sendo retirada: 'RO-000042'. */
  coinId: string
  /** Código do recibo extinto na retirada: 'REC-000042'. */
  reciboCodigo: string
  /** E-mail do solicitante / proprietário da moeda. */
  userEmail: UserEmail
  /** Modalidade escolhida: 'comum' (R$ 50,00) ou 'segura' (R$ 180,00 em 2x). */
  modalidade: ModalidadeRetirada
  /** Estado atual no fluxo de retirada. */
  status: StatusRetirada
  /** Valor cobrado pela operação em centavos inteiros (Cents). */
  valorTaxaCents: Cents
  /** Endereço congelado no momento do pedido. */
  endereco: EnderecoEntrega
  /** Data/hora do pedido de retirada (relógio do servidor). */
  solicitadoEm: Timestamp
  /** Data/hora da confirmação do pagamento da taxa. */
  pagoEm?: Timestamp
  /** Prazo-limite D+30 calculado a partir do momento de solicitação com endereço confirmado. */
  dataLimiteD30: Timestamp
  /** Código de rastreamento oficial dos Correios (quando postada). */
  codigoRastreio?: string
  /** Trilha de auditoria e transições de estado da retirada. */
  historico: EventoHistoricoRetirada[]
  /** Forma de pagamento escolhida para a taxa da retirada (B3). */
  formaPagamento?: 'saldo' | 'pix' | 'cartao' | null
  /** Referência externa da intenção de pagamento no gateway (B3). */
  paymentIntentRef?: string | null
  /** Quantidade de parcelas no cartão de crédito (B3). */
  parcelas?: number
  createdAt?: Timestamp
  updatedAt?: Timestamp
}

/* === Publicação · Agente B === */

export type TipoChavePix = 'cpf' | 'email' | 'telefone' | 'aleatoria'
export type TipoContaBancaria = 'corrente' | 'poupanca'

export interface DadosBancarios {
  chavePix?: string
  tipoChavePix?: TipoChavePix
  banco?: string
  agencia?: string
  conta?: string
  tipoConta?: TipoContaBancaria
}

export interface Endereco {
  logradouro: string
  numero: string
  complemento?: string
  bairro: string
  cidade: string
  uf: string
  cep: string
}

export interface Cadastro {
  cpf: string
  nomeCompleto: string
  dataNascimento: string
  telefone: string
  endereco: Endereco
  dadosBancarios: DadosBancarios
  completadoEm: Timestamp
  confirmadoEm?: Timestamp
}

export interface User {
  cadastro?: Cadastro
  inadimplente?: boolean
}

/* === Publicação · Agente A === */

/**
 * Identificadores dos 6 blocos de aceite operacional exigidos pelo jurídico
 * (reunião com Felipe Moraes, 09/09/2026; alinhamento com Gabriel).
 */
export type LegalBlockId =
  | 'moeda_equiparavel'
  | 'prazos_d3_d30'
  | 'custos_cliente'
  | 'debito_garantia'
  | 'posicionamento_institucional'
  | 'dados_pessoais_lgpd'

/** Definição descritiva de um bloco de aceite para exibição e conferência. */
export interface LegalBlockItem {
  id: LegalBlockId
  titulo: string
  resumo: string
  clausulaReferencia: string
  urlDocumento: string
}

/**
 * Registro de aceite formal de termos por blocos.
 * Armazena a versão vigente no instante do aceite, o momento exato e a lista
 * de identificadores dos blocos expressamente marcados pelo usuário.
 */
export interface LegalBlockAcceptance {
  termsVersion: string
  privacyVersion: string
  acceptedAt: string
  blocks: LegalBlockId[]
}

export interface UserSettings {
  legalAcceptance?: LegalBlockAcceptance
}

/* === Finalizações · Frente B === */

/**
 * Modalidade do plano de custódia.
 *
 * DUAS, desde 21/09/2026: `mensal` (R$ 3,00 por moeda por mês, sem prazo) e
 * `anual` (R$ 24,00 por moeda pelos 12 meses, ou R$ 2,00/mês, em até 12x no
 * cartão). O anual é mais barato por mês porque o cliente se compromete com o
 * prazo — é o desconto de quem contrata o ano inteiro.
 *
 * Histórico, porque o nome `mensal` já significou outra coisa neste código:
 * existiu um plano `bienal` de 24 meses, aposentado em 20/09/2026, e por dois
 * dias `anual` foi a única modalidade. Durante esse período o que se cobrava
 * mês a mês era só o CICLO (`origem: 'ciclo_mensal'` da fatura), que continua
 * existindo e continua sendo outra coisa: ciclo é o que se cobra de moeda SEM
 * plano vigente, e plano mensal é um plano que o cliente escolhe. Os dois saem
 * pelo mesmo preço de R$ 3,00 por moeda — quem não contrata prazo paga a tarifa
 * mensal —, mas só o plano aparece em `planosCustodia`.
 */
export type ModalidadePlanoCustodia = 'mensal' | 'anual'
export type StatusPlanoCustodia = 'aguardando_pagamento' | 'vigente' | 'encerrado' | 'cancelado'

export interface PlanoCustodia {
  id: string                          // 'PLC-000001'
  userEmail: UserEmail
  protocoloEnvio: string
  modalidade: ModalidadePlanoCustodia
  quantidadeContratada: number
  moedaIds: string[]                  // preenchido na emissão dos recibos
  valorPorMoedaCents: Cents           // congelado na contratação
  valorTotalCents: Cents
  parcelasMax: number
  inicioCompetencia: string           // 'AAAA-MM'
  pagoAteCompetencia: string | null
  status: StatusPlanoCustodia
  formaPagamento: FormaPagamentoFatura | null
  paymentIntentRef: string | null
  assinaturaId: string | null         // B2.8
  estornadoCents: Cents
  criadoEm: Timestamp
  atualizadoEm: Timestamp
}

export interface FaturaCustodia {
  planoId?: string | null
  /**
   * De onde veio a cobrança.
   *
   * `entrada_no_acervo` é a fatura emitida no instante em que a moeda entra na
   * guarda pelo painel (cadastro direto, cadastro sem envio, ou envio cuja
   * análise fechou sem plano contratado). Sem ela a moeda ficava sem cobrança
   * nenhuma até a virada do mês — ver src/domain/cobranca-de-entrada.ts.
   *
   * `compra` é o primeiro mês de custódia EMBUTIDO na compra da moeda (21/10/2026): nasce já paga,
   * na mesma transação da negociação, e cobre os 30 dias seguintes à compra — ver
   * src/domain/custodia-da-compra.ts.
   */
  origem?: 'ciclo_mensal' | 'contratacao' | 'renovacao_anual' | 'entrada_no_acervo' | 'compra'
  /**
   * O último instante da guarda que esta fatura cobre — o fim do ciclo da moeda
   * (02/10/2026, ver src/domain/ciclo-custodia.ts). É a COBERTURA, e não o
   * prazo de pagamento (`dataVencimento`): uma moeda aceita em 02/10 tem
   * cobertura até 01/11 23:59. `null` nas faturas anteriores a essa regra, que
   * cobriam o mês-calendário da `competencia` — quem lê cai em
   * `fimDaCompetencia`.
   */
  coberturaAte?: Timestamp | null
}

/**
 * A janela de pagamento de uma oferta pós-paga que acabou de casar.
 *
 * Quando um bid `pospago` encontra uma oferta de venda, a moeda NÃO troca de
 * dono na hora: ela sai do livro e fica reservada, com prazo. É a diferença
 * entre o pós-pago e os outros dois — nos outros o dinheiro já existe, aqui
 * ele ainda vai ser buscado.
 *
 * A moeda continua sendo do VENDEDOR enquanto a reserva está aberta. Transferir
 * antes de receber criaria a possibilidade de o comprador vender adiante uma
 * moeda que ele nunca pagou.
 *
 * Expirada, a moeda volta ao livro e o bid perde a vez: `prioridadeEm` é
 * reescrito para agora, o que o joga para o fim da fila do próprio preço. É o
 * "a fila anda" do pedido — quem não pagou não bloqueia quem está atrás.
 */
export type StatusReservaDeCompra = 'aguardando_pagamento' | 'paga' | 'expirada' | 'cancelada'

export interface ReservaDeCompra {
  id: string
  bidId: string
  comprador: UserEmail
  vendedor: UserEmail
  coinId: string
  tipoMoeda: string
  /** Preço unitário acertado, congelado no casamento. */
  precoCents: Cents
  /** Comissão de compra, congelada junto — a tabela pode mudar no meio do prazo. */
  comissaoCompradorCents: Cents
  /** O que o comprador paga: preço + comissão. */
  totalCents: Cents
  /**
   * A oferta de venda que saiu do livro, guardada inteira para poder voltar
   * exatamente como era se a reserva expirar.
   *
   * Cópia e não referência: a oferta é removida de `sellOffers` no casamento, e
   * remontá-la campo a campo na expiração já errou uma vez — `obs` e `lotId`
   * ficavam de fora, o que quebrava o agrupamento por lote da vitrine.
   */
  oferta: SellOffer
  criadaEm: Timestamp
  expiraEm: Timestamp
  status: StatusReservaDeCompra
  /** Referência da cobrança no gateway, quando o comprador começa a pagar. */
  paymentIntentRef?: string | null
  /** Quando o aviso de prazo foi enviado — evita mandar duas vezes. */
  avisadoEm?: Timestamp | null
}

export interface Envio {
  modalidadeEnvio?: 'PAC' | 'SEDEX'
  /**
   * Frete do envio, pago pelo cliente no site pelo preço do contrato dos Correios (decisão do
   * Gabriel, 22/10/2026). Ausente em envio anterior ao contrato: aquele era postado no balcão.
   */
  frete?: FreteEnvio | null
  /**
   * Pré-postagem de logística reversa nos Correios — é ela que dá o código de rastreio e a
   * etiqueta oficial. Nasce quando o frete é pago.
   */
  prePostagem?: PrePostagemRegistro | null
}

/** O frete de um envio para a custódia, congelado na cotação e liquidado no pagamento. */
export interface FreteEnvio {
  modalidade: 'PAC' | 'SEDEX'
  /** Serviço do contrato cotado (03301 PAC reverso, 03247 SEDEX reverso). */
  codigoServico: string
  /**
   * O que o CLIENTE PAGA pelo frete: preço do contrato + acréscimo (frente K, 18/11/2026). É o número que o
   * saldo, o Pix, o cartão, o ledger e o estorno do cancelamento (frente H) leem — o estorno devolve o total.
   */
  valorCents: Cents
  /**
   * O preço do contrato dos Correios, à parte, para conferir com a fatura que eles mandam. Ausente em frete
   * cotado antes da frente K: ali o contrato era o próprio `valorCents` (ver `dividirFreteCobrado`).
   */
  valorContratoCents?: Cents
  /** O acréscimo do Real Olímpico embutido em `valorCents` (R$ 4,00 de padrão). Ausente = zero. */
  acrescimoCents?: Cents
  valorDeclaradoCents: Cents
  prazoDiasUteis: number
  cotadoEm: Timestamp
  /** `cotado` ainda não foi pago; `estornado` voltou ao saldo (envio desconsiderado sem postar). */
  status: 'cotado' | 'pago' | 'estornado'
  pagoEm?: Timestamp | null
  forma?: 'saldo' | 'pix' | 'cartao' | null
  /** Referência da cobrança no gateway (`FRT-…`), quando a forma é Pix ou cartão. */
  paymentIntentRef?: string | null
  estornadoEm?: Timestamp | null
  /**
   * Frete grátis do 1º envio (17/12/2026, `src/domain/frete-gratis.ts`): presente quando a Áurea paga os Correios no lugar
   * do cliente. Com ele, `valorCents` (o que o cliente paga) é zero e `custoCents` é o preço PURO do contrato, sem o
   * acréscimo — o custo que a equipe confere com a fatura dos Correios.
   */
  patrocinio?: { custoCents: Cents; concedidoEm: Timestamp; regra: string } | null
}

/** O que a plataforma guarda de uma pré-postagem feita na API dos Correios. */
export interface PrePostagemRegistro {
  /** Id da pré-postagem nos Correios ("PRI…"), usado para cancelar. */
  id: string
  /** Código de rastreio ("AP123456789BR"). */
  codigoObjeto: string
  codigoServico: string
  criadaEm: Timestamp
  /** Data-limite de postagem informada pelos Correios. */
  prazoPostagem: string | null
  canceladaEm?: Timestamp | null
}

export interface Retirada {
  /** Pré-postagem de saída nos Correios, emitida pelo painel na expedição (22/10/2026). */
  prePostagem?: PrePostagemRegistro | null
}

export interface Seq {
  planoCustodia?: number
}

export interface AppState {
  planosCustodia?: PlanoCustodia[]
  retiradas?: Retirada[]
  /** Reservas de compra pós-paga em aberto e o histórico delas. */
  reservas?: ReservaDeCompra[]
  /**
   * Números públicos já somados no servidor (B01, 22/11/2026). Só existe na VISÃO do cliente
   * (`estadoDoUsuario`), onde `users` traz apenas a própria conta; o estado completo não tem o campo.
   */
  publico?: ResumoPublico
  /**
   * Os ajustes de saldo que a EQUIPE fez na PRÓPRIA conta, com a data em que o livro-razão os gravou (17/12/2026). Só existe na VISÃO do
   * cliente: o livro vive no Postgres e o estado do documento não o carrega, então o servidor o lê e o entrega junto.
   * Serve ao extrato (`userStatement`), que antes juntava tudo numa linha só, datada do primeiro movimento.
   */
  ajustesDoLivro?: AjusteDeSaldo[]
}

/**
 * Um ajuste de saldo como o extrato o mostra: a data real do lançamento no livro-razão, o efeito com sinal e o texto
 * que o leitor deve ver (o do cliente não leva o motivo que a equipe escreveu, que pode citar outra pessoa).
 */
export interface AjusteDeSaldo {
  date: Timestamp
  /** Positivo entrou, negativo saiu. */
  impacto: Cents
  descricao: string
}

/** Uma moeda do estoque da custódia como o público a vê: sem dono. */
export interface EstoquePublico {
  id: string
  tipoMoeda: string
  statusFisico: StatusFisico
  statusDigital: string
  entrada: DateBR
  dataEnvio: string
  reciboCodigo: string
  reciboDataEmissao: DateBR
  reciboAtivo: boolean
}

export interface ResumoPublico {
  totalMoedas: number
  volumeNegociadoCents: Cents
  estoque: EstoquePublico[]
  /** Só contagens de logística: o dinheiro da empresa não vai ao cliente (A08). */
  auditoria: {
    enviosEmTransito: number
    enviosNaCentral: number
  }
}

/* === Finalizações · Frente C === */

export interface CoinType {
  /**
   * `false` = o tipo não aceita envio novo para a custódia (catálogo editado no painel, C3).
   * Ausente vale `true`: o catálogo do código não tem o campo, e todo tipo dele está ativo.
   * Não mexe em negociação — quem decide mercado é `negociavel`.
   */
  ativo?: boolean
}
