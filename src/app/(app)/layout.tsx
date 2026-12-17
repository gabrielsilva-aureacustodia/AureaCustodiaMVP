/**
 * Casco da aplicação autenticada — port de aurea-mvp-teste.html, linhas 656-733
 * (a <div class="app"> com sidebar, topbar e os onze contêineres de view).
 *
 * A REGRA DE ARQUITETURA DO ORIGINAL, AGORA DE GRAÇA
 * --------------------------------------------------
 * O MVP nunca redesenhava o casco ao navegar. `render()` (linha 1160) só
 * trocava o `display` dos onze <div id="view*"> e chamava o renderizador da tela
 * escolhida; sidebar e topbar ficavam intocadas no DOM. Era uma disciplina que
 * alguém tinha de manter à mão.
 *
 * Aqui isso deixa de ser disciplina e vira estrutura: no App Router, um layout
 * permanece montado enquanto a navegação acontece dentro do seu segmento. A
 * sidebar, a topbar e — o que mais importa — o AppProvider com o estado e o
 * ciclo de sincronização de 10s sobrevivem à troca de página. Só {children}
 * muda. Os onze contêineres escondidos deixaram de existir porque o roteador faz
 * exatamente o papel deles.
 *
 * SERVER COMPONENT DE PROPÓSITO
 * -----------------------------
 * A sessão é conferida no servidor, antes de qualquer HTML sair. Um guarda no
 * cliente (useEffect que redireciona) entregaria o casco montado ao visitante
 * não autenticado por um instante — e, pior, entregaria o estado junto.
 *
 * E o estado é buscado AQUI, não no cliente: a primeira pintura já chega com
 * saldo, nome e inventário. Buscar depois da hidratação daria a piscada de tela
 * vazia que o monolito não tinha (ele carregava o estado antes de mostrar o app).
 */

import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'

import { BotaoAtendimento } from '@/components/atendimento/BotaoAtendimento'
import { AppProvider } from '@/components/providers/AppProvider'
import { RegistroDeUso } from '@/components/providers/RegistroDeUso'
import { TutorialProvider } from '@/components/tutorial/TutorialProvider'
import { Sidebar, SidebarProvider } from '@/components/shell/Sidebar'
import { Topbar } from '@/components/shell/Topbar'
import { ModalHost } from '@/components/ui/Modal'
import { podeAbrirPainelAdmin } from '@/server/admin/acesso'
import { carregarConfiguracaoDoSite, configDoCliente } from '@/server/config/carregar'
import { documentosPendentesDeAceite } from '@/server/config/documentos'
import { carregarFeatures } from '@/server/config/features'
import { cssDasFeatures } from '@/domain/admin/features'
import { barrarContaDesativada, SAIDA_DA_CONTA_DESATIVADA } from '@/server/auth/conta-desativada'
import { getSessionEmail } from '@/server/session'
import { visaoDoUsuario } from '@/server/estado-do-usuario'
import { ajustesDeSaldoDaConta } from '@/server/extrato-ajustes'
import { getState } from '@/server/state'

export default async function AppLayout({
  children,
}: {
  children: ReactNode
}): Promise<ReactNode> {
  const session = await getSessionEmail()
  if (!session) redirect('/entrar')

  const state = await getState()

  // Cookie assinado apontando para um usuário que não está mais no estado (banco
  // recriado, seed trocado). Sem esta checagem, `me` seria undefined e a topbar
  // quebraria em me.name — um erro de tela cheia onde o certo é pedir login.
  if (!state.users[session]) redirect('/entrar')

  // Conta desativada pelo painel sai pela rota que apaga a sessão: Server Component não apaga cookie,
  // e mandar direto para /entrar faria laço com o redirecionamento de /entrar para /inicio.
  if (await barrarContaDesativada(session)) redirect(SAIDA_DA_CONTA_DESATIVADA)

  // Desde a C1 a pergunta é "esta conta é membro do painel?" — pelos papéis do
  // banco, caindo na lista do ambiente se o banco falhar. Uma consulta de uma linha.
  const admin = await podeAbrirPainelAdmin(session)

  // Taxas, catálogo e limites vigentes (C3) e o que a conta ainda não aceitou na versão
  // vigente dos documentos. Os dois voltam a ser lidos a cada ciclo por /api/state.
  const config = await carregarConfiguracaoDoSite()
  const aceitesPendentes = await documentosPendentesDeAceite(session, config)
  // Os ajustes de saldo com a data do livro-razão, para o extrato não juntá-los numa linha só (17/12/2026).
  const ajustesDoLivro = await ajustesDeSaldoDaConta(session)
  // Interruptores da superadmin (/admin/features): animações e botões flutuantes. Falha de leitura = padrão do código.
  const cssDeFeatures = cssDasFeatures(await carregarFeatures())

  return (
    // `admin` é decidido aqui, no servidor, e só liga o item "Administração" do
    // menu. O painel e as rotas de API conferem de novo — o menu é conveniência,
    // não barreira.
    <AppProvider initialState={visaoDoUsuario(state, session, ajustesDoLivro)} session={session} admin={admin} config={configDoCliente(config)} aceitesPendentes={aceitesPendentes}>
      <style>{cssDeFeatures}</style>
      {/* Tutorial guiado: tour da primeira visita, dicas por página e o exemplo de custódia do tour. */}
      <TutorialProvider>
      {/* 1024px = o `lg` em que a área do cliente volta a ter coluna lateral (ver SidebarProvider). */}
      <SidebarProvider desktopMinPx={1024}>
        {/* .app é display:none sem .active — a classe não é decorativa. `.app-cliente`
            (25/10/2026) separa o casco do cliente do casco do painel administrativo, que usa as
            mesmas classes: o redesenho da plataforma mora atrás dela e não mexe no /admin. */}
        <a href="#conteudo-principal" className="skip-link">
          Pular para o conteúdo
        </a>
        <div className="app active app-cliente">
          <Sidebar />
          <main id="conteudo-principal" tabIndex={-1} className="main">
            <Topbar />
            {children}
          </main>
        </div>
        {/* Irmã de .app, como o #modalBg do original (linha 735). Fica dentro do
            AppProvider para que o conteúdo das modais enxergue state, session e
            run() — ver a nota no topo de components/ui/Modal.tsx. */}
        <ModalHost />
        {/* Atendimento: botão flutuante em toda tela logada do cliente. */}
        <BotaoAtendimento />
      </SidebarProvider>
      </TutorialProvider>
      {/* Registro de uso da plataforma (frente C): anota páginas abertas e manda em
          lote. Não desenha nada e nunca interrompe a navegação. */}
      <RegistroDeUso />
    </AppProvider>
  )
}
