/**
 * Motor de mercado da Áurea Custódia: casamento de ordens (bid x ask), lotes
 * e as cotações derivadas das negociações.
 *
 * PORT FIEL do MVP monolítico (aurea-mvp-teste.html, linhas 922-931, 952-1010
 * e 1833-1842). Lá dentro tudo lia a global `state`; aqui o estado entra por
 * parâmetro. O que NÃO mudou — e não pode mudar — é a aritmética, a ordem das
 * comparações e os critérios de desempate: o motor executa uma unidade por
 * volta e a ordem de execução define quem compra de quem e por quanto.
 */

import type {
  AppState,
  Cents,
  Coin,
  CoinType,
  Lot,
  MatchResult,
  Timestamp,
  Trade,
  User,
  UserEmail,
} from '@/domain/types'
import { cotarNegociacao } from '@/domain/cotacao'
import { ehIsentoDeCustodia } from '@/domain/isencao'
import { isNegociavel } from '@/domain/constants'
import { dataBrasilia } from '@/domain/ciclo-custodia'
import { registrarCustodiaDaCompra } from '@/domain/custodia-da-compra'
import { DAY_MS, fdate } from '@/domain/dates'
import { TAXAS_PADRAO, type TabelaDeTaxas } from '@/domain/fees'
import { brl } from '@/domain/money'
import { custodiaImpedeNegociar } from '@/domain/custodia-da-moeda'
import { moedaComRetiradaEmAndamento } from '@/domain/retirada'
import { temCadastroCompleto } from '@/domain/cadastro'
import {
  abrirReserva,
  bidJaFalhouComAMoeda,
  devolverLastroDoBid,
  expirarReservasVencidas,
  expurgarOrdensSemLastro,
  fundosDoBid,
  modalidadeDoBid,
  moedaEmReservaAberta,
} from '@/domain/reserva-de-compra'

/* ---------- indicadores derivados das negociações ---------- */

/**
 * Preço médio dos últimos 7 dias DO TIPO PEDIDO — média PONDERADA pela
 * quantidade, não a média simples dos preços: uma negociação de 5 moedas pesa 5
 * vezes mais que uma de 1. O `|| 1` protege registros antigos que nasceram sem
 * `qty`.
 *
 * O recorte por tipo passou a ser obrigatório quando o mercado deixou de ter um
 * ativo só. Sem ele, uma Direitos Humanos de R$ 450 e uma Bandeira de R$ 285
 * entrariam na mesma média, e o número exibido não descreveria mercado nenhum.
 */
export function avg7(state: AppState, tipo: string): Cents | null {
  const cut = Date.now() - 7 * DAY_MS
  const t = state.trades.filter((x) => x.date >= cut && x.tipoMoeda === tipo)
  if (!t.length) return null
  const totalQty = t.reduce((s, x) => s + (x.qty || 1), 0)
  const totalVal = t.reduce((s, x) => s + x.price * (x.qty || 1), 0)
  return Math.round(totalVal / totalQty)
}

/**
 * Última negociação registrada. É o último item do array, não o de maior
 * `date`: o histórico é sempre gravado em ordem cronológica de execução.
 *
 * `tipo` omitido devolve a última negociação DA PLATAFORMA, de qualquer ativo —
 * é o que o painel inicial mostra, e ali a mistura é proposital: o cartão
 * anuncia o próprio tipo negociado ao lado do preço.
 */
export function lastTrade(state: AppState, tipo?: string): Trade | null {
  const lista = tipo ? state.trades.filter((t) => t.tipoMoeda === tipo) : state.trades
  return lista.length ? lista[lista.length - 1] : null
}

/** Rótulo curto da negociação. O sufixo só aparece em lote (qty > 1). */
export function fmtTrade(t: Trade): string {
  return brl(t.price) + (t.qty > 1 ? ' × ' + t.qty : '')
}

