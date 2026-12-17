'use client'

/**
 * 1.3 — Enviar moeda para custódia.
 *
 * Port de aurea-mvp-teste.html, linhas 2029-2230: `renderSend`, `sendStepMoeda`,
 * `sendStepProtocolo`, `sendStepCorreios` e `sendStepAnalise`. O título da tela
 * ('Enviar moeda para custódia' / 'Cadastre sua moeda para análise...') não
 * aparece aqui porque a Topbar o deriva da rota — ver o cabeçalho dela.
 *
 * O PASSO ATUAL NASCE DO ESTADO DO SERVIDOR, NÃO DE UMA GLOBAL
 * ------------------------------------------------------------
 * O monolito guardava `sendStep` e `activeEnvioId` em variáveis de módulo, e a
 * retomada acontecia dentro de `go('send')` (linhas 1113-1117): procurava o
 * envio pendente do usuário, o mais recente primeiro, e abria no passo 3 ou 4.
 * Aqui a mesma derivação roda no primeiro render — sobre `state.envios`, que já
 * vem preenchido do servidor. Isso importa por dois motivos:
 *
 *  - quem entrou por link direto, recarregou a página ou trocou de aparelho cai
 *    no mesmo lugar de quem navegou pela barra lateral: o passo é uma
 *    consequência do envio, não da memória da aba;
 *  - o HTML do servidor e o do cliente concordam, porque os dois derivam do
 *    mesmo estado — nada de piscar o passo 1 antes de pular para o 4.
 *
 * Depois da abertura, os avanços de tela são locais (1->2, 2->3 ao gerar o
 * protocolo, 3->4 ao continuar), exatamente como no original. Em particular, o
 * usuário PERMANECE no passo 3 depois de marcar a postagem — o `markPostado`
 * mexia no estado e chamava render() sem tocar em `sendStep`, e a tela então
 * mostra o código de rastreio com o botão "Continuar para acompanhamento".
 * Reagir à mudança de etapa e saltar sozinho para o passo 4 seria mais "certo"
 * e não é o que o produto faz.
 *
 * A FOTO FICA NA MEMÓRIA DA ABA. Nada de imagem é enviado ao servidor — ver o
 * cabeçalho de components/custody/PhotoSlot.tsx. Desde 14/09/2026 é uma foto só,
 * do item, sem frente e verso obrigatórios.
 */

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { COIN_TYPES, coinTypeInfo, tiposAtivos } from '@/domain/constants'
import { fdate } from '@/domain/dates'
import { custodiaDoEnvio } from '@/domain/custodia-texto'
import { brl } from '@/domain/money'
import { quantidadeComUnidade, palavraNoPlural } from '@/domain/plural'
import { primeiroMesDoEnvio } from '@/domain/primeiro-mes-do-envio'
import type { AppState, Cents, Envio, UserEmail } from '@/domain/types'
import { formatarCep, temCadastroCompleto } from '@/domain/cadastro'
import { AvisoDebitoCustodia } from '@/components/custody/AvisoDebitoCustodia'
import { useApp } from '@/components/providers/AppProvider'
import { ModalCadastro } from '@/components/account/ModalCadastro'
import { useModal } from '@/components/ui/Modal'
import { PhotoSlot } from '@/components/custody/PhotoSlot'
import { Timeline } from '@/components/custody/Timeline'
import { WizardSteps } from '@/components/custody/WizardSteps'
import { PainelPagamento } from '@/components/pagamento/PainelPagamento'
import { ResumoDoPagamentoDoEnvio } from '@/components/envios/ResumoDoPagamentoDoEnvio'
import { LinhaCustodiaNaCompra } from '@/components/market/LinhaCustodiaNaCompra'
import { podeAnunciarFreteGratis } from '@/domain/frete-gratis'
import { ehIsentoDeCustodia } from '@/domain/isencao'
import {
  consultarCepEnvio,
  cotarFreteDoEnvio,
  cotarFreteEnvio,
  createProtocol,
  emitirEtiquetaDoEnvio,
  iniciarCartaoFrete,
  iniciarPixFrete,
  markPosted,
  pagarFreteComSaldo,
} from '@/server/actions/custody'
import type { CotacaoFreteDoEnvio } from '@/server/actions/custody'
import { contratarPlanoCustodia, iniciarCartaoFatura, iniciarPixFatura, pagarFaturaComSaldo } from '@/server/actions/plano-custodia'
import type { ModalidadeEnvio } from '@/lib/shipping'
import { normalizarRastreio, RASTREIO_INVALIDO, rastreioValido, textoDoRastreio } from '@/domain/rastreio'
// Direto de `endereco-central`, nunca do barril `@/lib/shipping`: o barril arrasta
// `correios.ts`, que é `server-only` e derrubaria o build deste Client Component.
import { ENDERECO_CENTRAL_AUREA, RAZAO_SOCIAL_POSTAL } from '@/lib/shipping/endereco-central'
// Direto de `acrescimo` (regra pura, sem `server-only`), pelo mesmo motivo: a frase "o valor do frete inclui…" (frente K).
import { textoDoAcrescimoNoFrete } from '@/lib/shipping/acrescimo'
import { isEnvioDesconsiderado, prazoPostagemEnvio, prePostagemAtiva } from '@/domain/envios'
import { HistoricoEnvios } from '@/components/custody/HistoricoEnvios'
import { CancelarEnvio } from '@/components/envios/CancelarEnvio'

/** Os cinco passos da tela. */
type Passo = 1 | 2 | 3 | 4 | 5

/** O que `/api/rastreios` devolve por protocolo. */
interface RastreioNaTela {
  statusAtual: string
  etapaDescricao: string
  atualizadoEm: number
}

/**
 * O último estado do objeto nos Correios, lido do BANCO.
 *
 * A tela nunca chama a API dos Correios: quem consulta é o job agendado
 * (`/api/cron/shipping`), que grava em `aurea.rastreios`. Consultar por visita
 * geraria custo, esbarraria no limite de requisições e deixaria a página lenta
 * — e o estado de um objeto postal muda algumas vezes por dia, não a cada F5.
 *
 * Sem banco configurado a consulta volta vazia e o bloco explica isso, em vez
 * de sumir sem motivo aparente.
 */
function RastreioCorreios({ protocolo }: { protocolo: string }): ReactNode {
  const [rastreio, setRastreio] = useState<RastreioNaTela | null>(null)
  const [correiosConfigurado, setCorreiosConfigurado] = useState<boolean>(true)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let ativo = true
    void (async () => {
      try {
        const res = await fetch('/api/rastreios')
        if (!res.ok) return
        const dados = (await res.json()) as {
          rastreios: Record<string, RastreioNaTela>
          correiosConfigurado?: boolean
        }
        if (ativo) {
          setRastreio(dados.rastreios[protocolo] ?? null)
          if (dados.correiosConfigurado !== undefined) {
            setCorreiosConfigurado(dados.correiosConfigurado)
          }
        }
      } finally {
        if (ativo) setCarregando(false)
      }
    })()
    // Cancelamento: sair da tela antes da resposta não pode virar setState em
    // componente desmontado.
    return () => {
      ativo = false
    }
  }, [protocolo])

  if (carregando) return null

  if (!correiosConfigurado || rastreio?.statusAtual === 'indisponivel') {
    return (
      <div className="note nota-rastreio">
        <span>
          <b>Correios:</b> não foi possível consultar os Correios agora. A consulta é feita por rotina
          agendada quando a integração postal estiver disponível.
        </span>
      </div>
    )
  }

  if (rastreio?.statusAtual === 'nao_encontrado') {
    return (
      <div className="note nota-rastreio">
        <span>
          <b>Correios:</b> o objeto ainda não consta na base de dados dos Correios. Pode levar algumas
          horas após a postagem para a agência registrar o pacote.
        </span>
      </div>
    )
  }

  return (
    <div className="note nota-rastreio" role="status">
      <span>
      {rastreio ? (
        <>
          <b>Correios:</b> {textoDoRastreio(rastreio)}. Última consulta em{' '}
          {fdate(rastreio.atualizadoEm)}.
        </>
      ) : (
        <>
          <b>Correios:</b> rastreio ainda não consultado. A atualização é feita por rotina
          agendada, uma vez por dia — a tela nunca consulta os Correios sozinha.
        </>
      )}
      </span>
    </div>
  )
}

