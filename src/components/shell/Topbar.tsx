'use client'

/**
 * Barra superior — port de aurea-mvp-teste.html, linhas 699-720, mais a função
 * updateHeader (1153-1158) e os onze `pageTitle.innerHTML = ...` espalhados
 * pelos renderizadores de tela.
 *
 * O TÍTULO DA PÁGINA VEM DA ROTA, E ISSO É DE PROPÓSITO
 * ----------------------------------------------------
 * No monolito cada render<Tela>() começava escrevendo o próprio título dentro
 * de #pageTitle. Fazer o mesmo aqui exigiria que toda página empurrasse texto
 * para dentro de um componente do casco — um portal, ou um contexto que a
 * página escreve e a topbar lê — e, pior, o título só apareceria DEPOIS da
 * hidratação da página.
 *
 * Como os onze títulos do original são constantes (as duas únicas partes
 * variáveis são o primeiro nome do usuário em 'Início' e em 'Minha conta', que
 * a topbar já tem em mãos), derivá-los do pathname é fiel ao caractere, chega
 * pronto no HTML do servidor e não obriga nenhuma outra tela a saber que a
 * topbar existe.
 *
 * updateHeader() sumiu: nome, saldo e iniciais são lidos de `me`, e o React
 * redesenha quando o ciclo de sincronização traz um estado novo.
 */

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import type { ReactNode } from 'react'

import { initials } from '@/domain/codes'
import { brl } from '@/domain/money'
import { resumoDaConta } from '@/domain/statement'
import type { User } from '@/domain/types'
import { useApp } from '@/components/providers/AppProvider'
import { useTheme } from '@/components/providers/ThemeProvider'
import { SinoDeNotificacoes } from '@/components/shell/SinoDeNotificacoes'
import { BotaoDaPaginaCabecalho } from '@/components/tutorial/BotaoDaPaginaCabecalho'
import { useLogout, useSidebar } from '@/components/shell/Sidebar'
import { aceitarTermosVigentes } from '@/server/actions/legal'

interface Titulo {
  h1: string
  p: string
}

/**
 * Os títulos, copiados um a um dos `pageTitle.innerHTML` do monolito. Nenhum
 * texto foi reescrito — nem a pontuação.
 *
 * A ordem das comparações importa nos dois casos de rota aninhada: '/recibos/
 * <id>' e as abas de '/graficos' precisam ser testadas antes da rota-raiz
 * correspondente.
 */
