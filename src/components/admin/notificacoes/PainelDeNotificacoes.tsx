'use client'

/**
 * A tela de /admin/notificacoes (02/12/2026): a lista das mensagens do Real Olímpico à esquerda, o editor e a
 * pré-visualização à direita, a campanha do cadastro incompleto dentro do modelo dela e o histórico de envios.
 *
 * O que roda aqui é só apresentação. A pré-visualização usa `renderizar` do DOMÍNIO (puro, o mesmo código que monta o
 * e-mail de verdade), por isso o que a equipe vê é o que o cliente recebe — a moldura da marca é a mesma e não se
 * edita. Salvar, ligar/desligar, testar e disparar chamam Server Actions, que conferem a permissão por conta própria:
 * esconder o botão de quem não pode é cortesia, não segurança.
 *
 * Nenhum import de `@/server/*` além de TIPOS (apagados no build) e das Server Actions (que o Next transforma em
 * chamadas de rede).
 */

import { useMemo, useState, useTransition } from 'react'
import type { ReactNode } from 'react'

import { Selo } from '@/components/admin/Pecas'
import { useToast } from '@/components/ui/Toast'
import { DEFINICOES, definicaoDe } from '@/domain/notificacoes/definicoes'
import { canalAtivo, foiEditado, renderizar, textoVigente } from '@/domain/notificacoes/renderizar'
import {
  GRUPOS_DE_NOTIFICACAO,
  ROTULO_DO_TOM,
  TONS,
  type DefinicaoDeNotificacao,
  type RascunhoDoModelo,
  type TomDaNotificacao,
} from '@/domain/notificacoes/tipos'
import { LIMITES, validarRascunho } from '@/domain/notificacoes/validar'
import {
  alternarCanalDeNotificacao,
  dispararCampanhaDeCadastro,
  enviarTesteDeNotificacao,
  restaurarModeloDeNotificacao,
  salvarModeloDeNotificacao,
} from '@/server/actions/admin/notificacoes'
import type { PainelDeNotificacoes as DadosDoPainel } from '@/server/admin/notificacoes'
import type { LinhaDoHistorico } from '@/server/emails/notificacoes-repo'

const ROTULO_DA_ORIGEM: Record<DefinicaoDeNotificacao['origem'], string> = {
  fila: 'Sai por e-mail automático',
  direto: 'Sai na hora, sem fila',
  supabase: 'Enviado pelo Supabase',
  campanha: 'Disparo manual da equipe',
}

const ROTULO_DO_STATUS: Record<string, string> = {
  pendente: 'Na fila',
  enviado: 'Enviado',
  simulado: 'Simulado (sem chave do provedor)',
  expirado: 'Expirou na fila',
  desistido: 'Falhou',
  desligado: 'Desligada na época',
}

const LINK_DE_MARCADOR = 'https://realolimpico.com.br/__LINK_DO_SUPABASE__'

function dataCurta(ts: number): string {
  return new Date(ts).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
}

function rascunhoDe(def: DefinicaoDeNotificacao, dados: DadosDoPainel): RascunhoDoModelo {
  return textoVigente(def, dados.modelos[def.chave])
}

