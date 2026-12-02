/**
 * /admin/notificacoes — o catálogo de mensagens do Real Olímpico ao cliente (02/12/2026): e-mail e sino do app, com
 * o texto editável, o gatilho de cada uma, os interruptores e a campanha do cadastro incompleto.
 *
 * Server Component: confere `notificacoes.ver` ANTES de ler qualquer coisa (layout e página renderizam em
 * paralelo). Editar e testar pedem `notificacoes.editar`; disparar a campanha pede `notificacoes.enviar` — e cada
 * Server Action confere de novo, o botão escondido não protege nada.
 */

import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { SemPermissao } from '@/components/admin/Blocos'
import { tituloDaPagina } from '@/components/admin/navegacao'
import { PainelDeNotificacoes } from '@/components/admin/notificacoes/PainelDeNotificacoes'
import { temPermissao } from '@/domain/admin/permissoes'
import { membroDaPagina } from '@/server/admin/acesso'
import { carregarPainel } from '@/server/admin/notificacoes'
import { executorOuNulo } from '@/server/admin/portas'
import { enderecoDoSite } from '@/server/emails/modelos'
import { getState } from '@/server/state'

export const metadata: Metadata = { title: tituloDaPagina('/admin/notificacoes') }

export const dynamic = 'force-dynamic'

export default async function NotificacoesPage(): Promise<ReactNode> {
  const membro = await membroDaPagina()
  if (!temPermissao(membro, 'notificacoes.ver')) return <SemPermissao permissoes={['notificacoes.ver']} />

  const painel = await carregarPainel(executorOuNulo(), await getState())
  return (
    <div className="adm-pagina">
      <PainelDeNotificacoes
        painel={painel}
        site={enderecoDoSite()}
        podeEditar={temPermissao(membro, 'notificacoes.editar')}
        podeEnviar={temPermissao(membro, 'notificacoes.enviar')}
      />
    </div>
  )
}