/**
 * Preço de referência de UM tipo de ativo. A janela preferida é a das ofertas
 * abertas nas últimas 24h — é o que traduz o mercado de agora. Só quando ela
 * está vazia é que se cai para todas as ofertas abertas do tipo e, em último
 * caso, para as 10 últimas negociações dele. Mediana (e não média) porque uma
 * oferta absurda isolada não pode arrastar a referência.
 *
 * `tipo` é obrigatório de propósito: esta função decide o valor exibido de uma
 * moeda na conta, na grade de recibos e no certificado. Um parâmetro opcional
 * que, esquecido, devolvesse a mediana de todos os ativos misturados escreveria
 * um valor errado no documento sem que nada acusasse.
 */
export function medianSellPrice(state: AppState, tipo: string): Cents | null {
  const cutoff = Date.now() - DAY_MS
  const doTipo = state.sellOffers.filter((o) => o.tipoMoeda === tipo)
  let prices = doTipo.filter((o) => o.createdAt >= cutoff).map((o) => o.price)
  if (!prices.length) prices = doTipo.map((o) => o.price)
  if (!prices.length)
    prices = state.trades
      .filter((t) => t.tipoMoeda === tipo)
      .slice(-10)
      .map((t) => t.price)
  if (!prices.length) return null
  prices.sort((a, b) => a - b)
  const mid = Math.floor(prices.length / 2)
  return prices.length % 2 ? prices[mid] : Math.round((prices[mid - 1] + prices[mid]) / 2)
}

/**
 * A MAIOR oferta de compra aberta de UM tipo — o preço que alguém está disposto a pagar agora, e por isso o
 * que a plataforma põe em destaque na landing e no início (21/10/2026).
 *
 * Só conta ordem com moeda ainda a comprar (`qty > 0`). É o preço-limite do comprador, não o custo total
 * dele: a comissão e a custódia entram por cima. `tipo` obrigatório pelo mesmo motivo de `medianSellPrice`:
 * misturar os tipos devolveria o preço de uma moeda no cartão de outra.
 */
export function maiorOfertaDeCompra(state: AppState, tipo: string): Cents | null {
  let maior: Cents | null = null
  for (const b of state.buyOrders) {
    if (b.tipoMoeda !== tipo || b.qty <= 0) continue
    if (maior === null || b.price > maior) maior = b.price
  }
  return maior
}

/* ---------- ofertas e lotes ---------- */

/**
 * Moedas do usuário que podem ir a leilão agora: do tipo pedido, negociável
 * pelo catálogo e sem oferta aberta — uma moeda não pode aparecer em duas
 * ofertas ao mesmo tempo.
 *
 * `tipo` omitido devolve TODAS as moedas negociáveis livres, de qualquer tipo.
 * É o que a tela de venda usa para saber se a conta tem alguma coisa a vender
 * antes de o usuário escolher a pasta.
 *
 * A conferência de `isNegociavel` continua aqui mesmo com o tipo vindo por
 * parâmetro: quem chama pode passar um tipo que o usuário tem em custódia mas
 * que o mercado não aceita, e é esta função que fecha essa porta.
 *
 * `catalogo` é o catálogo vigente (C3: editável no painel); omitido, vale o do código.
 */
export function availableCoinsForSell(state: AppState, u: User, tipo?: string, catalogo?: readonly CoinType[]): Coin[] {
  const email =
    (u as { email?: string }).email ??
    (state.users ? Object.keys(state.users).find((k) => state.users[k] === u) : undefined)
  return u.coins.filter(
    (c) =>
      c.recibo.status === 'Ativo' &&
      (tipo === undefined ? isNegociavel(c.tipoMoeda, catalogo) : c.tipoMoeda === tipo && isNegociavel(tipo, catalogo)) &&
      !state.sellOffers.some((o) => o.coinId === c.id) &&
      // Moeda em reserva aberta não se anuncia de novo (28/09/2026). Ver o
      // cabeçalho de `moedaEmReservaAberta` em domain/reserva-de-compra.ts.
      !moedaEmReservaAberta(state, c.id) &&
      (email ? !custodiaImpedeNegociar(state, c.id) : true) &&
      !moedaComRetiradaEmAndamento(state, c.id),
  )
}