export function PainelDeNotificacoes({
  painel,
  site,
  podeEditar,
  podeEnviar,
}: {
  painel: DadosDoPainel
  site: string
  podeEditar: boolean
  podeEnviar: boolean
}): ReactNode {
  const avisar = useToast()
  const [dados, setDados] = useState<DadosDoPainel>(painel)
  const [aba, setAba] = useState<'mensagens' | 'historico'>('mensagens')
  const [chave, setChave] = useState<string>(DEFINICOES[0].chave)
  const def = definicaoDe(chave) ?? DEFINICOES[0]
  const [rascunho, setRascunho] = useState<RascunhoDoModelo>(() => rascunhoDe(def, painel))
  const [largura, setLargura] = useState<'desktop' | 'celular'>('desktop')
  const [pendente, iniciar] = useTransition()
  const [quantidade, setQuantidade] = useState<number>(Math.min(50, Math.max(1, painel.campanha.aAvisar)))

  const gravado = dados.modelos[def.chave]
  const editado = foiEditado(def, gravado)
  const salvoIgualAoTela = JSON.stringify(rascunhoDe(def, dados)) === JSON.stringify(rascunho)
  const erros = useMemo(() => validarRascunho(def, rascunho), [def, rascunho])
  const bloqueado = !podeEditar || !dados.comBanco

  const previa = useMemo(() => {
    try {
      return renderizar(def, rascunho, def.exemplo, site)
    } catch {
      return null
    }
  }, [def, rascunho, site])

  function abrir(nova: string): void {
    const d = definicaoDe(nova)
    if (!d) return
    setChave(nova)
    setRascunho(rascunhoDe(d, dados))
  }

  function mexer<K extends keyof RascunhoDoModelo>(campo: K, valor: RascunhoDoModelo[K]): void {
    setRascunho((r) => ({ ...r, [campo]: valor }))
  }

  function inserirCampo(campo: string): void {
    mexer('corpoMd', `${rascunho.corpoMd}{{${campo}}}`)
  }

  function salvar(): void {
    iniciar(async () => {
      const r = await salvarModeloDeNotificacao(def.chave, rascunho)
      avisar(r.ok ? (r.message ?? 'Salvo.') : (r.error ?? 'Não foi possível salvar.'))
      if (r.ok) {
        // O servidor guarda só a diferença do padrão; espelho aqui a mesma regra para a tela não precisar recarregar.
        setDados((d) => ({
          ...d,
          modelos: {
            ...d.modelos,
            [def.chave]: {
              ...(d.modelos[def.chave] ?? { chave: def.chave, ativoEmail: null, ativoApp: null, atualizadoEm: Date.now(), atualizadoPor: '' }),
              assunto: rascunho.assunto === def.padrao.assunto ? null : rascunho.assunto,
              preheader: rascunho.preheader === def.padrao.preheader ? null : rascunho.preheader,
              titulo: rascunho.titulo === def.padrao.titulo ? null : rascunho.titulo,
              corpoMd: rascunho.corpoMd === def.padrao.corpoMd ? null : rascunho.corpoMd,
              botaoRotulo: rascunho.botaoRotulo === def.padrao.botaoRotulo ? null : rascunho.botaoRotulo,
              botaoUrl: rascunho.botaoUrl === def.padrao.botaoUrl ? null : rascunho.botaoUrl,
              tom: rascunho.tom === def.tom ? null : rascunho.tom,
              atualizadoEm: Date.now(),
            },
          },
        }))
      }
    })
  }

  function restaurar(): void {
    iniciar(async () => {
      const r = await restaurarModeloDeNotificacao(def.chave)
      avisar(r.ok ? (r.message ?? 'Padrão restaurado.') : (r.error ?? 'Não foi possível restaurar.'))
      if (r.ok) {
        setDados((d) => {
          const atual = d.modelos[def.chave]
          if (!atual) return d
          return {
            ...d,
            modelos: { ...d.modelos, [def.chave]: { ...atual, assunto: null, preheader: null, titulo: null, corpoMd: null, botaoRotulo: null, botaoUrl: null, tom: null } },
          }
        })
        setRascunho(textoVigente(def, null))
      }
    })
  }

  function testar(): void {
    iniciar(async () => {
      const r = await enviarTesteDeNotificacao(def.chave, rascunho)
      avisar(r.ok ? (r.message ?? 'Teste enviado.') : (r.error ?? 'Não foi possível enviar o teste.'))
    })
  }

  function alternar(canal: 'email' | 'app', ligar: boolean): void {
    iniciar(async () => {
      const r = await alternarCanalDeNotificacao(def.chave, canal, ligar)
      avisar(r.ok ? (r.message ?? 'Salvo.') : (r.error ?? 'Não foi possível salvar.'))
      if (r.ok) {
        const novo = r.data?.ligado ?? ligar
        setDados((d) => ({
          ...d,
          modelos: {
            ...d.modelos,
            [def.chave]: {
              ...(d.modelos[def.chave] ?? { chave: def.chave, ativoEmail: null, ativoApp: null, assunto: null, preheader: null, titulo: null, corpoMd: null, botaoRotulo: null, botaoUrl: null, tom: null, atualizadoEm: Date.now(), atualizadoPor: '' }),
              ...(canal === 'email' ? { ativoEmail: novo } : { ativoApp: novo }),
            },
          },
        }))
      }
    })
  }

  function disparar(): void {
    iniciar(async () => {
      const r = await dispararCampanhaDeCadastro(quantidade)
      avisar(r.ok ? (r.message ?? 'Disparado.') : (r.error ?? 'Não foi possível disparar.'))
      if (r.ok && r.data) {
        const { enfileirados } = r.data
        setDados((d) => ({
          ...d,
          campanha: { ...d.campanha, jaAvisadas: d.campanha.jaAvisadas + enfileirados, aAvisar: Math.max(0, d.campanha.aAvisar - enfileirados) },
        }))
        setQuantidade((q) => Math.max(1, Math.min(q, dados.campanha.aAvisar - enfileirados)))
      }
    })
  }

  async function copiarHtmlDoSupabase(): Promise<void> {
    if (!previa) return
    try {
      const html = renderizar(def, rascunho, { ...def.exemplo, link: LINK_DE_MARCADOR }, site).html.split(LINK_DE_MARCADOR).join('{{ .ConfirmationURL }}')
      await navigator.clipboard.writeText(html)
      avisar('HTML copiado. Cole no modelo de e-mail do Supabase.')
    } catch {
      avisar('Não consegui copiar. Tente de novo.')
    }
  }

  const porTipo = dados.resumo.porTipo[def.chave] ?? {}
  const eCampanha = def.chave === 'cadastro_incompleto'
  const campanhaLigada = canalAtivo(def, gravado, 'email') || canalAtivo(def, gravado, 'app')

  return (
    <div>
      {!dados.comBanco ? (
        <div className="panel" role="status">
          <b>Edição indisponível neste ambiente.</b>
          <p className="adm-fraco" style={{ margin: '4px 0 0' }}>
            O catálogo aparece com os textos padrão, mas gravar edição, ligar e desligar e disparar pedem o banco com a migration 060 aplicada.
          </p>
        </div>
      ) : null}

      <div className="adm-notif-largura" role="tablist" aria-label="Seções de notificações" style={{ marginBottom: 12 }}>
        <button type="button" role="tab" aria-selected={aba === 'mensagens'} className={aba === 'mensagens' ? 'btn' : 'btn btn-outline'} style={{ minHeight: 44 }} onClick={() => setAba('mensagens')}>
          Mensagens
        </button>
        <button type="button" role="tab" aria-selected={aba === 'historico'} className={aba === 'historico' ? 'btn' : 'btn btn-outline'} style={{ minHeight: 44 }} onClick={() => setAba('historico')}>
          Histórico de envios
        </button>
      </div>

      {aba === 'historico' ? (
        <Historico linhas={dados.historico} />
      ) : (
        <div className="adm-notif">
          <nav className="panel adm-notif-lista" aria-label="Notificações">
            {GRUPOS_DE_NOTIFICACAO.map((g) => (
              <div key={g.grupo}>
                <div className="adm-notif-grupo" title={g.descricao}>{g.rotulo}</div>
                {DEFINICOES.filter((d) => d.grupo === g.grupo).map((d) => {
                  const g2 = dados.modelos[d.chave]
                  return (
                    <button key={d.chave} type="button" className={`adm-notif-item${d.chave === chave ? ' on' : ''}`} aria-current={d.chave === chave ? 'true' : undefined} onClick={() => abrir(d.chave)}>
                      <span className="adm-notif-nome">{d.rotulo}</span>
                      <span className="adm-notif-ind">
                        {d.canais.includes('email') ? <Selo tom={canalAtivo(d, g2, 'email') ? 'ok' : 'neutro'}>E-mail {canalAtivo(d, g2, 'email') ? 'ligado' : 'desligado'}</Selo> : null}
                        {d.canais.includes('app') ? <Selo tom={canalAtivo(d, g2, 'app') ? 'ok' : 'neutro'}>Sino {canalAtivo(d, g2, 'app') ? 'ligado' : 'desligado'}</Selo> : null}
                        {foiEditado(d, g2) ? <Selo tom="ouro">Editado</Selo> : null}
                      </span>
                    </button>
                  )
                })}
              </div>
            ))}
          </nav>

          <div className="adm-notif-editor">
            <div className="panel">
              <h2 style={{ marginTop: 0 }}>{def.rotulo}</h2>
              <p className="adm-fraco" style={{ margin: '4px 0' }}><b>Quando sai:</b> {def.gatilho}</p>
              <p className="adm-fraco" style={{ margin: '4px 0' }}>{ROTULO_DA_ORIGEM[def.origem]}{Object.keys(porTipo).length > 0 ? ` · ${Object.entries(porTipo).map(([s, n]) => `${n} ${(ROTULO_DO_STATUS[s] ?? s).toLowerCase()}`).join(', ')}` : ''}</p>

              <div className="adm-notif-canais">
                {(['email', 'app'] as const).filter((c) => def.canais.includes(c)).map((c) => {
                  const ligado = canalAtivo(def, gravado, c)
                  const nome = c === 'email' ? 'E-mail' : 'Sino do app'
                  return (
                    <div className="adm-notif-canal" key={c}>
                      <b>{nome}</b>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={ligado}
                        aria-label={`${nome}: ${ligado ? 'ligado' : 'desligado'}`}
                        className={ligado ? 'btn' : 'btn btn-outline'}
                        disabled={pendente || bloqueado || def.travada}
                        onClick={() => alternar(c, !ligado)}
                      >
                        {ligado ? 'Ligado' : 'Desligado'}
                      </button>
                      {def.travada ? <span className="adm-fraco">{def.motivoDaTrava ?? 'Não pode ser desligada.'}</span> : null}
                    </div>
                  )
                })}
              </div>

              {def.origem === 'supabase' ? (
                <p className="adm-fraco" role="note">
                  Quem envia este e-mail é o Supabase Auth. Editar aqui NÃO muda o que já está no ar: copie o HTML abaixo e cole no modelo do Supabase
                  (Authentication → Email Templates). O link entra no lugar de <code>{'{{ .ConfirmationURL }}'}</code>.
                </p>
              ) : null}
            </div>

            <div className="panel">
              <h3 style={{ marginTop: 0 }}>Texto da mensagem</h3>
              {erros.length > 0 ? (
                <ul className="adm-notif-erros" role="alert">
                  {erros.map((e) => <li key={e}>{e}</li>)}
                </ul>
              ) : null}

              <label className="field" style={{ display: 'block' }}>
                <span>Assunto do e-mail</span>
                <input className="tinput" value={rascunho.assunto} maxLength={LIMITES.assunto} disabled={bloqueado} onChange={(e) => mexer('assunto', e.target.value)} />
              </label>
              <label className="field" style={{ display: 'block' }}>
                <span>Pré-visualização na caixa de entrada</span>
                <input className="tinput" value={rascunho.preheader} maxLength={LIMITES.preheader} disabled={bloqueado} onChange={(e) => mexer('preheader', e.target.value)} />
              </label>
              <label className="field" style={{ display: 'block' }}>
                <span>Título (e-mail e sino)</span>
                <input className="tinput" value={rascunho.titulo} maxLength={LIMITES.titulo} disabled={bloqueado} onChange={(e) => mexer('titulo', e.target.value)} />
              </label>
              <label className="field" style={{ display: 'block' }}>
                <span>Tom</span>
                <select className="tinput" value={rascunho.tom} disabled={bloqueado} onChange={(e) => mexer('tom', e.target.value as TomDaNotificacao)}>
                  {TONS.map((t) => <option key={t} value={t}>{ROTULO_DO_TOM[t]}</option>)}
                </select>
              </label>

              <div className="adm-fraco" style={{ marginBottom: 4 }}>Campos que você pode usar (toque para inserir no fim do texto):</div>
              <div className="adm-notif-campos">
                {def.campos.map((c) => (
                  <button key={c.chave} type="button" className="adm-notif-chip" title={c.rotulo} disabled={bloqueado} onClick={() => inserirCampo(c.chave)}>
                    {`{{${c.chave}}}`}
                  </button>
                ))}
              </div>

              <label className="field" style={{ display: 'block' }}>
                <span>Texto (aceita **negrito**, *itálico*, listas com “-”, citação com “&gt;” e [link](/caminho))</span>
                <textarea className="tinput adm-notif-texto" value={rascunho.corpoMd} maxLength={LIMITES.corpoMd} disabled={bloqueado} onChange={(e) => mexer('corpoMd', e.target.value)} />
              </label>
              <label className="field" style={{ display: 'block' }}>
                <span>Texto do botão (vazio = sem botão)</span>
                <input className="tinput" value={rascunho.botaoRotulo} maxLength={LIMITES.botaoRotulo} disabled={bloqueado} onChange={(e) => mexer('botaoRotulo', e.target.value)} />
              </label>
              <label className="field" style={{ display: 'block' }}>
                <span>Endereço do botão</span>
                <input className="tinput" value={rascunho.botaoUrl} maxLength={LIMITES.botaoUrl} disabled={bloqueado} onChange={(e) => mexer('botaoUrl', e.target.value)} />
              </label>

              <div className="adm-acoes" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                <button type="button" className="btn" style={{ minHeight: 44 }} disabled={pendente || bloqueado || erros.length > 0 || salvoIgualAoTela} onClick={salvar}>
                  {pendente ? 'Aguarde…' : 'Salvar texto'}
                </button>
                <button type="button" className="btn btn-outline" style={{ minHeight: 44 }} disabled={pendente || bloqueado || erros.length > 0 || !def.canais.includes('email')} onClick={testar}>
                  Enviar teste para mim
                </button>
                <button type="button" className="btn btn-outline" style={{ minHeight: 44 }} disabled={pendente || bloqueado || (!editado && salvoIgualAoTela)} onClick={restaurar}>
                  Restaurar padrão
                </button>
                {def.origem === 'supabase' ? (
                  <button type="button" className="btn btn-outline" style={{ minHeight: 44 }} onClick={() => void copiarHtmlDoSupabase()}>
                    Copiar HTML para o Supabase
                  </button>
                ) : null}
              </div>
            </div>

            <div className="panel">
              <h3 style={{ marginTop: 0 }}>Como o cliente vê</h3>
              <div className="adm-notif-largura">
                <button type="button" className={largura === 'desktop' ? 'btn' : 'btn btn-outline'} style={{ minHeight: 44 }} aria-pressed={largura === 'desktop'} onClick={() => setLargura('desktop')}>Computador</button>
                <button type="button" className={largura === 'celular' ? 'btn' : 'btn btn-outline'} style={{ minHeight: 44 }} aria-pressed={largura === 'celular'} onClick={() => setLargura('celular')}>Celular</button>
              </div>
              {previa ? (
                <>
                  <p className="adm-fraco" style={{ margin: '8px 0 0' }}><b>Assunto:</b> {previa.assunto}</p>
                  <div className="adm-notif-previa" style={{ maxWidth: largura === 'celular' ? 375 : 640 }}>
                    <iframe title="Pré-visualização do e-mail" sandbox="" srcDoc={previa.html} />
                  </div>
                  {def.canais.includes('app') ? (
                    <div className="adm-notif-sino">
                      <span className="adm-notif-sino-ponto" aria-hidden="true" style={{ background: `var(--ro-${rascunho.tom === 'sucesso' ? 'sucesso' : rascunho.tom === 'alerta' ? 'perigo' : rascunho.tom === 'atencao' ? 'aviso' : 'primaria'})` }} />
                      <div>
                        <b>{previa.titulo}</b>
                        <div className="adm-fraco">{previa.resumo}</div>
                        <div className="adm-fraco">Sino do app · leva para {def.destinoNoApp}</div>
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="adm-fraco">Não consegui montar a pré-visualização com este texto.</p>
              )}
              <p className="adm-fraco" style={{ marginTop: 8 }}>Os valores da pré-visualização são de exemplo. O cabeçalho, o botão e o rodapé são fixos da marca e não se editam.</p>
            </div>

            {eCampanha ? (
              <div className="panel">
                <h3 style={{ marginTop: 0 }}>Disparar para quem ainda não completou o cadastro</h3>
                <div className="adm-notif-numeros">
                  <div><b>{dados.campanha.contasSemCadastro}</b>contas sem cadastro completo</div>
                  <div><b>{dados.campanha.jaAvisadas}</b>já avisadas nos últimos 7 dias (ficam de fora)</div>
                  <div><b>{dados.campanha.semEmailValido}</b>sem e-mail utilizável</div>
                  <div><b>{dados.campanha.aAvisar}</b>podem receber agora</div>
                </div>
                {dados.campanha.porPendencia.length > 0 ? (
                  <>
                    <div className="adm-fraco">O que mais falta nessas contas:</div>
                    <ul>
                      {dados.campanha.porPendencia.map((p) => <li key={p.rotulo}>{p.rotulo}: {p.quantidade}</li>)}
                    </ul>
                  </>
                ) : null}
                <p className="adm-fraco">
                  Cada conta recebe no máximo um lembrete a cada 7 dias, e um disparo vai para no máximo 90 contas (limite diário do plano de e-mail). As mais recentes saem primeiro.
                </p>
                {podeEnviar ? (
                  <div className="adm-acoes" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <label className="field" style={{ margin: 0 }}>
                      <span>Quantas contas</span>
                      <input
                        className="tinput"
                        type="number"
                        min={1}
                        max={Math.min(90, Math.max(1, dados.campanha.aAvisar))}
                        value={quantidade}
                        onChange={(e) => setQuantidade(Math.max(1, Math.min(90, Math.floor(Number(e.target.value) || 1))))}
                        style={{ width: 120, minHeight: 44 }}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn"
                      style={{ minHeight: 44 }}
                      disabled={pendente || !dados.comBanco || dados.campanha.aAvisar === 0 || !campanhaLigada || erros.length > 0}
                      onClick={() => {
                        if (window.confirm(`Enviar o lembrete do cadastro para ${Math.min(quantidade, dados.campanha.aAvisar)} conta(s)? Isso não se desfaz.`)) disparar()
                      }}
                    >
                      Enviar para {Math.min(quantidade, dados.campanha.aAvisar)} conta(s)
                    </button>
                  </div>
                ) : (
                  <p className="adm-fraco">Disparar pede a permissão “Enviar notificações em massa”.</p>
                )}
                {!campanhaLigada ? <p className="adm-fraco">A notificação está desligada nos dois canais. Ligue antes de disparar.</p> : null}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}

function Historico({ linhas }: { linhas: LinhaDoHistorico[] }): ReactNode {
  if (linhas.length === 0) {
    return (
      <div className="panel">
        <b>Nenhum envio ainda.</b>
        <p className="adm-fraco" style={{ margin: '4px 0 0' }}>Os últimos e-mails que passaram pela fila aparecem aqui, com a situação de cada um.</p>
      </div>
    )
  }
  return (
    <div className="panel">
      <h2 style={{ marginTop: 0 }}>Últimos 40 envios</h2>
      <div className="table-scroll" role="region" aria-label="Últimos envios de e-mail" tabIndex={0}>
        <table className="table">
          <caption className="sr-only">Últimos envios de e-mail</caption>
          <thead>
            <tr><th>Quando</th><th>Mensagem</th><th>Para</th><th>Situação</th></tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.id}>
                <td>{dataCurta(l.criadoEm)}</td>
                <td>{definicaoDe(l.tipo)?.rotulo ?? l.tipo}</td>
                <td>{l.para}</td>
                <td>
                  <Selo tom={l.status === 'enviado' ? 'ok' : l.status === 'desistido' ? 'alerta' : l.status === 'pendente' ? 'atencao' : 'neutro'}>{ROTULO_DO_STATUS[l.status] ?? l.status}</Selo>
                  {l.ultimoErro ? <div className="adm-fraco">{l.ultimoErro}</div> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
