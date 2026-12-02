/**
 * A navegação do painel administrativo — declarada UMA vez, completa, com a
 * permissão de cada item (plano do Admin, seção 1.4).
 *
 * POR QUE A LISTA NASCE COM OS ITENS DAS TRÊS SUB-BRANCHES. CS e Usuários chegam na
 * C2; Bancada, Moedas, Logística e Configuração, na C3. Se cada etapa acrescentasse o
 * próprio item aqui, as duas editariam o mesmo array — o conflito de merge mais
 * provável da frente. Declarado de uma vez, C2 e C3 só criam as páginas.
 *
 * MENU É CONVENIÊNCIA. Um item escondido não protege nada: a página confere a
 * permissão no servidor e a Server Action confere de novo. Esta lista decide só o que
 * aparece.
 *
 * TRÊS GRUPOS POR TAREFA, E NÃO POR ORIGEM (25/10/2026, polimento do painel). Até aqui o
 * menu seguia as etapas em que cada tela nasceu (Central de Resultados, Atendimento,
 * Operação, Sistema), e Saques — a fila de dinheiro de cliente parado — morava entre
 * relatórios. Agora: "Operação do dia" (o que alguém da equipe resolve hoje: saques,
 * bancada, logística, atendimento, contas, acervo), "Gestão" (números para decidir) e
 * "Configuração" (o que muda o site inteiro). É o desenho dos painéis de finanças e
 * marketplace estudados em docs/polimento/admin/BENCHMARK.md. Rótulos únicos: o item de
 * menu e o título do grupo nunca têm o mesmo nome.
 *
 * Sem 'use client' de propósito: não há hook aqui, só dados. O menu (cliente) e o
 * painel inicial (servidor) leem a mesma lista, e o título da topbar sai dela também.
 */

import type { ReactNode } from 'react'

import type { ChavePermissao } from '@/domain/admin/permissoes'

export interface ItemNav {
  href: string
  /** Texto do menu. */
  rotulo: string
  /** Título grande da topbar. */
  titulo: string
  /** Subtítulo da topbar, e a descrição do atalho no painel inicial. */
  subtitulo: string
  /** Título da topbar dentro de uma ficha da lista (`/admin/usuarios/[email]`): "Ficha do cliente". */
  tituloDoRegistro?: string
  /** Basta UMA destas. Lista vazia = qualquer membro do painel. */
  permissoes: readonly ChavePermissao[]
  icone: ReactNode
}

export interface GrupoNav {
  rotulo: string | null
  itens: readonly ItemNav[]
}

export const INICIO_ADMIN: ItemNav = {
  href: '/admin',
  rotulo: 'Central de trabalho',
  titulo: 'Central de trabalho',
  subtitulo: 'O que pede ação agora, os números do mês e o atalho para cada área.',
  permissoes: [],
  icone: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
}