/**
 * Reagrupa as ofertas unitárias no anúncio que as originou. A persistência é
 * por moeda (permite compra parcial do lote); a vitrine é por lote. Preço,
 * observação e data vêm da primeira oferta encontrada do grupo, que é a
 * própria identidade do anúncio.
 *
 * Ordenação: mais barato primeiro e, no empate, quem anunciou antes.
 *
 * `tipo` omitido devolve os lotes de todos os ativos — a vitrine os agrupa por
 * pasta depois, e ordenar dentro de cada pasta é responsabilidade dela.
 *
 * NA VISÃO DO CLIENTE (`state.publico` preenchido, B01) a custódia da moeda de terceiros NÃO se reconfere: o navegador
 * não recebe as moedas nem as faturas dos outros, e a conta, refeita sobre dado que falta, declara "sem custódia paga"
 * toda moeda alheia — o Mercado ficou vazio de 22/11 a 17/12/2026 por isso. Quem tirou da visão a oferta que a
 * custódia impede foi o servidor (`estadoDoUsuario`), sobre o estado completo. A moeda que o navegador TEM (a do
 * próprio cliente) continua sendo conferida aqui.
 */
export function lotsFromOffers(state: AppState, tipo?: string): Lot[] {
  const map = new Map<string, Lot>()
  const moedasVisiveis =
    state.publico !== undefined ? new Set(Object.values(state.users).flatMap((u) => u.coins.map((c) => c.id))) : null
  state.sellOffers
    .filter((o) => tipo === undefined || o.tipoMoeda === tipo)
    .filter((o) => (moedasVisiveis !== null && !moedasVisiveis.has(o.coinId)) || !custodiaImpedeNegociar(state, o.coinId))
    .forEach((o) => {
      const prioridade = o.prioridadeEm ?? o.createdAt
      const lot = map.get(o.lotId)
      if (lot) {
        lot.coinIds.push(o.coinId)
        if (lot.prioridadeEm !== undefined && prioridade < lot.prioridadeEm) {
          lot.prioridadeEm = prioridade
        }
        return
      }
      map.set(o.lotId, {
        lotId: o.lotId,
        seller: o.seller,
        price: o.price,
        obs: o.obs,
        createdAt: o.createdAt,
        prioridadeEm: prioridade,
        coinIds: [o.coinId],
        tipoMoeda: o.tipoMoeda,
      })
    })
  return [...map.values()].sort(
    (a, b) =>
      a.price - b.price ||
      (a.prioridadeEm ?? a.createdAt) - (b.prioridadeEm ?? b.createdAt) ||
      a.createdAt - b.createdAt,
  )
}

/**
 * Move a moeda INTEIRA (tipo, ano, protocolo, recibo, hash) de um dono para
 * outro. O recibo viaja junto e conserva a data de emissão — só a
 * `entrada`, que é a data de aquisição pelo dono atual, é reescrita.
 *
 * MUTA os dois usuários. Devolve null quando a moeda não está no inventário
 * do vendedor.
 */
export function transferCoin(seller: User, buyer: User, coinId: string): Coin | null {
  const idx = seller.coins.findIndex((c) => c.id === coinId)
  if (idx < 0) return null
  const [coin] = seller.coins.splice(idx, 1)
  // Dia de BRASÍLIA, e não o do servidor (UTC): `entrada` ancora o ciclo de custódia e o período de guarda do
  // dono novo, e às 21h-23h59 daqui o dia UTC já é o seguinte.
  coin.entrada = dataBrasilia(Date.now())
  coin.transferido = true // status digital "Alienado" na auditoria: já mudou de dono ao menos uma vez
  buyer.coins.push(coin)
  return coin
}