/** Posição do wizard: o passo mostrado e o protocolo que ele acompanha. */
interface EstadoWizard {
  passo: Passo
  protocolo: string | null
}

/**
 * Anos oferecidos no passo 1: de 2016 até 1980, decrescente (linha 2065).
 * Construído no módulo porque a lista é fixa — recriá-la a cada render seria
 * trabalho puro sem ganho nenhum.
 */
/**
 * Um cartão de plano de custódia no passo 3.
 *
 * Nasceu quando havia dois planos — anual e 24 meses — e manter dois blocos de
 * JSX gêmeos foi o que deixou o antigo cartão mensal com selo e o anual sem, na
 * mesma tela. O plano de 24 meses saiu em 20/09/2026 e o mensal voltou em
 * 21/09/2026: são dois cartões de novo, e é o componente que garante que os
 * dois digam as coisas no mesmo lugar.
 */
function CartaoDePlano({
  titulo,
  selecionado,
  aoEscolher,
  total,
  periodo,
  porMoeda,
  parcela,
  selos,
  vantagens,
}: {
  titulo: string
  selecionado: boolean
  aoEscolher: () => void
  total: Cents
  /** O que vem depois do preço: 'pelos 12 meses'. */
  periodo: string
  /** A linha abaixo do preço: quanto sai por moeda por mês. */
  porMoeda: string
  /** A linha do parcelamento no cartão. */
  parcela: string
  selos: string[]
  vantagens: string[]
}): ReactNode {
  // <button aria-pressed> desde 25/10/2026 (era <div role="button"> com estilo inline). O conteúdo é
  // todo <span> porque botão só aceita conteúdo de frase; o desenho mora em wizard.css.
  return (
    <button type="button" aria-pressed={selecionado} className="plan-card" onClick={aoEscolher}>
      <span className="plan-topo">
        {selos.length > 0 && (
          <span className="plan-selos">
            {selos.map((selo, i) => (
              <span key={selo} className={i === 0 ? 'plan-selo destaque' : 'plan-selo'}>
                {selo}
              </span>
            ))}
          </span>
        )}

        <span className="plan-cab">
          <span className="plan-titulo">{titulo}</span>
          <span className="plan-radio" aria-hidden="true">
            {selecionado ? '●' : ''}
          </span>
        </span>
        <span className="plan-preco">
          {brl(total)}
          <span className="plan-periodo"> {periodo}</span>
        </span>
        <span className="plan-linha">{porMoeda}</span>
        <span className="plan-linha">{parcela}</span>
      </span>

      <span className="plan-vantagens">
        {vantagens.map((v) => (
          <span key={v}>
            <span aria-hidden="true">✓</span> {v}
          </span>
        ))}
      </span>
    </button>
  )
}

// B09 (QA Davi, 22/11/2026): o ano não é mais uma lista de 1980–2016. Ele vem do tipo de moeda
// (`anoPadrao` do catálogo) e fica travado — antes dava para registrar uma Bandeira Olímpica de 1985.

/**
 * A retomada do wizard de envio com 5 passos:
 * - Se não há envio pendente -> Passo 1 (Dados do envio).
 * - Se 'Protocolo gerado':
 *   - Se ainda não tem plano de custódia contratado -> Passo 3 (Plano de custódia).
 *   - Se já tem plano contratado (pago ou pagar depois) -> Passo 4 (Postagem Correios).
 * - Qualquer etapa posterior ('Objeto postado' etc.) -> Passo 5 (Acompanhamento / Análise).
 *
 * A EXCEÇÃO DO SEGUNDO ENVIO EM DIANTE (22/09/2026)
 * ------------------------------------------------
 * Abrir direto no acompanhamento tranquiliza quem acabou de mandar a PRIMEIRA
 * moeda: a pessoa clica em "Envios" e vê em que etapa está, se a postagem foi
 * reconhecida, se entrou em análise. A partir do segundo envio isso se inverte
 * — quem já conhece o fluxo quer mandar outra moeda, e cair no acompanhamento
 * do envio anterior vira obstáculo.
 *
 * Então, com mais de um envio na conta, a tela abre no passo 1. O
 * acompanhamento de qualquer envio continua a um clique, no bloco
 * "Acompanhamento de todos os seus envios" no rodapé da página.
 *
 * A exceção da exceção: envio ainda INCOMPLETO (protocolo gerado, sem plano ou
 * sem postagem) continua retomando de onde parou, quantos envios a pessoa
 * tenha. Mandá-la para o passo 1 aí abandonaria um envio pela metade — e o
 * pedido do Gabriel foi sobre "a última etapa", que é o acompanhamento.
 */
function retomada(state: AppState, session: UserEmail): EstadoWizard {
  const doUsuario = state.envios.filter(
    (e) => e.userEmail === session && !isEnvioDesconsiderado(e),
  )

  const pendente = doUsuario
    .filter((e) => e.etapaAtual !== 'Recibo emitido')
    .sort((a, b) => b.createdAt - a.createdAt)[0]

  if (!pendente) return { passo: 1, protocolo: null }

  if (pendente.etapaAtual === 'Protocolo gerado') {
    const temPlano = (state.planosCustodia || []).some((p) => p.protocoloEnvio === pendente.protocolo)
    return {
      passo: temPlano ? 4 : 3,
      protocolo: pendente.protocolo,
    }
  }

  // Envio já postado, esperando análise: só o primeiro abre no acompanhamento.
  if (doUsuario.length > 1) return { passo: 1, protocolo: null }

  return {
    passo: 5,
    protocolo: pendente.protocolo,
  }
}

