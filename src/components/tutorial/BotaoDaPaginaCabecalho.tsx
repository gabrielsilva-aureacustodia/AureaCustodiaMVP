'use client'

/**
 * "Ver tutorial desta página" na barra do topo, no celular (até 560 px). Decisão do Gabriel (17/12/2026): a pílula
 * flutuante cobria o texto dos cartões de Recibos e de Moedas ao rolar, então no celular ela vai para o cabeçalho, ao
 * lado do sino. No computador e no tablet o botão continua no canto (TutorialProvider), e o CSS escolhe qual aparece.
 *
 * Mesmo critério e mesma ação do botão do canto: o provider diz se ele existe (`botaoVisivel`) e o que faz
 * (`abrirDaPagina`). Por isso este componente não repete a regra de visibilidade.
 */

import type { ReactNode } from 'react'

import { useTutorial } from '@/components/tutorial/contexto'

export function BotaoDaPaginaCabecalho(): ReactNode {
  const { botaoVisivel, abrirDaPagina } = useTutorial()
  if (!botaoVisivel) return null
  return (
    <button
      type="button"
      className="tutorial-link tutorial-link-cabecalho"
      data-tutorial-ui
      aria-label="Ver tutorial desta página"
      onClick={abrirDaPagina}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 17v.5" />
      </svg>
      <span className="tutorial-link-texto">Ver tutorial desta página</span>
    </button>
  )
}