/**
 * Move a moeda E a obrigação de custódia dela, numa chamada só.
 *
 * É esta que todo caminho de VENDA usa — casamento do livro, compra de lote,
 * compra direta e conciliação de pagamento. A `transferCoin` acima continua
 * existindo para movimentação que não é venda (e para os testes que só querem
 * o inventário), mas quem chama a nua num fluxo de venda deixa o vendedor
 * pagando custódia de moeda que não é mais dele e o comprador guardando de
 * graça — foi exatamente o que acontecia até 21/09/2026.
 *
 * O `state` é pedido inteiro, e não só os dois usuários, porque planos, faturas
 * e o contador de códigos vivem nele. A custódia só se move se a moeda se
 * mover: transferência órfã não cria cobrança nenhuma.
 */
export function transferirMoedaVendida(
  state: AppState,
  seller: User,
  buyer: User,
  sellerEmail: UserEmail,
  buyerEmail: UserEmail,
  coinId: string,
  _taxas: TabelaDeTaxas = TAXAS_PADRAO,
  agora: Timestamp = Date.now(),
): Coin | null {
  const coin = transferCoin(seller, buyer, coinId)
  if (!coin) return null

  state.planosCustodia = state.planosCustodia ?? []
  state.faturasCustodia = state.faturasCustodia ?? []

  // Vendedor para de ser cobrado pela moeda vendida:
  const doVendedor = state.planosCustodia.find(
    (p) =>
      p.userEmail === sellerEmail &&
      p.moedaIds.includes(coinId) &&
      (p.status === 'vigente' || p.status === 'aguardando_pagamento'),
  )

  if (doVendedor) {
    doVendedor.moedaIds = doVendedor.moedaIds.filter((id) => id !== coinId)
    doVendedor.atualizadoEm = agora

    if (doVendedor.moedaIds.length === 0) {
      doVendedor.status = doVendedor.status === 'vigente' ? 'encerrado' : 'cancelado'
      for (const f of state.faturasCustodia) {
        if (f.planoId === doVendedor.id && f.status === 'pendente') {
          f.status = 'cancelada'
        }
      }
    }
  }

  // O comprador recebe a moeda JÁ COM o primeiro mês de custódia pago em nome dele (21/10/2026): a
  // fatura nasce aqui, na mesma transação da transferência, e o caminho de compra debita o valor junto
  // com o preço e a comissão (`custoDeCompraPorMoeda`). A custódia que o vendedor pagou não vale para o
  // comprador — ver `custodiaPagaAte` (src/domain/custodia-da-moeda.ts). Daí em diante, o ciclo cobra o dono novo.
  // A conta da Áurea e a do CEO não pagam custódia nem o primeiro mês da compra (src/domain/isencao.ts): sem fatura.
  if (!ehIsentoDeCustodia(buyerEmail)) registrarCustodiaDaCompra(state, buyerEmail, coin, _taxas, agora)
  return coin
}

/* ---------- motor de casamento de ordens (bid x ask) ---------- */

