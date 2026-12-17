/**
 * DOMÍNIO — a VISÃO do estado que cada cliente logado recebe (B01, relatório de QA do Davi, 22/11/2026).
 *
 * O PROBLEMA QUE ISTO FECHA
 * -------------------------
 * Até 22/11/2026 o `(app)/layout` e o `GET /api/state` entregavam o `AppState` INTEIRO a qualquer conta
 * logada: `users` de todos (CPF, Pix, banco, endereço, telefone), envios, depósitos, saques, faturas, planos e
 * reservas de terceiros. Ia no HTML (`self.__next_f`) e na resposta do polling de 10 s. O monolito original
 * tinha um só navegador por vez; no servidor isso virou vazamento.
 *
 * A REGRA
 * -------
 * O cliente recebe só o que é DELE, mais o que o mercado mostra a todos:
 *  - `users`: só a própria conta, sem o campo `pass`;
 *  - listas pessoais (`envios`, `deposits`, `saques`, `faturasCustodia`, `planosCustodia`, `retiradas`,
 *    `analises`, `reservas`): só as linhas da conta (análises: as dos envios dela e as das moedas que ela tem hoje);
 *  - livro de ofertas (`sellOffers`, `buyOrders`) e histórico (`trades`): continuam completos, porque o preço
 *    é público — mas o e-mail do outro lado vira um PSEUDÔNIMO opaco (a ordem na fila e o "é meu?" seguem
 *    funcionando) e os dados financeiros de terceiros (comissão, valor pré-pago, códigos de moeda) saem;
 *  - `publico`: números já somados no servidor (estoque total, volume, auditoria) para as telas que antes
 *    somavam `state.users` de todo mundo.
 *
 * Quem decide de verdade continua sendo o servidor: esta visão só tira o que o navegador nunca precisou ver.
 * Função pura — o pseudônimo entra como parâmetro porque quem tem o segredo é `@/server`.
 */

import { custodiaImpedeNegociar } from '@/domain/custodia-da-moeda'
import { coinStatusDigital, envioDateFor } from '@/domain/selectors'
import type {
  AjusteDeSaldo,
  AppState,
  BuyOrder,
  EstoquePublico,
  ReservaDeCompra,
  SellOffer,
  Trade,
  User,
  UserEmail,
} from '@/domain/types'

/** Troca um e-mail por um identificador opaco e estável. Deve ser irreversível (HMAC com segredo). */
export type Pseudonimizar = (email: UserEmail) => string