export const GRUPOS_NAV: readonly GrupoNav[] = [
  { rotulo: null, itens: [INICIO_ADMIN] },
  {
    rotulo: 'Operação do dia',
    itens: [
      {
        href: '/admin/saques',
        rotulo: 'Saques',
        titulo: 'Saques',
        subtitulo: 'Pedidos de saque dos clientes: aprovar e enviar o Pix, pagar por fora ou recusar com estorno.',
        permissoes: ['saques.ver'],
        icone: <path d="M12 3v12M7 10l5 5 5-5M4 20h16" />,
      },
      {
        href: '/admin/bancada',
        rotulo: 'Bancada',
        titulo: 'Bancada de análise',
        subtitulo: 'Análise física no navegador, na mesma corrente de hashes da estação.',
        permissoes: ['bancada.ver'],
        icone: (
          <>
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-5-5" />
          </>
        ),
      },
      {
        href: '/admin/logistica',
        rotulo: 'Logística',
        titulo: 'Logística',
        subtitulo: 'Envios e retiradas de todas as contas, com rastreio e etiquetas.',
        permissoes: ['logistica.ver'],
        icone: (
          <>
            <path d="M3 6h11v9H3zM14 9h4l3 3v3h-7" />
            <circle cx="7" cy="17" r="2" />
            <circle cx="17" cy="17" r="2" />
          </>
        ),
      },
      {
        href: '/admin/cs',
        rotulo: 'Atendimento',
        titulo: 'Atendimento',
        subtitulo: 'Conversas de WhatsApp com a ficha do cliente ao lado.',
        permissoes: ['cs.ver'],
        icone: <path d="M4 5h16v11H9l-5 4z" />,
      },
      {
        href: '/admin/casos',
        rotulo: 'Casos',
        titulo: 'Casos de atendimento',
        subtitulo: 'Dúvidas, pedidos, reclamações e erros que os clientes mandam pela plataforma, com a conversa e o estado de cada um.',
        permissoes: ['cs.ver'],
        icone: (
          <>
            <path d="M5 4h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-4 4v-4H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" />
            <path d="M8 9h8M8 12h5" />
          </>
        ),
      },
      {
        href: '/admin/usuarios',
        rotulo: 'Usuários',
        titulo: 'Usuários',
        subtitulo: 'Lista e ficha completa de cada conta.',
        tituloDoRegistro: 'Ficha do cliente',
        permissoes: ['usuarios.ver'],
        icone: (
          <>
            <circle cx="9" cy="8" r="4" />
            <path d="M2 21c1-4 4-6 7-6s6 2 7 6M17 4a3.5 3.5 0 010 7M22 20c-.5-2.6-2-4.2-4-4.8" />
          </>
        ),
      },
      {
        href: '/admin/moedas',
        rotulo: 'Auditoria de moedas',
        titulo: 'Auditoria de moedas',
        subtitulo: 'Todo o acervo, com recibo, hash, caixa e verificação da corrente.',
        tituloDoRegistro: 'Ficha da moeda',
        permissoes: ['bancada.auditoria'],
        icone: (
          <path d="M12 4c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5" />
        ),
      },
    ],
  },
  {
    rotulo: 'Gestão',
    itens: [
      {
        href: '/admin/resultados/financeiro',
        rotulo: 'Financeiro',
        titulo: 'Financeiro',
        subtitulo: 'DRE do período, receita por linha e o fluxo mês a mês.',
        permissoes: ['resultados.ver'],
        icone: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
      },
      {
        href: '/admin/resultados/controle',
        rotulo: 'Controle financeiro',
        titulo: 'Controle financeiro',
        subtitulo: 'Todos os custos, taxas, impostos e receitas — e os lançamentos recorrentes da empresa.',
        permissoes: ['resultados.ver'],
        icone: <path d="M3 5h18M3 12h18M3 19h18M7 3v4M17 10v4M11 17v4" />,
      },
      {
        href: '/admin/resultados/contabil',
        rotulo: 'Contábil',
        titulo: 'Contábil',
        subtitulo: 'Plano de contas, lançamentos manuais, alíquotas e exportações.',
        permissoes: ['resultados.ver'],
        icone: <path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11" />,
      },
      {
        href: '/admin/resultados/fiscal',
        rotulo: 'Notas fiscais',
        titulo: 'Notas fiscais (NFS-e)',
        subtitulo: 'Uma nota por comissão de cada lado e por custódia paga, emitida na Sefin Nacional.',
        permissoes: ['resultados.ver'],
        icone: <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7" />,
      },
      {
        href: '/admin/resultados/kpis',
        rotulo: 'Indicadores',
        titulo: 'Indicadores do negócio',
        subtitulo: 'Mercado, acervo, envios, faturas e fila de ofertas, em números.',
        permissoes: ['resultados.ver'],
        icone: <path d="M3 17l5-6 4 4 6-8 3 4" />,
      },
      {
        href: '/admin/resultados/uso',
        rotulo: 'Uso e auditoria',
        titulo: 'Uso da plataforma',
        subtitulo: 'Páginas mais abertas, jornadas, horário de pico e a trilha de auditoria.',
        permissoes: ['resultados.ver', 'admin.auditoria'],
        icone: <path d="M3 12h4l3 8 4-16 3 8h4" />,
      },
    ],
  },
  {
    rotulo: 'Configuração',
    itens: [
      {
        href: '/admin/configuracao',
        rotulo: 'Configuração do site',
        titulo: 'Configuração do site',
        subtitulo: 'Taxas, catálogo de moedas, parâmetros operacionais e integrações.',
        permissoes: ['config.ver'],
        icone: <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4" />,
      },
      {
        href: '/admin/notificacoes',
        rotulo: 'Notificações',
        titulo: 'Notificações',
        subtitulo: 'As mensagens que o cliente recebe por e-mail e no sino do app: texto, gatilho, interruptores e campanhas.',
        permissoes: ['notificacoes.ver'],
        icone: <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9zM10 20a2 2 0 0 0 4 0" />,
      },
      {
        href: '/admin/features',
        rotulo: 'Features',
        titulo: 'Features',
        subtitulo: 'Interruptores do site: negociação sem confirmação, animações e botões flutuantes. Só da superadmin.',
        // `admin.papeis` só o papel dev tem; a página e a ação conferem o papel `dev` de novo.
        permissoes: ['admin.papeis'],
        icone: <path d="M3 8a4 4 0 0 1 4-4h10a4 4 0 0 1 0 8H7a4 4 0 0 1-4-4zm14 0h.01M3 16a4 4 0 0 1 4-4h10a4 4 0 0 1 0 8H7a4 4 0 0 1-4-4zm4 0h.01" />,
      },
      {
        href: '/admin/equipe',
        rotulo: 'Equipe e papéis',
        titulo: 'Equipe e papéis',
        subtitulo: 'Quem acessa o painel e o que cada papel pode fazer.',
        permissoes: ['admin.membros', 'admin.papeis'],
        icone: <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" />,
      },
    ],
  },
]

export const TODOS_ITENS: readonly ItemNav[] = GRUPOS_NAV.flatMap((g) => g.itens)

/**
 * O item que responde por uma rota: o de `href` mais longo que é prefixo dela.
 * `/admin/resultados/kpis` casa com o próprio item, não com `/admin`; uma ficha futura
 * (`/admin/usuarios/[email]`) herda o título da lista.
 */
export function itemDaRota(pathname: string): ItemNav {
  let melhor = INICIO_ADMIN
  for (const item of TODOS_ITENS) {
    const casa = pathname === item.href || pathname.startsWith(`${item.href}/`)
    if (casa && item.href.length > melhor.href.length) melhor = item
  }
  return melhor
}

/**
 * O título do documento (aba do navegador, histórico, leitor de tela) de uma página do painel: o mesmo `titulo`
 * da topbar, tirado da lista acima. Até 30/10/2026 as 17 telas tinham o mesmo `<title>`, e quem abria várias
 * abas ou ouvia o título da página não distinguia uma da outra (WCAG 2.4.2). O layout põe o sufixo
 * "— Painel Real Olímpico" (`title.template`); a página só passa o nome.
 */
export function tituloDaPagina(href: string): string {
  return (href === INICIO_ADMIN.href ? INICIO_ADMIN : TODOS_ITENS.find((i) => i.href === href))?.titulo ?? INICIO_ADMIN.titulo
}

export function permiteItem(item: ItemNav, permissoes: readonly string[]): boolean {
  return item.permissoes.length === 0 || item.permissoes.some((p) => permissoes.includes(p))
}