/**
 * Tira do livro toda oferta de venda e ordem de compra de conta SEM cadastro
 * formal completo — decisão do Gabriel de 28/09/2026: "deveria travar
 * qualquer negociação sem ela ter cadastro completo".
 *
 * POR QUE ISTO PRECISOU EXISTIR
 * ------------------------------
 * `temCadastroCompleto` (src/domain/cadastro.ts) já existia e já travava
 * depósito, compra direta e envio — mas nunca foi ligado a PUBLICAR uma
 * oferta de venda ou de compra. A conta da Rozâne, com cadastro incompleto,
 * conseguiu anunciar moeda normalmente: o botão de publicar no cliente não
 * checava nada, e a Server Action por trás dele também não. Uma trava
 * checada só na hora de comprar (`iniciarCompraDireta`, em payments.ts) é
 * meia trava — o resto do mercado inteiro ficava do lado de fora.
 *
 * DUAS CAMADAS, NÃO UMA
 * ----------------------
 * As Server Actions que publicam oferta (`publishOffer`, `publishBid`,
 * `sellToBid`, `iniciarOfertaPrePaga`, `publicarOfertaPrePagaComSaldo`) agora
 * recusam de cara, com mensagem explicando o motivo — é o que dá ao usuário
 * uma resposta imediata em vez de uma oferta que silenciosamente nunca
 * executa. Esta função é a segunda camada: chamada de dentro de
 * `casarOrdensRespeitandoPendencia` (src/domain/bloqueio-por-debito.ts), ela
 * expurga qualquer oferta que já esteja no livro (as antigas, de antes desta
 * correção, e qualquer uma que escape por um caminho novo que ninguém pensou
 * em travar na entrada).
 *
 * MORA AQUI, MAS NÃO É CHAMADA DE DENTRO DE `matchOrders`, DE PROPÓSITO. É o
 * mesmo desenho de `expurgarOfertasSemCustodia` (AG8): as duas vivem fora do
 * motor puro, porque `matchOrders` é chamado direto, sem o embrulho, pelos
 * testes de CD-03 (a rede que protege preço-tempo e a aritmética da
 * comissão) — e por reserva.ts/conciliacao.ts, cujos pontos de entrada
 * (`iniciarOfertaPrePaga`, `publicarOfertaPrePagaComSaldo`) já têm a
 * própria checagem antes de criar qualquer ordem, então não dependem deste
 * expurgo para ficar seguros.
 *
 * O dinheiro preso numa oferta pré-paga volta ao saldo antes de a ordem sair
 * — mesma regra de `expurgarOrdensSemLastro`, nunca deixar dinheiro sumir com
 * a ordem que o carregava.
 */
export function expurgarOfertasSemCadastro(state: AppState): { sellOffers: number; buyOrders: number } {
  const semCadastro = (email: string): boolean => !temCadastroCompleto(state.users[email])

  const sellOffersAntes = state.sellOffers.length
  state.sellOffers = state.sellOffers.filter((o) => !semCadastro(o.seller))

  let buyOrdersRemovidas = 0
  state.buyOrders = state.buyOrders.filter((bo) => {
    if (!semCadastro(bo.buyer)) return true
    devolverLastroDoBid(state, bo)
    buyOrdersRemovidas++
    return false
  })

  return { sellOffers: sellOffersAntes - state.sellOffers.length, buyOrders: buyOrdersRemovidas }
}

/**
 * Executa o livro de ordens por prioridade preço-tempo: compras da mais alta
 * para a mais baixa, vendas da mais baixa para a mais alta, e o empate sempre
 * resolvido por quem chegou primeiro.
 *
 * O laço é deliberadamente ingênuo — uma unidade por volta, com `break` que
 * reinicia toda a rodada. Reordenar a cada execução é o que garante que a
 * próxima moeda vendida seja de novo a mais barata do livro; "otimizar" o laço
 * para casar em lote muda os resultados.
 *
 * UM LIVRO POR TIPO DE MOEDA
 * --------------------------
 * A única regra nova do mercado multi-ativo mora numa linha só: a oferta de
 * venda compatível precisa ter `tipoMoeda` igual ao do bid. Não há dois laços
 * nem duas filas — a prioridade preço-tempo continua sendo a mesma, aplicada
 * dentro de cada tipo. Preço de Direitos Humanos não cruza com Bandeira
 * Olímpica por mais alto que seja, porque são ativos diferentes.
 *
 * MUTA `state`: saldos, inventários, ofertas, ordens e histórico.
 */
