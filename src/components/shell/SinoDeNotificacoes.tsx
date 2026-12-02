'use client'

/**
 * O sino da barra de cima (02/12/2026): as mensagens do Real Olímpico para esta conta, as mesmas que saem por e-mail,
 * dentro do app. Lê e marca como lidas pelas Server Actions de `notificacoes.ts`, que usam SEMPRE a conta da sessão.
 *
 * Sem banco, ou sem a migration 060, a caixa vem vazia e o sino fica discreto em vez de quebrar a barra de toda página.
 * Atualiza ao abrir cada tela, a cada minuto com a aba visível e ao voltar para a aba — sem socket, porque o aviso
 * não é de segundo a segundo.
 */

import { useRouter, usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { carregarCaixaDeEntrada, marcarNotificacoesComoLidas, type CaixaDeEntrada } from '@/server/actions/notificacoes'

const VAZIA: CaixaDeEntrada = { naoLidas: 0, itens: [] }
const CADA_MINUTO = 60_000

function quando(ts: number): string {
  const min = Math.floor((Date.now() - ts) / 60_000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h} h`
  return new Date(ts).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
}

export function SinoDeNotificacoes(): ReactNode {
  const router = useRouter()
  const pathname = usePathname()
  const [caixa, setCaixa] = useState<CaixaDeEntrada>(VAZIA)
  const [aberto, setAberto] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)

  const atualizar = useCallback(async (): Promise<void> => {
    setCaixa(await carregarCaixaDeEntrada())
  }, [])

  useEffect(() => {
    void atualizar()
  }, [pathname, atualizar])

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void atualizar()
    }, CADA_MINUTO)
    const aoVoltar = (): void => {
      if (document.visibilityState === 'visible') void atualizar()
    }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  }, [atualizar])

  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent): void => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false)
    }
    const tecla = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setAberto(false)
    }
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', tecla)
    }
  }, [aberto])

  async function abrirItem(id: number, destino: string): Promise<void> {
    setAberto(false)
    setCaixa((c) => ({ naoLidas: Math.max(0, c.naoLidas - (c.itens.find((i) => i.id === id && !i.lida) ? 1 : 0)), itens: c.itens.map((i) => (i.id === id ? { ...i, lida: true } : i)) }))
    router.push(destino)
    setCaixa(await marcarNotificacoesComoLidas(id))
  }

  async function marcarTodas(): Promise<void> {
    setCaixa((c) => ({ naoLidas: 0, itens: c.itens.map((i) => ({ ...i, lida: true })) }))
    setCaixa(await marcarNotificacoesComoLidas())
  }

  return (
    <div className="sino" ref={raiz}>
      <button
        type="button"
        className="sino-btn"
        aria-label={caixa.naoLidas > 0 ? `Notificações: ${caixa.naoLidas} não lida${caixa.naoLidas === 1 ? '' : 's'}` : 'Notificações'}
        aria-expanded={aberto}
        aria-haspopup="true"
        onClick={() => setAberto((v) => !v)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9Z" />
          <path d="M10 19a2 2 0 0 0 4 0" />
        </svg>
        {caixa.naoLidas > 0 ? <span className="sino-n" aria-hidden="true">{caixa.naoLidas > 9 ? '9+' : caixa.naoLidas}</span> : null}
      </button>

      {aberto ? (
        <div className="sino-caixa" role="dialog" aria-label="Suas notificações">
          <div className="sino-cab">
            <b>Notificações</b>
            <button type="button" className="sino-todas" disabled={caixa.naoLidas === 0} onClick={() => void marcarTodas()}>
              Marcar todas como lidas
            </button>
          </div>
          {caixa.itens.length === 0 ? (
            <p className="sino-vazio">Nada por aqui ainda. Quando algo acontecer na sua conta, o aviso aparece neste lugar.</p>
          ) : (
            <ul className="sino-lista">
              {caixa.itens.map((i) => (
                <li key={i.id}>
                  <button type="button" className={`sino-item${i.lida ? '' : ' nova'}`} onClick={() => void abrirItem(i.id, i.destino)}>
                    <span className={`sino-ponto tom-${i.tom}`} aria-hidden="true" />
                    <span className="sino-texto">
                      <b>{i.titulo}</b>
                      <span>{i.resumo}</span>
                      <small>{quando(i.criadoEm)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}