function tituloDaRota(pathname: string, me: User): Titulo {
  // 'Olá, Rogério' — o original usava u.name.split(' ')[0] (linhas 1193 e 2586).
  const primeiroNome = me.name.split(' ')[0]

  if (pathname === '/inicio') {
    return {
      h1: 'Painel Real Olímpico',
      p: `Olá, ${primeiroNome} — seu acervo em custódia e o mercado do dia.`,
    }
  }
  if (pathname === '/mercado/comparacoes') {
    return {
      h1: 'Comparação de referência',
      p: 'Acompanhe o Real Olímpico ao lado de ativos digitais conhecidos.',
    }
  }
  if (pathname === '/mercado') {
    return {
      h1: 'Mercado',
      p: 'Ofertas em aberto, cotações e gráficos do Real Olímpico.',
    }
  }
  if (pathname === '/compras') {
    return {
      h1: 'Compras',
      p: 'Veja as ofertas de venda e de compra ativas, ou publique a sua.',
    }
  }
  if (pathname === '/vender') {
    return {
      h1: 'Vendas',
      p: 'Selecione uma ou mais moedas em custódia e publique seu anúncio com transparência.',
    }
  }
  if (pathname === '/envios') {
    return {
      h1: 'Enviar moeda para custódia',
      p: 'Cadastre sua moeda para análise e receba um protocolo de envio com segurança.',
    }
  }
  // Certificado de uma moeda (3.1) antes da grade de recibos (1.4).
  if (pathname.startsWith('/recibos/')) {
    return {
      h1: 'Recibo de Custódia',
      // Era "...vinculado ao banco de dados fictício" (texto do MVP). Nada no sistema é simulado desde 25/10/2026.
      p: 'Comprovante da guarda física da sua moeda, emitido no seu nome.',
    }
  }
  if (pathname === '/recibos/auditoria') {
    return {
      h1: 'Auditoria de estoque custodiado',
      p: 'Moedas físicas recebidas, conferidas e vinculadas aos recibos digitais.',
    }
  }
  if (pathname === '/atendimento') {
    return {
      h1: 'Atendimento',
      p: 'Seus pedidos à equipe do Real Olímpico e as respostas.',
    }
  }
  if (pathname === '/recibos') {
    return {
      h1: 'Recibos',
      p: 'Recibos digitais de validação e recebimento de custódia.',
    }
  }
  if (pathname === '/retirada' || pathname.startsWith('/retirada')) {
    return {
      h1: 'Retiradas físicas',
      p: 'Acompanhe a saída e expedição física de moedas da custódia.',
    }
  }
  if (pathname === '/conta/extrato') {
    return {
      h1: 'Extrato da conta',
      p: 'Tudo o que você movimentou nesta conta desde o primeiro acesso.',
    }
  }
  if (pathname === '/conta/custodia') {
    return {
      h1: 'Minha custódia',
      p: 'Seu plano, o que já foi pago e a próxima cobrança da guarda.',
    }
  }
  if (pathname === '/conta/faturas') {
    return {
      h1: 'Faturas e plano de custódia',
      p: 'Cobranças da guarda das suas moedas e formas de pagamento.',
    }
  }
  if (pathname === '/conta/notas') {
    return {
      h1: 'Notas fiscais',
      p: 'As notas fiscais de serviço emitidas em seu nome, com o XML e o PDF para baixar.',
    }
  }
  if (pathname === '/conta/configuracoes') {
    return {
      h1: 'Configurações e segurança',
      p: 'Gerencie seus dados, acesso e preferências com segurança.',
    }
  }
  if (pathname === '/conta') {
    return { h1: 'Minha conta', p: `Olá, ${primeiroNome}` }
  }
  // Tela nova (M4/M7), sem equivalente no monolito — texto próprio.
  if (pathname === '/relatorios') {
    return {
      h1: 'Relatórios e contabilidade',
      p: 'DRE, livro-razão, trilha de auditoria e exportação para planilha.',
    }
  }

  // Rota desconhecida: cai no painel, que é o destino de `go('home')` do
  // original. Melhor um título honesto do que um cabeçalho vazio.
  return {
    h1: 'Painel Real Olímpico',
    p: `Olá, ${primeiroNome} — seu acervo em custódia e o mercado do dia.`,
  }
}

/** Nome de cada documento na faixa de versão nova (C3). */
const NOME_DOCUMENTO_NA_FAIXA: Record<string, string> = {
  termos_de_uso: 'Termos de Uso',
  politica_privacidade: 'Política de Privacidade',
  tabela_de_taxas: 'Tabela de Taxas',
}