export function estadoDoUsuario(
  state: AppState,
  email: UserEmail,
  pseudonimo: Pseudonimizar,
  /** Os ajustes de saldo da própria conta, lidos do livro-razão pelo servidor (17/12/2026); ver `AppState.ajustesDoLivro`. */
  ajustesDoLivro?: readonly AjusteDeSaldo[],
): AppState {
  const eu = state.users[email]
  // Fora da regra de ouro: quem não existe no estado não recebe nada de ninguém.
  const users: Record<UserEmail, User> = {}
  if (eu) {
    const { pass: _pass, ...semSenha } = eu
    void _pass
    users[email] = semSenha
  }

  const nome = (outro: UserEmail): UserEmail => (outro === email ? outro : pseudonimo(outro))

  // A custódia da moeda de OUTRA pessoa só se confere aqui, sobre o estado completo (17/12/2026). Esta visão não leva as
  // moedas nem as faturas de terceiros, e quem repetisse a conta no navegador concluiria que TODA moeda alheia está
  // sem custódia paga: foi assim que o Mercado e as Compras ficaram em "0 anúncios à venda" para todo cliente de 22/11
  // (B01) até hoje, com 165 ofertas no livro. A oferta que a custódia impede sai da visão; a do próprio cliente fica,
  // porque ele tem a moeda e as faturas dela e o navegador sabe responder sozinho.
  const sellOffers: SellOffer[] = state.sellOffers
    .filter((o) => o.seller === email || !custodiaImpedeNegociar(state, o.coinId))
    .map((o) => ({ ...o, seller: nome(o.seller) }))

  const buyOrders: BuyOrder[] = state.buyOrders.map((b) => {
    if (b.buyer === email) return b
    const { pagoAntecipadoCents: _pago, ...publica } = b
    void _pago
    return { ...publica, buyer: pseudonimo(b.buyer) }
  })

  const trades: Trade[] = state.trades.map((t) => {
    // Negociação minha: fica inteira, mas a outra ponta continua sendo um pseudônimo, nunca o e-mail dela.
    if (t.buyer === email || t.seller === email) return { ...t, buyer: nome(t.buyer), seller: nome(t.seller) }
    // Comissão e códigos das moedas de terceiros são dado da empresa/da conta alheia, não do mercado.
    const { fee: _f, feeComprador: _fc, feeVendedor: _fv, coinIds: _ci, ...publica } = t
    void _f
    void _fc
    void _fv
    void _ci
    return { ...publica, buyer: pseudonimo(t.buyer), seller: pseudonimo(t.seller) }
  })

  const meusProtocolosDeEnvio = new Set(
    state.envios.filter((e) => e.userEmail === email).map((e) => e.protocolo),
  )

  // O recibo imprime a caixa e a posição da moeda (12/2026), e elas moram na análise. Quem COMPROU a moeda
  // não tem o envio que a gerou, então a análise vem também pelo código das moedas que o dono tem agora.
  const minhasMoedas = new Set((state.users[email]?.coins ?? []).map((c) => c.id))

  const reservas: ReservaDeCompra[] = (state.reservas ?? [])
    .filter((r) => r.comprador === email || r.vendedor === email)
    .map((r) => ({
      ...r,
      comprador: nome(r.comprador),
      vendedor: nome(r.vendedor),
      oferta: { ...r.oferta, seller: nome(r.oferta.seller) },
    }))

  return {
    users,
    sellOffers,
    buyOrders,
    trades,
    envios: state.envios.filter((e) => e.userEmail === email),
    seq: state.seq,
    deposits: state.deposits.filter((d) => d.userEmail === email),
    analises: state.analises.filter(
      (a) => meusProtocolosDeEnvio.has(a.protocoloEnvio) || (a.codigoMoeda !== null && minhasMoedas.has(a.codigoMoeda)),
    ),
    saques: (state.saques ?? []).filter((s) => s.userEmail === email),
    faturasCustodia: (state.faturasCustodia ?? []).filter((f) => f.userEmail === email),
    planosCustodia: (state.planosCustodia ?? []).filter((p) => p.userEmail === email),
    retiradas: (state.retiradas ?? []).filter((r) => r.userEmail === email),
    reservas,
    publico: resumoPublico(state),
    ...(ajustesDoLivro && ajustesDoLivro.length > 0 ? { ajustesDoLivro: [...ajustesDoLivro] } : {}),
  }
}

/**
 * O que as telas públicas (Início, Mercado, Auditoria de estoque) somavam sobre o estado inteiro. Calculado
 * aqui, sobre o estado completo, e entregue como número — nunca como a lista de onde veio.
 *
 * `auditoria` leva só contagens de logística. Saldo dos clientes, receita, taxas e comissões da empresa NÃO vão
 * ao navegador de cliente (A08, 22/11/2026: dado financeiro da empresa é da equipe e vive em /admin).
 */
export function resumoPublico(state: AppState): NonNullable<AppState['publico']> {
  const estoque: EstoquePublico[] = []
  for (const u of Object.values(state.users)) {
    for (const c of u.coins) {
      estoque.push({
        id: c.id,
        tipoMoeda: c.tipoMoeda,
        statusFisico: c.statusFisico,
        statusDigital: coinStatusDigital(state, c),
        entrada: c.entrada,
        dataEnvio: envioDateFor(state, c),
        reciboCodigo: c.recibo.codigo,
        reciboDataEmissao: c.recibo.dataEmissao,
        reciboAtivo: c.recibo.status === 'Ativo',
      })
    }
  }
  estoque.sort((a, b) => (a.id < b.id ? -1 : 1))

  return {
    totalMoedas: estoque.length,
    volumeNegociadoCents: state.trades.reduce((s, t) => s + t.price * (t.qty || 1), 0),
    estoque,
    auditoria: {
      enviosEmTransito: state.envios.filter((e) => e.etapaAtual === 'Envio postado').length,
      enviosNaCentral: state.envios.filter(
        (e) =>
          e.etapaAtual !== 'Envio postado' &&
          e.etapaAtual !== 'Protocolo gerado' &&
          e.etapaAtual !== 'Recibo emitido',
      ).length,
    },
  }
}