export default function EnviosPage(): ReactNode {
  const { state, session, me, run, refresh, taxas, catalogo } = useApp()
  // Catálogo e taxas vigentes (C3): só tipo ativo aceita envio novo, e o preço da custódia é o da Tabela.
  const tiposDeEnvio = tiposAtivos(catalogo)
  const primeiroTipoEnvio = tiposDeEnvio[0] ?? COIN_TYPES[0]
  const modal = useModal()

  // Inicializador preguiçoso: a derivação roda uma vez, no primeiro render (que
  // acontece no servidor e no cliente com o MESMO state, então hidrata limpo).
  const [wizard, setWizard] = useState<EstadoWizard>(() => retomada(state, session))

  /* ---------- formulário do passo 1 (o `sendForm` da linha 898) ---------- */
  const [tipoMoeda, setTipoMoeda] = useState<string>(primeiroTipoEnvio.key)
  const [ano, setAno] = useState<number>(primeiroTipoEnvio.anoPadrao)
  /**
   * A quantidade é guardada como TEXTO e só depois interpretada.
   *
   * O original tinha `oninput` sem re-render: apagar o campo deixava o DOM vazio
   * enquanto `sendForm.quantidade` já valia 1. Um input controlado por número
   * faria o "1" reaparecer embaixo do cursor no meio da digitação — mudança de
   * comportamento que o usuário sente. O texto preserva o que foi digitado; o
   * número usado pela regra é sempre o clamp abaixo.
   */
  const [qtdTexto, setQtdTexto] = useState<string>('1')
  const [foto, setFoto] = useState<string | null>(null)
  const [confirmOk, setConfirmOk] = useState<boolean>(false)
  const [modalidade, setModalidade] = useState<ModalidadeEnvio>('SEDEX')
  const [rastreioDigitado, setRastreioDigitado] = useState('')
  const [erroRastreio, setErroRastreio] = useState('')
  const [cepOrigem, setCepOrigem] = useState<string>('')
  const [erroCep, setErroCep] = useState<string>('')
  const [enderecoDescricao, setEnderecoDescricao] = useState<string | null>(null)
  const [cotacaoFrete, setCotacaoFrete] = useState<{
    valorTotal: number
    /** O acréscimo que `valorTotal` já inclui (frente K). */
    acrescimo: number
    prazo: number
    origem: 'correios' | 'tabela'
  } | null>(null)
  const [buscandoCep, setBuscandoCep] = useState<boolean>(false)
  /** PAC ou SEDEX escolhido no passo 4; `null` = o que ficou gravado no protocolo. */
  const [modalidadeFreteEscolhida, setModalidadeFreteEscolhida] = useState<ModalidadeEnvio | null>(null)
  const [freteDoEnvio, setFreteDoEnvio] = useState<CotacaoFreteDoEnvio | null>(null)
  const [erroFrete, setErroFrete] = useState<string | null>(null)
  const [cotandoFrete, setCotandoFrete] = useState<boolean>(false)
  /** Muda para pedir a cotação de novo depois de uma falha. */
  const [tentativaCotacao, setTentativaCotacao] = useState<number>(0)
  const [emitindoEtiqueta, setEmitindoEtiqueta] = useState<boolean>(false)
  const [todosRastreios, setTodosRastreios] = useState<Record<string, RastreioNaTela>>({})

  // Carrega o retrato de rastreio de todos os envios do cliente
  useEffect(() => {
    let ativo = true
    void (async () => {
      try {
        const res = await fetch('/api/rastreios')
        if (!res.ok) return
        const dados = (await res.json()) as { rastreios: Record<string, RastreioNaTela> }
        if (ativo && dados.rastreios) {
          setTodosRastreios(dados.rastreios)
        }
      } catch {
        /* silencioso */
      }
    })()
    return () => {
      ativo = false
    }
  }, [wizard.passo, wizard.protocolo])

  const handleContinuarEnvio = useCallback(
    (protocoloAlvo: string) => {
      const eAlvo = state.envios.find((e) => e.protocolo === protocoloAlvo)
      if (!eAlvo) return
      setModalidadeFreteEscolhida(null)
      if (eAlvo.etapaAtual === 'Protocolo gerado') {
        const temPlano = (state.planosCustodia || []).some((p) => p.protocoloEnvio === protocoloAlvo)
        setWizard({ passo: temPlano ? 4 : 3, protocolo: protocoloAlvo })
      } else {
        setWizard({ passo: 5, protocolo: protocoloAlvo })
      }
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    },
    [state.envios, state.planosCustodia],
  )

  /** `Math.max(1, parseInt(...)||1)` da linha 2077. */
  const quantidade = Math.max(1, parseInt(qtdTexto, 10) || 1)

  const handleBuscarCep = useCallback(async () => {
    const cepLimpo = cepOrigem.replace(/\D/g, '')
    if (cepLimpo.length !== 8) return
    setBuscandoCep(true)
    setErroCep('')
    try {
      const res = await consultarCepEnvio(cepLimpo)
      if (res.ok && res.data) {
        setEnderecoDescricao(`${res.data.logradouro}, ${res.data.bairro} — ${res.data.cidade}/${res.data.uf}`)
        // O servidor monta o pacote e o valor declarado pela quantidade; a tela só diz quantas são.
        const cot = await cotarFreteEnvio(cepLimpo, modalidade, quantidade)
        if (cot.ok && cot.data) {
          setCotacaoFrete({
            valorTotal: cot.data.valorTotalCents,
            acrescimo: cot.data.acrescimoCents,
            prazo: cot.data.prazoDiasUteis,
            origem: cot.data.origem,
          })
        }
      } else {
        // S03: sem endereço nem estimativa velhos na tela, e um aviso com cara de erro.
        setEnderecoDescricao('')
        setCotacaoFrete(null)
        setErroCep(res.error || 'CEP não encontrado. Confira os números e tente de novo.')
      }
    } catch {
      setEnderecoDescricao('')
      setCotacaoFrete(null)
      setErroCep('Não foi possível consultar o CEP agora. Tente novamente.')
    } finally {
      setBuscandoCep(false)
    }
  }, [cepOrigem, modalidade, quantidade])

  /* ---------- ações ---------- */

  const escolherFoto = useCallback((dataUrl: string) => setFoto(dataUrl), [])

  const removerFoto = useCallback(() => setFoto(null), [])

  /** `generateProtocol` (2114-2127): gera, guarda o protocolo e vai ao passo 3 (escolha de plano). */
  const gerarProtocolo = useCallback(async () => {
    const res = await run(() => createProtocol(tipoMoeda, ano, quantidade, modalidade))
    // Só avança se o servidor confirmou. Recusa (dados inválidos, sessão caída)
    // mantém o usuário no passo 2 com o toast explicando.
    if (res.ok && res.data) setWizard({ passo: 3, protocolo: res.data.protocolo })
  }, [run, tipoMoeda, ano, quantidade, modalidade])

  /**
   * Passo 3 → 4. O 1º mês de custódia NÃO se paga aqui: vai junto com o frete, no passo 4, em um só pagamento
   * (decisão D4, 17/11/2026). Este botão só garante que o plano e a fatura do mês existem (idempotente) para o
   * passo 4 poder mostrar o valor e, no ambiente sem contrato dos Correios, a fatura a pagar.
   */
  const continuarParaOPagamento = useCallback(async () => {
    if (!wizard.protocolo) return
    const res = await run(() => contratarPlanoCustodia(wizard.protocolo!, 'mensal'))
    if (res.ok) {
      setWizard({ passo: 4, protocolo: wizard.protocolo })
    }
  }, [wizard.protocolo, run])

  /**
   * `markPostado` (2153-2163). Note que NÃO troca de passo: o usuário fica no 3
   * vendo o rastreio recém-gerado.
   */
  const marcarPostado = useCallback(async () => {
    // Cópia local antes do teste: é ela que entra no fecho passado a run(), e
    // assim o tipo já sai estreitado para string, sem asserção.
    const protocolo = wizard.protocolo
    if (!protocolo) return

    // O código vem do comprovante dos Correios, digitado pelo cliente. Até
    // 21/09/2026 o servidor inventava um; ver a nota em src/domain/rastreio.ts.
    const codigo = normalizarRastreio(rastreioDigitado)
    if (!rastreioValido(codigo)) {
      setErroRastreio(RASTREIO_INVALIDO)
      return
    }
    setErroRastreio('')
    await run(() => markPosted(protocolo, codigo))
  }, [run, wizard.protocolo, rastreioDigitado])

  /**
   * "Novo envio" — o `go('send')` da linha 2196. Zera o formulário e refaz a
   * derivação: o envio recém-concluído já não conta como pendente, mas se
   * houver outro em aberto a tela abre nele, que é o que o original fazia.
   */
  const novoEnvio = useCallback(() => {
    setTipoMoeda(primeiroTipoEnvio.key)
    setAno(primeiroTipoEnvio.anoPadrao)
    setQtdTexto('1')
    setFoto(null)
    setConfirmOk(false)
    setRastreioDigitado('')
    setErroRastreio('')
    setModalidadeFreteEscolhida(null)
    setFreteDoEnvio(null)
    // VAI PARA O PASSO 1, SEMPRE. Chamava `retomada(...)`, que devolve ao
    // acompanhamento enquanto houver envio pendente — ou seja, o botão "Novo
    // envio" não fazia nada e a pessoa ficava presa na tela de espera. Quem
    // clicou aqui disse o que quer.
    setWizard({ passo: 1, protocolo: null })
  }, [primeiroTipoEnvio])

  /* ---------- envio em foco (passos 3 e 4) ---------- */
  const envio: Envio | null =
    state.envios.find((e) => e.protocolo === wizard.protocolo) ?? null

  const podeContinuar = quantidade >= 1 && Boolean(foto)
  const pendenciasDoEnvio: string[] = []
  if (!foto) pendenciasDoEnvio.push('a foto do item')
  if (quantidade < 1) pendenciasDoEnvio.push('a quantidade')

  /* ---------- frete do envio (passo 4, 22/10/2026) ---------- */

  /*
   * O cliente paga o frete do contrato aqui e recebe a etiqueta oficial dos Correios. A cotação é
   * pedida ao SERVIDOR ao abrir o passo e a cada troca de PAC/SEDEX: é ele que grava o valor que
   * as ações de pagamento cobram, e a tela nunca manda valor nenhum. Com a etiqueta emitida (ou o
   * frete já pago) não há o que cotar.
   */
  const modalidadeFrete: ModalidadeEnvio = modalidadeFreteEscolhida ?? envio?.modalidadeEnvio ?? 'SEDEX'
  const precisaCotarFrete =
    wizard.passo === 4 &&
    envio !== null &&
    envio.dataPostagem === null &&
    prePostagemAtiva(envio) === null &&
    envio.frete?.status !== 'pago' &&
    !isEnvioDesconsiderado(envio)

  useEffect(() => {
    const protocolo = wizard.protocolo
    if (!precisaCotarFrete || !protocolo) return
    let ativo = true
    void (async () => {
      setCotandoFrete(true)
      setErroFrete(null)
      try {
        const res = await cotarFreteDoEnvio(protocolo, modalidadeFrete)
        if (!ativo) return
        if (res.ok && res.data) {
          setFreteDoEnvio(res.data)
        } else {
          setFreteDoEnvio(null)
          setErroFrete(res.error ?? 'Não foi possível calcular o frete agora.')
        }
      } catch {
        if (ativo) setErroFrete('Não foi possível calcular o frete agora.')
      } finally {
        if (ativo) setCotandoFrete(false)
      }
    })()
    return () => {
      ativo = false
    }
  }, [precisaCotarFrete, wizard.protocolo, modalidadeFrete, tentativaCotacao])

  /** Frete grátis sem mais nada a pagar: o servidor debita zero, marca o frete como pago e emite a etiqueta. */
  const gerarEtiquetaGratis = useCallback(async () => {
    const protocolo = wizard.protocolo
    if (!protocolo || emitindoEtiqueta) return
    setEmitindoEtiqueta(true)
    try {
      await run(() => pagarFreteComSaldo(protocolo))
      await refresh()
    } finally {
      setEmitindoEtiqueta(false)
    }
  }, [run, refresh, wizard.protocolo, emitindoEtiqueta])

  /** Repete a emissão da etiqueta de um frete já pago, quando os Correios falharam na hora. */
  const emitirEtiqueta = useCallback(async () => {
    const protocolo = wizard.protocolo
    if (!protocolo || emitindoEtiqueta) return
    setEmitindoEtiqueta(true)
    try {
      await run(() => emitirEtiquetaDoEnvio(protocolo))
    } finally {
      setEmitindoEtiqueta(false)
    }
  }, [run, wizard.protocolo, emitindoEtiqueta])

  /**
   * Gatilho de cadastro do envio (D-7, 11/09/2026).
   *
   * Enviar moeda é uma das três atividades que exigem cadastro formal, junto
   * com depositar e comprar. As outras duas já abriam a modal; esta era a que
   * faltava. A modal REABRE a cada tentativa enquanto o cadastro não fechar —
   * é proposital, para o cliente não ter de procurar onde se cadastra.
   */
  function continuarParaProtocolo(): void {
    if (!temCadastroCompleto(me)) {
      modal.open(
        <ModalCadastro
          motivo="envio"
          onSuccess={() => setWizard((w) => ({ ...w, passo: 2 }))}
        />,
      )
      return
    }
    setWizard((w) => ({ ...w, passo: 2 }))
  }

  return (
    <>
      <WizardSteps step={wizard.passo} />

      {/* ============================ PASSO 1 ============================ */}
      {wizard.passo === 1 && (
        <div className="cols-rev">
          <div className="panel">
            <h3>
              <svg viewBox="0 0 24 24">
                <ellipse cx="12" cy="6.5" rx="7" ry="3" />
                <path d="M5 6.5v11c0 1.7 3.1 3 7 3s7-1.3 7-3v-11" />
              </svg>
              Dados do envio
            </h3>

            {/* Frete grátis no 1º envio, até 31/12/2026: só um aviso — quem concede é o servidor, ao cotar. */}
            {podeAnunciarFreteGratis(state, session, Date.now()) ? (
              <div className="note" data-testid="anuncio-frete-gratis">
                <span>
                  <b>Frete grátis no seu primeiro envio.</b> Até 31/12, quem ainda não enviou moedas não paga o frete dos Correios — o Real Olímpico paga.
                </span>
              </div>
            ) : null}

            <label className="field-lbl" htmlFor="envio-tipo">
              Tipo de moeda
            </label>
            <select
              id="envio-tipo"
              className="tinput"
              value={tipoMoeda}
              onChange={(e) => {
                // Trocar o tipo reposiciona o ano no padrão do catálogo — é o
                // que a linha 2073 fazia antes de redesenhar.
                setTipoMoeda(e.target.value)
                setAno(coinTypeInfo(e.target.value, catalogo).anoPadrao)
              }}
            >
              {tiposDeEnvio.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.key}
                </option>
              ))}
            </select>

            <label className="field-lbl" htmlFor="envio-ano">
              Ano
            </label>
            <select
              id="envio-ano"
              className="tinput"
              value={ano}
              disabled
              aria-describedby="envio-ano-nota"
            >
              <option value={ano}>{ano}</option>
            </select>
            <p className="campo-dica" id="envio-ano-nota">
              O ano é o de emissão do tipo de moeda escolhido.
            </p>

            <label className="field-lbl" htmlFor="envio-qtd">
              Quantidade
            </label>
            <input
              id="envio-qtd"
              type="number"
              min={1}
              inputMode="numeric"
              className="tinput"
              value={qtdTexto}
              onChange={(e) => setQtdTexto(e.target.value)}
            />

            <label className="field-lbl" htmlFor="envio-modalidade">
              Modalidade dos Correios
            </label>
            <select
              id="envio-modalidade"
              className="tinput"
              aria-describedby="envio-modalidade-nota"
              value={modalidade}
              onChange={(e) => setModalidade(e.target.value as ModalidadeEnvio)}
            >
              <option value="SEDEX">SEDEX com seguro (Mais rápido — 1 a 2 dias úteis)</option>
              <option value="PAC">PAC com seguro (Econômico — 4 a 6 dias úteis)</option>
            </select>
            <p className="campo-dica" id="envio-modalidade-nota">
              Carta comum não é permitida por regimento postal para envio de valores/moedas.
            </p>

            <label className="field-lbl" htmlFor="envio-cep">
              CEP de Origem (Remetente)
            </label>
            <div className="campo-com-botao">
              <input
                id="envio-cep"
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                placeholder="00000-000"
                maxLength={9}
                className="tinput"
                value={cepOrigem}
                aria-invalid={erroCep ? true : undefined}
                onChange={(e) => {
                  setCepOrigem(formatarCep(e.target.value))
                  if (erroCep) setErroCep('')
                }}
              />
              <button
                type="button"
                className="btn btn-outline"
                disabled={buscandoCep || cepOrigem.replace(/\D/g, '').length !== 8}
                onClick={() => void handleBuscarCep()}
              >
                {buscandoCep ? 'Buscando...' : 'Buscar CEP'}
                <span className="sr-only"> de origem</span>
              </button>
            </div>
            {erroCep ? (
              <div className="note u-erro" role="alert">
                {erroCep}
              </div>
            ) : null}
            {enderecoDescricao && (
              <div className="note nota-endereco" role="status">
                <b>Endereço:</b> {enderecoDescricao}
                {cotacaoFrete && (
                  <div>
                    <b>Estimativa de frete:</b> {brl(cotacaoFrete.valorTotal)} (Prazo: {cotacaoFrete.prazo} dias úteis)
                    {textoDoAcrescimoNoFrete(cotacaoFrete.acrescimo) && (
                      <> — <i>{textoDoAcrescimoNoFrete(cotacaoFrete.acrescimo)}</i></>
                    )}
                    {cotacaoFrete.origem === 'tabela' && (
                      <> — <i>estimativa local — contrato não configurado</i></>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="field-lbl" id="envio-foto">
              Foto do item
            </div>
            <div className="photo-row single">
              <PhotoSlot data={foto} onSelect={escolherFoto} onRemove={removerFoto} />
            </div>

            <div className="note">
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5M12 16.5v.5" />
              </svg>
              Envie uma foto nítida do item. Imagens claras ajudam na avaliação preliminar.
            </div>

            <div className="warn-box">
              <svg viewBox="0 0 24 24">
                <path d="M12 3l9 16H3z" />
                <path d="M12 10v4M12 17v.5" />
              </svg>
              Envie a moeda em envelope lacrado, para preservar sua conservação até a validação
              da nossa equipe.
            </div>

            {/* S03: o botão cinza agora diz o que falta. */}
            {pendenciasDoEnvio.length > 0 ? (
              <p className="campo-dica" id="envio-pendencias" role="status">
                Para continuar, falta: {pendenciasDoEnvio.join(' e ')}.
              </p>
            ) : null}
            <button
              type="button"
              className="btn btn-gold"
              disabled={!podeContinuar}
              aria-describedby={pendenciasDoEnvio.length > 0 ? 'envio-pendencias' : undefined}
              onClick={continuarParaProtocolo}
            >
              Continuar
            </button>
          </div>

          {/* A coluna direita do .cols-rev existe como <div> avulsa também no
              original — é ela que o responsive.css empilha abaixo no celular. */}
          <div className="coluna-pilha">
            {/* Antes das instruções: quem chega aqui para enviar outra moeda
                precisa ver primeiro que a custódia da anterior está em aberto. */}
            <AvisoDebitoCustodia estilo={{ marginTop: 0, marginBottom: 0 }} />

            <div className="panel">
              <h3>
                <svg viewBox="0 0 24 24">
                  <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
                </svg>
                Instruções de segurança
              </h3>
              <div className="how-row">
                <div className="hi">
                  <svg viewBox="0 0 24 24">
                    <rect x="4" y="7" width="16" height="13" rx="2" />
                    <path d="M8 7V4h8v3" />
                  </svg>
                </div>
                Embale com proteção — use plástico bolha ou material acolchoado.
              </div>
              <div className="how-row">
                <div className="hi">
                  <svg viewBox="0 0 24 24">
                    <path d="M3 7l9-4 9 4-9 4z" />
                    <path d="M3 7v10l9 4 9-4V7" />
                  </svg>
                </div>
                Use envio rastreável, com código de rastreamento e seguro.
              </div>
              <div className="how-row">
                <div className="hi">
                  <svg viewBox="0 0 24 24">
                    <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
                    <path d="M9 12l2 2 4-4" />
                  </svg>
                </div>
                Aguarde a validação da custódia — acompanhe o status por aqui.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================ PASSO 2 ============================ */}
      {wizard.passo === 2 && (
        <div className="panel passo-estreito">
          <h3>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 3h9l4 4v14H6z" />
              <path d="M9 11h7M9 15h7" />
            </svg>
            Confirme os dados antes de gerar o protocolo
          </h3>

          <div className="summary-box">
            <div className="sr">
              <span className="k">Tipo de moeda</span>
              <span className="v">{tipoMoeda}</span>
            </div>
            <div className="sr">
              <span className="k">Ano</span>
              <span className="v">{ano}</span>
            </div>
            <div className="sr">
              <span className="k">Quantidade</span>
              <span className="v">{quantidade}</span>
            </div>
            <div className="sr">
              <span className="k">Modalidade Correios</span>
              <span className="v">{modalidade} (com seguro)</span>
            </div>
            {enderecoDescricao && (
              <div className="sr">
                <span className="k">Origem do Remetente</span>
                <span className="v">{enderecoDescricao}</span>
              </div>
            )}
            {/* Texto fixo: chegar ao passo 2 já exige a foto. */}
            <div className="sr">
              <span className="k">Foto anexada</span>
              <span className="v">Foto do item ✓</span>
            </div>
          </div>

          {/* Caixa de confirmação. role/tabIndex/onKeyDown são acréscimo deste
              port — o original era uma <div> com onclick, invisível para teclado
              e leitor de tela. Não muda um pixel nem o comportamento do mouse. */}
          <div
            className={confirmOk ? 'confirm-box on' : 'confirm-box'}
            role="checkbox"
            aria-checked={confirmOk}
            tabIndex={0}
            onClick={() => setConfirmOk((v) => !v)}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault()
                setConfirmOk((v) => !v)
              }
            }}
          >
            <span className="cb">{confirmOk ? '✓' : ''}</span>
            <span>
              Confirmo que os dados acima estão corretos e que vou enviar exatamente estas moedas
              para custódia. Estou ciente de que informações incorretas podem atrasar a análise.
            </span>
          </div>

          <div className="passo-acoes">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setWizard((w) => ({ ...w, passo: 1 }))}
            >
              Voltar<span className="sr-only"> para os dados do envio</span>
            </button>
            <button
              type="button"
              className="btn btn-gold"
              aria-describedby={confirmOk ? undefined : 'envio-confirma-motivo'}
              disabled={!confirmOk}
              onClick={() => void gerarProtocolo()}
            >
              Gerar protocolo
            </button>
          </div>
          {!confirmOk ? (
            <p className="motivo" id="envio-confirma-motivo">
              Marque a confirmação acima para gerar o protocolo.
            </p>
          ) : null}
        </div>
      )}

      {/* ============================ PASSO 3 ============================ */}
      {wizard.passo === 3 &&
        (!envio ? (
          <div className="empty">Protocolo não encontrado.</div>
        ) : (
          <div className="panel passo-estreito">
            <h3>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
              </svg>
              Plano de custódia
            </h3>
            <p className="lead">
              Protocolo <b className="ouro">{envio.protocolo}</b> gerado para {quantidadeComUnidade(envio.quantidade, 'moeda', 'moedas')}.
              A custódia no Real Olímpico é de {brl(taxas.custodiaMensalPorMoeda)} por moeda / mês.
            </p>

            {(() => {
              const prazo = prazoPostagemEnvio(envio)
              if (!envio.dataPostagem && prazo.mensagemAlerta && !prazo.expirado) {
                return (
                  <div className="warn-box aviso-prazo" role="status">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 8v5M12 16.5v.5" />
                      <circle cx="12" cy="12" r="9" />
                    </svg>
                    <div>
                      <b>Prazo de postagem:</b> {prazo.mensagemAlerta}
                    </div>
                  </div>
                )
              }
              return null
            })()}

            <div className="plan-unico">
              <CartaoDePlano
                titulo="Plano Mensal"
                selecionado={true}
                aoEscolher={() => undefined}
                total={envio.quantidade * taxas.custodiaMensalPorMoeda}
                periodo="por mês"
                porMoeda={`${brl(taxas.custodiaMensalPorMoeda)} por moeda / mês`}
                parcela="Cobrança mensal enquanto a moeda estiver guardada"
                selos={['Sem fidelidade']}
                vantagens={[
                  'Sem fidelidade ou carência',
                  'Cancela quando quiser, retirando a moeda',
                  'No cartão: cobrança recorrente mensal automática',
                  'No saldo ou Pix: renovação mensal',
                ]}
              />
            </div>

            <div className="note">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
              </svg>
              <span>
              <b>Garantia Real Olímpico:</b> Caso alguma moeda seja recusada na análise física, o valor da custódia pago correspondente é <b>estornado integralmente</b> para o seu saldo.
              </span>
            </div>

            {/*
              O 1º MÊS NÃO SE PAGA NESTE PASSO (17/11/2026, D4). Até aqui o cliente pagava a custódia aqui e o frete
              no passo seguinte — dois pagamentos — ou pulava com "Pagar depois" e a moeda chegava ao cofre sem custódia
              paga. Agora o mês é obrigatório e vai junto com o frete, em um só pagamento, no passo 4: sem painel de
              pagamento e sem "Pagar depois" aqui, só o aviso do que vem a seguir.
            */}
            <div className="summary-box passo-resumo">
              <LinhaCustodiaNaCompra cents={ehIsentoDeCustodia(session) ? 0 : envio.quantidade * taxas.custodiaMensalPorMoeda} />
            </div>
            <p className="campo-dica">
              O 1º mês de custódia é pago <b>junto com o frete dos Correios</b>, no próximo passo, em um só pagamento
              (saldo, Pix ou cartão).
            </p>

            <div className="passo-rodape">
              <button type="button" className="btn btn-gold btn-link-cheio" onClick={() => void continuarParaOPagamento()}>
                Continuar para o frete e o pagamento →
              </button>

              {/* Voltar para a conferência dos dados. O protocolo JÁ FOI
                  GERADO e continua valendo — voltar aqui é rever o que foi
                  declarado, não desfazer o envio. Por isso o passo 2, e não o 1. */}
              <button type="button" className="link-btn" onClick={() => setWizard((w) => ({ ...w, passo: 2 }))}>
                ‹ Voltar para os dados do envio
              </button>
            </div>
          </div>
        ))}

      {/* ============================ PASSO 4 ============================ */}
      {wizard.passo === 4 &&
        (!envio ? (
          <div className="empty">Protocolo não encontrado.</div>
        ) : (
          <div className="panel passo-estreito">
            <h3>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />
              </svg>
              Enviar pelos Correios
            </h3>
            <p className="lead">
              Protocolo <b className="ouro">{envio.protocolo}</b> gerado.{' '}
              {prePostagemAtiva(envio)
                ? 'A etiqueta oficial dos Correios já está emitida: imprima, cole na caixa e poste em qualquer agência.'
                : freteDoEnvio?.origem === 'tabela' || (!prePostagemAtiva(envio) && envio.dataPostagem)
                  ? 'Embale a moeda com segurança e poste no endereço abaixo.'
                  : 'Pague aqui o frete do contrato dos Correios e receba a etiqueta oficial — você posta sem pagar nada no balcão.'}
            </p>

            {/*
              Até 20/09/2026 este bloco trazia "Avenida Paulista, 1500 — São Paulo/SP"
              digitado à mão, herdado do monolito. A etiqueta em PDF já usava a caixa
              postal verdadeira, então quem imprimia acertava e quem lia a tela postava
              a moeda para um endereço que não existe. Agora os dois leem
              ENDERECO_CENTRAL_AUREA, a mesma constante, e não há como divergirem.

              O endereçamento é só caixa postal + CEP: os Correios exigem que a caixa
              postal seja o único endereçamento do objeto (cláusula 3.1 do Termo de
              Assinatura), e logradouro ou bairro impressos junto atrapalham a triagem.
            */}
            <div className="mailbox-card">
              <div className="mb-row">
                <span className="k">Destinatário</span>
                <span className="v">{RAZAO_SOCIAL_POSTAL}</span>
              </div>
              <div className="mb-row">
                <span className="k">Endereço</span>
                <span className="v">{ENDERECO_CENTRAL_AUREA.logradouro}</span>
              </div>
              <div className="mb-row">
                <span className="k">CEP</span>
                <span className="v">
                  {ENDERECO_CENTRAL_AUREA.cep} — {ENDERECO_CENTRAL_AUREA.cidade}/
                  {ENDERECO_CENTRAL_AUREA.uf}
                </span>
              </div>
              <div className="mb-row">
                <span className="k">Referência</span>
                <span className="v">{envio.protocolo}</span>
              </div>
            </div>

            <div className="note">
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5M12 16.5v.5" />
              </svg>
              Envio via PAC ou SEDEX com declaração de conteúdo obrigatória como &quot;Moeda comemorativa / colecionável&quot;.
            </div>

            {(() => {
              const prazo = prazoPostagemEnvio(envio)
              if (!envio.dataPostagem && prazo.mensagemAlerta && !prazo.expirado) {
                return (
                  <div className="warn-box aviso-prazo" role="status">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 8v5M12 16.5v.5" />
                      <circle cx="12" cy="12" r="9" />
                    </svg>
                    <div>
                      <b>Prazo de postagem:</b> {prazo.mensagemAlerta}
                    </div>
                  </div>
                )
              }
              return null
            })()}

            {/*
              QUATRO SITUAÇÕES, NESTA ORDEM (22/10/2026):
               1. já postado — o resumo de sempre;
               2. etiqueta oficial emitida — imprimir e postar; o código não se digita, porque nasceu
                  nos Correios e a postagem é reconhecida pelo rastreio do contrato;
               3. frete pago sem etiqueta — os Correios falharam na hora; o botão pede de novo;
               4. frete a pagar — cotação do servidor, PAC/SEDEX e o painel de pagamento. Sem contrato
                  neste ambiente (cotação `tabela`), vale o fluxo antigo: balcão e código digitado.
            */}
            {envio.dataPostagem ? (
              <>
                <div className="summary-box passo-resumo">
                  <div className="sr">
                    <span className="k">Código de rastreio</span>
                    <span className="v">{envio.codigoRastreio}</span>
                  </div>
                  <div className="sr">
                    <span className="k">Data de postagem</span>
                    <span className="v">{fdate(envio.dataPostagem)}</span>
                  </div>
                </div>
                <div className="passo-pilha">
                  <button type="button" className="btn btn-gold" onClick={() => setWizard((w) => ({ ...w, passo: 5 }))}>
                    Continuar para acompanhamento
                  </button>
                  <button type="button" className="link-btn" onClick={() => setWizard((w) => ({ ...w, passo: 3 }))}>
                    ‹ Voltar para o plano de custódia
                  </button>
                </div>
              </>
            ) : prePostagemAtiva(envio) ? (
              <>
                <div className="summary-box passo-resumo">
                  <div className="sr">
                    <span className="k">Código de rastreio</span>
                    <span className="v">{prePostagemAtiva(envio)?.codigoObjeto}</span>
                  </div>
                  {envio.frete && (
                    <div className="sr">
                      <span className="k">{envio.frete.patrocinio ? `Frete (${envio.frete.modalidade})` : `Frete pago (${envio.frete.modalidade})`}</span>
                      <span className="v">{envio.frete.patrocinio ? 'Grátis' : brl(envio.frete.valorCents)}</span>
                    </div>
                  )}
                </div>

                <a
                  href={`/api/envios/etiqueta/${envio.protocolo}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-gold btn-link-cheio"
                >
                  Imprimir etiqueta oficial dos Correios<span className="sr-only"> (abre em nova aba)</span>
                </a>

                <div className="note">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 8v5M12 16.5v.5" />
                  </svg>
                  Poste em qualquer agência dos Correios — o frete já está pago. Cole a etiqueta na
                  caixa e entregue no balcão, sem pagar nada. A postagem aparece aqui sozinha quando
                  os Correios registrarem o pacote; não é preciso digitar código.
                </div>

                <button
                  type="button"
                  className="btn btn-outline btn-link-cheio"
                  onClick={() => setWizard((w) => ({ ...w, passo: 5 }))}
                >
                  Ir para o acompanhamento
                </button>
              </>
            ) : envio.frete?.status === 'pago' ? (
              <>
                <div className="warn-box passo-resumo" role="alert">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 3l9 16H3z" />
                    <path d="M12 10v4M12 17v.5" />
                  </svg>
                  {envio.frete.patrocinio ? 'Frete grátis concedido.' : `Frete de ${brl(envio.frete.valorCents)} pago.`} A etiqueta dos Correios ainda não foi
                  emitida — os Correios não responderam na hora. O pagamento está garantido: peça a
                  etiqueta de novo.
                </div>
                <button
                  type="button"
                  className="btn btn-gold btn-link-cheio"
                  disabled={emitindoEtiqueta}
                  onClick={() => void emitirEtiqueta()}
                >
                  {emitindoEtiqueta ? 'Emitindo etiqueta…' : 'Emitir etiqueta dos Correios'}
                </button>
              </>
            ) : freteDoEnvio?.origem === 'tabela' ? (
              <>
                {/* O texto vai num <span>: .note é flex, e cada <b>/<i> solto virava uma coluna. */}
                <div className="note">
                  <span>
                    <b>Frete estimado:</b> {brl(freteDoEnvio.valorCents)} ({freteDoEnvio.modalidade}, prazo{' '}
                    {freteDoEnvio.prazoDiasUteis} dias úteis) — <i>estimativa local — contrato não configurado</i>.
                    Neste ambiente o frete é pago na agência e o código do comprovante é digitado abaixo.
                  </span>
                </div>

                {/*
                  SEM CONTRATO DOS CORREIOS NÃO HÁ PAGAMENTO ÚNICO: o frete é pago na agência, então o 1º mês de
                  custódia (obrigatório, D4) é a fatura do envio, paga aqui mesmo por saldo, Pix ou cartão. Com o
                  contrato configurado — produção — este bloco não aparece e o mês vai junto com o frete.
                */}
                {(() => {
                  const fatura = primeiroMesDoEnvio(state, envio.protocolo)?.fatura
                  if (!fatura || fatura.status === 'paga') return null
                  return (
                    <div className="passo-bloco">
                      <h4 className="passo-sub">1º mês de custódia</h4>
                      <div className="summary-box passo-resumo">
                        <LinhaCustodiaNaCompra cents={fatura.valorCents} />
                      </div>
                      <PainelPagamento
                        key={`${fatura.id}-${fatura.valorCents}`}
                        valorCents={fatura.valorCents}
                        saldoDisponivel={me?.balance ?? 0}
                        pagarComSaldo={async () => {
                          const res = await pagarFaturaComSaldo(fatura.id)
                          if (!res.ok) throw new Error(res.error)
                        }}
                        iniciarPix={async () => {
                          const res = await iniciarPixFatura(fatura.id)
                          return res.ok && res.data ? res.data : null
                        }}
                        iniciarCartao={async () => {
                          const res = await iniciarCartaoFatura(fatura.id)
                          return res.ok && res.data ? res.data : null
                        }}
                        aoConcluir={() => void refresh()}
                      />
                    </div>
                  )
                })()}

                <div className="passo-acoes">
                  <a
                    href={`/api/envios/etiqueta/${envio.protocolo}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline"
                  >
                    Imprimir Etiqueta Postal<span className="sr-only"> (abre em nova aba)</span>
                  </a>
                  <a href="https://www.correios.com.br" target="_blank" rel="noopener noreferrer" className="btn btn-outline">
                    Abrir Correios Online ↗<span className="sr-only"> (abre em nova aba)</span>
                  </a>
                </div>

                <label className="field-lbl" htmlFor="envio-rastreio">
                  Código de rastreio dos Correios
                </label>
                <input
                  id="envio-rastreio"
                  type="text"
                  className="tinput"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  translate="no"
                  placeholder="AA123456789BR"
                  aria-invalid={erroRastreio ? true : undefined}
                  aria-describedby="envio-rastreio-nota"
                  value={rastreioDigitado}
                  onChange={(e) => {
                    setRastreioDigitado(e.target.value)
                    if (erroRastreio) setErroRastreio('')
                  }}
                />

                {erroRastreio ? (
                  <div className="note msg-erro" id="envio-rastreio-nota" role="alert">
                    {erroRastreio}
                  </div>
                ) : (
                  <div className="note" id="envio-rastreio-nota">
                    Depois de postar na agência, digite aqui o código impresso no comprovante dos
                    Correios. É com ele que você e a nossa equipe acompanham o pacote até a central
                    de custódia.
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-gold btn-link-cheio"
                  disabled={!rastreioValido(normalizarRastreio(rastreioDigitado))}
                  onClick={() => void marcarPostado()}
                >
                  Confirmar postagem<span className="sr-only"> do envio {envio.protocolo}</span>
                </button>
                {/* Ainda dá para rever o plano antes de postar: nada foi
                    entregue aos Correios até o código de rastreio existir. */}
                <button type="button" className="link-btn" onClick={() => setWizard((w) => ({ ...w, passo: 3 }))}>
                  ‹ Voltar para o plano de custódia
                </button>
              </>
            ) : (
              <>
                <label className="field-lbl" htmlFor="envio-frete-modalidade">
                  Modalidade dos Correios
                </label>
                <select
                  id="envio-frete-modalidade"
                  className="tinput"
                  value={modalidadeFrete}
                  disabled={cotandoFrete}
                  onChange={(e) => setModalidadeFreteEscolhida(e.target.value as ModalidadeEnvio)}
                >
                  <option value="SEDEX">SEDEX com seguro (mais rápido)</option>
                  <option value="PAC">PAC com seguro (econômico)</option>
                </select>

                {cotandoFrete ? (
                  <div className="note" role="status">
                    Calculando o frete pelo contrato dos Correios…
                  </div>
                ) : erroFrete ? (
                  <>
                    <div className="warn-box passo-resumo" role="alert">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M12 3l9 16H3z" />
                        <path d="M12 10v4M12 17v.5" />
                      </svg>
                      {erroFrete}
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline btn-link-cheio"
                      onClick={() => setTentativaCotacao((n) => n + 1)}
                    >
                      Calcular o frete de novo
                    </button>
                  </>
                ) : freteDoEnvio && freteDoEnvio.modalidade === modalidadeFrete ? (
                  <>
                    {/* Frete + 1º mês de custódia + total: UM pagamento (D4, 17/11/2026). O servidor calcula tudo. */}
                    <ResumoDoPagamentoDoEnvio
                      rotuloDoFrete={`Frete ${freteDoEnvio.modalidade} (Correios)`}
                      freteCents={freteDoEnvio.valorCents}
                      acrescimoCents={freteDoEnvio.acrescimoCents}
                      primeiroMesCents={freteDoEnvio.primeiroMesCents}
                      primeiroMesJaPago={freteDoEnvio.primeiroMesJaPago}
                      totalCents={freteDoEnvio.totalCents}
                      freteGratis={freteDoEnvio.freteGratis}
                    />
                    <div className="summary-box passo-resumo">
                      <div className="sr">
                        <span className="k">Prazo de entrega</span>
                        <span className="v">{freteDoEnvio.prazoDiasUteis} {palavraNoPlural(freteDoEnvio.prazoDiasUteis, 'dia útil', 'dias úteis')} após a postagem</span>
                      </div>
                      <div className="sr">
                        <span className="k">Valor declarado (seguro)</span>
                        <span className="v">{brl(envio.quantidade * 15000)}</span>
                      </div>
                    </div>
                    <p className="campo-dica">
                      {freteDoEnvio.freteGratis
                        ? 'Neste envio o frete dos Correios é por nossa conta.'
                        : freteDoEnvio.acrescimoCents
                          ? 'O frete é o preço do contrato dos Correios mais a taxa de postagem do Real Olímpico.'
                          : 'O frete é o preço do contrato dos Correios, sem margem do Real Olímpico.'}{' '}
                      Pago o envio, a etiqueta
                      oficial sai na hora e você posta em qualquer agência sem pagar nada no balcão.
                      {freteDoEnvio.primeiroMesJaPago
                        ? ''
                        : ' Se alguma moeda for recusada na análise, o 1º mês de custódia dela volta para o seu saldo.'}
                    </p>

                    {freteDoEnvio.totalCents === 0 ? (
                      // Frete grátis e nada mais a pagar (1º mês já pago, ou conta isenta de custódia): não há cobrança,
                      // só a etiqueta. O servidor debita zero e emite — a mesma ação do pagamento com saldo.
                      <button
                        type="button"
                        className="btn btn-gold btn-link-cheio"
                        disabled={emitindoEtiqueta}
                        onClick={() => void gerarEtiquetaGratis()}
                      >
                        {emitindoEtiqueta ? 'Emitindo etiqueta…' : 'Gerar etiqueta grátis dos Correios'}
                      </button>
                    ) : (
                    <PainelPagamento
                      // Trocar PAC/SEDEX muda o valor: a chave descarta um Pix aberto para o valor anterior.
                      key={`${envio.protocolo}-${freteDoEnvio.modalidade}-${freteDoEnvio.totalCents}`}
                      valorCents={freteDoEnvio.totalCents}
                      saldoDisponivel={me?.balance ?? 0}
                      pagarComSaldo={async () => {
                        const res = await pagarFreteComSaldo(envio.protocolo)
                        if (!res.ok) throw new Error(res.error)
                      }}
                      iniciarPix={async () => {
                        const res = await iniciarPixFrete(envio.protocolo)
                        if (!res.ok) throw new Error(res.error)
                        return res.data ?? null
                      }}
                      iniciarCartao={async () => {
                        const res = await iniciarCartaoFrete(envio.protocolo)
                        if (!res.ok) throw new Error(res.error)
                        return res.data ?? null
                      }}
                      // Pago, o servidor já emitiu a etiqueta (saldo) ou emite ao conciliar (Pix e
                      // cartão): reler o estado é o que faz a tela trocar para "Imprimir etiqueta".
                      aoConcluir={() => void refresh()}
                    />
                    )}
                  </>
                ) : null}

                <button type="button" className="link-btn" onClick={() => setWizard((w) => ({ ...w, passo: 3 }))}>
                  ‹ Voltar para o plano de custódia
                </button>
              </>
            )}
          </div>
        ))}

      {/* ============================ PASSO 5 ============================ */}
      {wizard.passo === 5 &&
        (!envio ? (
          <div className="empty">Protocolo não encontrado.</div>
        ) : (
          <div className="panel passo-estreito">
            <h3>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
              </svg>
              Acompanhamento — {envio.protocolo}
            </h3>

            <Timeline envio={envio} />

            <RastreioCorreios protocolo={envio.protocolo} />

            {envio.etapaAtual === 'Recibo emitido' ? (
              <>
                <div className="summary-box passo-resumo">
                  <div className="sr">
                    <span className="k">Moedas geradas</span>
                    <span className="v">{envio.codigosAtivosGerados.join(', ')}</span>
                  </div>
                  {(() => {
                    const plano = (state.planosCustodia ?? []).find(
                      (p) => p.protocoloEnvio === envio.protocolo && p.status !== 'cancelado',
                    )
                    const custodia = custodiaDoEnvio(envio, plano, taxas)
                    return (
                      <div className="sr">
                        <span className="k">{custodia.rotulo}</span>
                        {/* O texto dizia "Taxa de custódia anual (nova faixa)" e
                            mostrava a cobrança única do mecanismo antigo — rótulo,
                            periodicidade e valor, os três de um modelo que a D-3
                            aposentou. Além disso, usava o campo do formulário do
                            passo 1 (que volta a '1' ao recarregar a página),
                            mostrando R$ 2,00 a quem recarregava. Agora deriva do
                            protocolo congelado e do plano contratado. */}
                        <span className="v">
                          {brl(custodia.valorCents)} / {custodia.periodo}
                        </span>
                      </div>
                    )
                  })()}
                </div>
                <div className="passo-acoes">
                  <Link className="btn btn-outline" href="/recibos">
                    Ver meus recibos
                  </Link>
                  <button type="button" className="btn btn-gold" onClick={novoEnvio}>
                    Novo envio
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="note">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 8v5M12 16.5v.5" />
                  </svg>
                  Cada etapa avança conforme a equipe de custódia confirma o recebimento e
                  conclui a análise física na bancada. Você acompanha por aqui.
                </div>

                {/* O botão existia só depois do recibo emitido, então quem
                    estava esperando a análise não tinha saída nenhuma desta
                    tela. Esperar a bancada não impede mandar outra moeda. */}
                <button type="button" className="btn btn-gold btn-link-cheio" onClick={novoEnvio}>
                  Fazer outro envio
                </button>
                <p className="campo-dica centro">
                  Este envio continua em andamento — acompanhe por ele no bloco abaixo, em
                  &ldquo;Acompanhamento de todos os seus envios&rdquo;.
                </p>
              </>
            )}
          </div>
        ))}

      {/* ============================ HISTÓRICO DE ENVIOS ============================ */}
      <HistoricoEnvios
        envios={state.envios.filter((e) => e.userEmail === session)}
        rastreios={todosRastreios}
        onContinuarEnvio={handleContinuarEnvio}
        acaoDoEnvio={(e) => <CancelarEnvio envio={e} />}
      />
    </>
  )
}