export function matchOrders(state: AppState, taxas: TabelaDeTaxas = TAXAS_PADRAO): MatchResult {
  /**
   * Agrupa execuções unitárias por comprador+vendedor+preço+tipo para que N
   * moedas do mesmo lote virem UM registro no histórico, com qty = N.
   *
   * O valor do mapa guarda os campos já separados. Antes eles eram recuperados
   * de volta com `chave.split('|')`; com o tipo de moeda dentro da chave, esse
   * split passaria a depender de nenhum nome de moeda do catálogo conter uma
   * barra vertical — uma armadilha silenciosa esperando o primeiro ativo novo.
   */
  const fills = new Map<
    string,
    {
      buyer: string
      seller: string
      price: Cents
      tipoMoeda: string
      qty: number
      feeComprador: Cents
      feeVendedor: Cents
      coinIds: string[]
    }
  >()
  // Dez minutos são curtos demais para depender de rotina agendada, e a
  // plataforma não tem uma rodando nesse ritmo. Quem faz a fila andar é esta
  // varredura, no começo de todo casamento — ou seja, exatamente quando alguém
  // tenta usar o mercado, que é quando a vaga importa. Moeda de reserva vencida
  // volta ao livro AQUI, e por isso já pode casar nesta mesma passagem.
  expirarReservasVencidas(state, Date.now())

  // ORDEM QUE NÃO PODE PAGAR SAI DA FILA (28/09/2026, pedido do Gabriel:
  // "toda oferta na fila que casar, acontecer").
  //
  // Até aqui o motor apenas PULAVA a ordem sem fundos, para não cancelar
  // ninguém por falta de caixa momentânea. A intenção era boa e o efeito não:
  // o livro acumulava ordens mortas que pareciam vivas — o dono achava que
  // estava na fila, o vendedor via demanda que não existia. O pré-pago que
  // sobrar volta ao saldo antes de a ordem sair.
  expurgarOrdensSemLastro(state, (preco, comprador) => cotarNegociacao(comprador, '', preco, taxas).custoUnit)

  let progress = true
  while (progress) {
    progress = false
    if (!state.buyOrders.length || !state.sellOffers.length) break
    state.buyOrders.sort(
      (a, b) =>
        b.price - a.price ||
        (a.prioridadeEm ?? a.createdAt) - (b.prioridadeEm ?? b.createdAt) ||
        a.createdAt - b.createdAt,
    )
    state.sellOffers.sort(
      (a, b) =>
        a.price - b.price ||
        (a.prioridadeEm ?? a.createdAt) - (b.prioridadeEm ?? b.createdAt) ||
        a.createdAt - b.createdAt,
    )
    for (const bo of state.buyOrders) {
      if (bo.qty <= 0) continue
      const buyer = state.users[bo.buyer]
      // `s.tipoMoeda === bo.tipoMoeda` é a separação dos livros: sem ela, um bid
      // de R$ 450 em Direitos Humanos varreria as Bandeiras de R$ 285 do livro,
      // entregando ao comprador um ativo que ele não pediu.
      // `s.seller !== bo.buyer` impede que alguém compre da própria oferta e
      // fabrique volume artificial no histórico.
      const so = state.sellOffers.find(
        (s) =>
          s.tipoMoeda === bo.tipoMoeda &&
          s.price <= bo.price &&
          s.seller !== bo.buyer &&
          // Uma chance por par (oferta, moeda): quem deixou a reserva vencer
          // não volta a segurar a MESMA moeda. Sem isto, um bid pós-pago
          // sozinho na fila travaria o item para sempre, dez minutos por vez.
          !bidJaFalhouComAMoeda(state, bo.id, s.coinId),
      )
      if (!so) continue

      // Oferta com custódia não quitada sai do livro imediatamente (AG8)
      if (custodiaImpedeNegociar(state, so.coinId)) {
        state.sellOffers = state.sellOffers.filter((o) => o.id !== so.id)
        progress = true
        break
      }

      // Isenção da conta da Áurea / par Áurea ↔ CEO: a tabela é trocada só para ESTA negociação.
      const cot = cotarNegociacao(bo.buyer, so.seller, so.price, taxas)
      const feeComprador = cot.comissaoComprador
      const feeVendedor = cot.comissaoVendedor
      // Preço + comissão + o primeiro mês de custódia: é o que o comprador precisa ter e o que paga.
      const custoUnit = cot.custoUnit

      // PÓS-PAGO: a moeda sai do livro e fica RESERVADA, sem trocar de dono.
      //
      // Quem continua dono é o vendedor. Transferir antes de receber deixaria o
      // comprador com um recibo que ele não pagou — e livre para revendê-lo
      // dentro da própria janela de dez minutos, o que transformaria o prazo
      // num jeito de comprar sem dinheiro nenhum.
      //
      // O bid NÃO tem `qty` decrementado aqui: ele só consome a unidade quando
      // a reserva for paga. Enquanto isso, esta volta do laço precisa terminar
      // (`break`) para o livro ser reordenado sem a oferta reservada.
      if (modalidadeDoBid(bo) === 'pospago') {
        state.reservas = state.reservas ?? []
        state.sellOffers = state.sellOffers.filter((o) => o.id !== so.id)
        state.reservas.push(
          abrirReserva({
            bo,
            oferta: so,
            comissaoCompradorCents: feeComprador,
            custodiaCents: cot.custodia,
            agora: Date.now(),
          }),
        )
        progress = true
        break
      }

      // Sem dinheiro suficiente para o preço + comissão de compra, a ordem é apenas PULADA
      // — não se cancela um bid por falta de caixa momentânea; ele volta a ser tentado na próxima rodada.
      //
      // O que conta como dinheiro depende da modalidade: no saldo é o caixa da
      // conta; no pré-pago é o valor que já entrou preso a ESTE bid, e que por
      // isso não pode ser gasto em outra compra.
      if (fundosDoBid(bo, buyer.balance) >= custoUnit) {
        const seller = state.users[so.seller]
        const price = so.price

        // A TRANSFERÊNCIA VEM ANTES DO DINHEIRO — divergência deliberada do
        // original (linha 993), autorizada pelos sócios.
        //
        // O MVP debitava, creditava, registrava a negociação e SÓ ENTÃO chamava
        // transferCoin, ignorando o retorno. Se a oferta apontasse para uma
        // moeda que já não estava no inventário do vendedor, o dinheiro trocava
        // de mãos e nenhuma moeda trocava: compra fantasma, com o histórico
        // registrando uma negociação que não existiu.
        //
        // Agora a oferta órfã é removida do livro e a rodada recomeça, sem
        // mover saldo e sem gravar negociação. Remover é o que também impede o
        // laço de reencontrar a mesma oferta para sempre.
        const coin = transferirMoedaVendida(
          state,
          seller,
          buyer,
          so.seller,
          bo.buyer,
          so.coinId,
          cot.taxas,
        )
        if (!coin) {
          state.sellOffers = state.sellOffers.filter((o) => o.id !== so.id)
          progress = true
          break
        }

        // O pré-pago consome o que está preso à oferta; o saldo, o caixa da
        // conta. Nunca os dois: dinheiro de pré-pago entrou para esta compra.
        if (modalidadeDoBid(bo) === 'prepago') {
          bo.pagoAntecipadoCents = (bo.pagoAntecipadoCents ?? 0) - custoUnit
        } else {
          buyer.balance -= custoUnit // comprador paga preço + comissão de compra + 1º mês de custódia
        }
        seller.balance += price - feeVendedor // vendedor recebe preço líquido da comissão
        state.sellOffers = state.sellOffers.filter((o) => o.id !== so.id)
        bo.qty -= 1
        const k = bo.buyer + '|' + so.seller + '|' + price + '|' + so.tipoMoeda
        const atual = fills.get(k)
        if (atual) {
          atual.qty += 1
          atual.feeComprador += feeComprador
          atual.feeVendedor += feeVendedor
          atual.coinIds.push(so.coinId)
        } else {
          fills.set(k, {
            buyer: bo.buyer,
            seller: so.seller,
            price,
            tipoMoeda: so.tipoMoeda,
            qty: 1,
            feeComprador,
            feeVendedor,
            coinIds: [so.coinId],
          })
        }
        progress = true
        break
      }
    }
    state.buyOrders = state.buyOrders.filter((b) => b.qty > 0)
  }
  // Todas as execuções da chamada compartilham o mesmo instante: o histórico
  // registra o momento do casamento, não o de cada unidade.
  const now = Date.now()
  const trades: Trade[] = []
  fills.forEach((f) => {
    const trade: Trade = {
      price: f.price,
      qty: f.qty,
      date: now,
      buyer: f.buyer,
      seller: f.seller,
      feeComprador: f.feeComprador,
      feeVendedor: f.feeVendedor,
      fee: f.feeComprador + f.feeVendedor,
      tipoMoeda: f.tipoMoeda,
      coinIds: f.coinIds,
    }
    state.trades.push(trade)
    trades.push(trade)
  })
  return { matched: fills.size > 0, trades }
}