export function Topbar(): ReactNode {
  const { me, aceitesPendentes, state, session } = useApp()
  // O saldo do topo é o DISPONÍVEL (`me.balance`) — o mesmo número do extrato. O dinheiro em reserva (oferta de
  // compra pré-paga, saque a caminho do banco) vem da mesma função do extrato e só aparece quando existe (frente F).
  const reserva = resumoDaConta(state, session)
  const { dark, toggle } = useTheme()
  const { open, toggle: alternarGaveta } = useSidebar()
  const pathname = usePathname()
  const sair = useLogout()

  const [dispensado, setDispensado] = useState(false)
  const [aceitando, setAceitando] = useState(false)
  const [aceitoAgora, setAceitoAgora] = useState(false)

  // Desde a C3, com banco, a faixa aparece quando falta aceite da versão VIGENTE de algum
  // documento — inclusive a versão nova que o painel publica ao mudar taxa ou prazo. Sem banco
  // (`aceitesPendentes === null`), vale a regra anterior, pela preferência da conta.
  const precisaAceite =
    !aceitoAgora &&
    !dispensado &&
    (aceitesPendentes !== null
      ? aceitesPendentes.length > 0
      : !me.settings?.legalAcceptance || me.settings.legalAcceptance.termsVersion !== '1.0')

  const titulo = tituloDaRota(pathname, me)

  return (
    <header className="topbar-container">
      {precisaAceite && (
        <aside className="topbar-alert-banner" role="status">
          <span>
            {aceitesPendentes === null ? (
              <>
                Atualizamos nossos <strong>Termos de Uso e Condições Operacionais (v1.0 oficial)</strong>.{' '}
              </>
            ) : (
              <>
                Há versão nova de: <strong>{aceitesPendentes.map((c) => NOME_DOCUMENTO_NA_FAIXA[c] ?? c).join(', ')}</strong>.{' '}
              </>
            )}
            <Link href="/termos">Ler termos</Link> • <Link href="/taxas">Tabela de Taxas</Link>
          </span>
          <div className="topbar-alert-actions">
            <button
              type="button"
              className="btn btn-outline topbar-alert-btn"
              disabled={aceitando}
              onClick={async () => {
                setAceitando(true)
                try {
                  const res = await aceitarTermosVigentes()
                  if (res.ok) {
                    setAceitoAgora(true)
                  }
                } finally {
                  setAceitando(false)
                }
              }}
            >
              {aceitando ? 'Registrando…' : 'Aceitar termos'}
            </button>
            <button
              type="button"
              className="btn btn-outline topbar-alert-btn"
              onClick={() => setDispensado(true)}
              aria-label="Lembrar depois"
            >
              Lembrar depois
            </button>
          </div>
        </aside>
      )}

      <div className="topbar">
        <div className="tb-left">
          {/* 44x44 fixos (shell.css) — é o alvo de toque mínimo, não uma medida
              escolhida por estética. Some acima de 1080px, quando a sidebar volta
              a ser coluna fixa. */}
          <button
            className="menu-btn"
            type="button"
            onClick={alternarGaveta}
            aria-label="Abrir menu"
            aria-expanded={open}
            aria-controls="sidebar"
          >
            <svg viewBox="0 0 24 24">
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            </svg>
          </button>

          <div className="page-title">
            <h1 className="serif">{titulo.h1}</h1>
            <p>{titulo.p}</p>
          </div>
        </div>

        <div className="top-right">
          {/* Só aparece no celular (CSS), onde a pílula do canto cobria o conteúdo. */}
          <BotaoDaPaginaCabecalho />
          <SinoDeNotificacoes />
          <div className="user-chip">
            <div className="avatar" aria-hidden="true">
              {initials(me.name)}
            </div>
            <div>
              <div className="uname">{me.name}</div>
              {/* "Saldo" escrito (25/10/2026): o número dourado sozinho não dizia o que era. */}
              {/* Em /inicio o saldo já aparece na faixa de abertura; repetir no cabeçalho era o "saldo duplicado"
                  da análise de 17/12. Nessa rota a classe `ubal-na-inicio` esconde só este bloco (home.css); as
                  outras telas logadas continuam com o saldo no cabeçalho. */}
              <div className={pathname === '/inicio' ? 'ubal ubal-na-inicio' : 'ubal'}>
                <span className="ubal-lbl">Saldo</span> {brl(me.balance)}
              </div>
              {reserva.emReserva > 0 && (
                <div
                  className="ubal-reserva"
                  title="O saldo é o valor disponível. A reserva é dinheiro que já saiu dele e ainda está a caminho (oferta de compra pré-paga ou saque). O total é a soma dos dois."
                >
                  Em reserva {brl(reserva.emReserva)} · Total {brl(reserva.total)}
                </div>
              )}
            </div>
          </div>

          {/* Segundo interruptor de tema (o primeiro está na gaveta). Os dois leem
              o mesmo `dark`, então não há como saírem de sincronia — era isso que
              a função syncThemeSwitches do original resolvia na mão. Desde
              25/10/2026 é um <button role="switch">: antes era uma <div> com
              onClick, que o teclado não alcançava. */}
          <button type="button" className="theme-box" role="switch" aria-checked={dark} onClick={toggle}>
            <span>Modo escuro</span>
            <span className={dark ? 'switch on' : 'switch'} aria-hidden="true" />
          </button>

          <button type="button" className="logout" onClick={() => void sair()}>
            Sair da conta
          </button>
        </div>
      </div>
    </header>
  )
}