export interface InfoPosicaoFila {
  posicao: number
  aFrente: number
  mesmoPreco: number
}

/**
 * Calcula a posição de uma oferta na fila do livro de ordens (Decisão F-3, 13/09/2026).
 *
 * Conta, dentro do mesmo tipo de moeda:
 * - `aFrente`: ofertas com preço melhor ou mesmo preço com prioridade anterior.
 * - `posicao`: posição da oferta na fila daquele preço (1ª, 2ª...).
 * - `mesmoPreco`: total de ofertas existentes naquele mesmo preço.
 *
 * Retorna null caso a oferta não seja encontrada no estado.
 */
export function posicaoNaFila(
  state: AppState,
  lado: 'venda' | 'compra',
  id: string,
): InfoPosicaoFila | null {
  if (lado === 'venda') {
    const target = state.sellOffers.find((o) => o.id === id || o.lotId === id)
    if (!target) return null

    const doTipo = state.sellOffers.filter((o) => o.tipoMoeda === target.tipoMoeda)
    const targetPrioridade = target.prioridadeEm ?? target.createdAt

    let melhorPreco = 0
    let aFrenteMesmoPreco = 0
    let mesmoPreco = 0

    for (const o of doTipo) {
      if (o.price < target.price) {
        melhorPreco++
      } else if (o.price === target.price) {
        mesmoPreco++
        if (o.id !== target.id && (!target.lotId || o.lotId !== target.lotId)) {
          const oPrioridade = o.prioridadeEm ?? o.createdAt
          if (
            oPrioridade < targetPrioridade ||
            (oPrioridade === targetPrioridade && o.createdAt < target.createdAt)
          ) {
            aFrenteMesmoPreco++
          }
        }
      }
    }

    return {
      posicao: aFrenteMesmoPreco + 1,
      aFrente: melhorPreco + aFrenteMesmoPreco,
      mesmoPreco,
    }
  } else {
    const target = state.buyOrders.find((b) => b.id === id)
    if (!target) return null

    const doTipo = state.buyOrders.filter((b) => b.tipoMoeda === target.tipoMoeda)
    const targetPrioridade = target.prioridadeEm ?? target.createdAt

    let melhorPreco = 0
    let aFrenteMesmoPreco = 0
    let mesmoPreco = 0

    for (const b of doTipo) {
      if (b.price > target.price) {
        melhorPreco++
      } else if (b.price === target.price) {
        mesmoPreco++
        if (b.id !== target.id) {
          const bPrioridade = b.prioridadeEm ?? b.createdAt
          if (
            bPrioridade < targetPrioridade ||
            (bPrioridade === targetPrioridade && b.createdAt < target.createdAt)
          ) {
            aFrenteMesmoPreco++
          }
        }
      }
    }

    return {
      posicao: aFrenteMesmoPreco + 1,
      aFrente: melhorPreco + aFrenteMesmoPreco,
      mesmoPreco,
    }
  }
}
