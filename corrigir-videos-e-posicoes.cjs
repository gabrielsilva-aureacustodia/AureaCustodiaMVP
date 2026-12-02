/**
 * LIGA VÍDEOS ÓRFÃOS E ORDENA AS POSIÇÕES NAS CAIXAS PELO CÓDIGO DA MOEDA (22/11/2026).
 *
 * 1) Quatro envios (RO-ENV-0012, 0024, 0037, 0044) têm o vídeo no Storage, mas as análises ficaram com
 *    `caminho_video` nulo: o vídeo subiu e o fechamento não o carregou. Aqui o caminho é ligado às análises
 *    do envio (um vídeo por envio, como a bancada sempre fez).
 * 2) Dentro de cada caixa, a posição segue a ordem do código da moeda (RO-000191 antes da RO-000202). As
 *    posições já ocupadas são as mesmas; só se trocam entre moedas da mesma caixa.
 *
 * `caminhoVideo`, `caixa` e `posicao` estão em CAMPOS_DA_ANALISE: o hash muda e a corrente é refeita do
 * GENESIS, e o recibo guarda o hash novo. Antes de escrever, a fórmula daqui precisa reproduzir os hashes
 * atuais. Sem `--aplicar`, só relata.
 */
const fs = require('fs')
const crypto = require('node:crypto')
const pg = require('pg')
const { createClient } = require('@supabase/supabase-js')
const APLICAR = process.argv.includes('--aplicar')
const SO_VIDEOS = process.argv.includes('--so-videos')
const env = fs.readFileSync('.env.local', 'utf8')
const ler = (k) => { const m = env.match(new RegExp('^' + k + '="?([^"\r\n]+)', 'm')); return process.env[k] ?? (m ? m[1] : undefined) }
const url = ler('POSTGRES_URL')
const supaUrl = ler('SUPABASE_URL') ?? ler('NEXT_PUBLIC_SUPABASE_URL')
const serviceKey = ler('SUPABASE_SERVICE_ROLE_KEY')
const bucket = ler('SUPABASE_STORAGE_BUCKET') ?? 'analises'
const GENESIS = '0'.repeat(64)

function campoCanonico(v) {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error(`Campo numérico inválido: ${String(v)}`)
    return String(v)
  }
  return v
}

function hashEncadeado(hashAnterior, campos) {
  const texto = hashAnterior + '\n' + campos.map(campoCanonico).join('|')
  return crypto.createHash('sha256').update(texto, 'utf8').digest('hex')
}

/** CAMPOS_DA_ANALISE, na ordem de src/domain/analise.ts. */
function camposDaAnalise(a) {
  return [
    a.protocolo,
    a.protocolo_envio,
    a.codigo_moeda,
    a.codigo_recibo,
    a.tipo_moeda,
    Number(a.ano),
    Number(a.peso_mg),
    a.veredito,
    a.motivo_recusa,
    a.operador,
    a.aprovador,
    a.caixa,
    a.posicao_caixa === null ? null : Number(a.posicao_caixa),
    Number(a.validado_em),
    a.caminho_video,
  ]
}

function correnteDe(analises) {
  let anterior = GENESIS
  return analises.map((a) => {
    const hash = hashEncadeado(anterior, camposDaAnalise(a))
    const par = { hashAnterior: anterior, hash }
    anterior = hash
    return par
  })
}

const COLUNAS = `posicao, protocolo, protocolo_envio, codigo_moeda, codigo_recibo, tipo_moeda,
                 ano, peso_mg, veredito, motivo_recusa, operador, aprovador, caixa, posicao_caixa,
                 validado_em, caminho_video, hash_anterior, hash`

const num = (cod) => parseInt(String(cod).replace(/\D/g, ''), 10)
;(async () => {
  const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
  await c.connect()
  const { rows: analises } = await c.query(`SELECT ${COLUNAS} FROM aurea.analises ORDER BY posicao`)
  const atual = correnteDe(analises)
  const div = analises.filter((a, i) => a.hash !== atual[i].hash || a.hash_anterior !== atual[i].hashAnterior)
  if (div.length) { console.error('ABORTADO: corrente não fecha com a fórmula do script em', div[0].protocolo); await c.end(); process.exitCode = 1; return }
  console.log(`Corrente atual confere (${analises.length}).`)

  // 1. vídeos órfãos
  const mudancas = new Map() // posicao -> {caminho_video?, posicao_caixa?}
  const set = (a, k, v) => { const m = mudancas.get(a.posicao) ?? {}; m[k] = v; mudancas.set(a.posicao, m) }
  if (serviceKey) {
    const storage = createClient(supaUrl, serviceKey).storage.from(bucket)
    const porEnvio = new Map()
    for (const a of analises) { if (!porEnvio.has(a.protocolo_envio)) porEnvio.set(a.protocolo_envio, []); porEnvio.get(a.protocolo_envio).push(a) }
    for (const [env, lista] of porEnvio) {
      if (lista.some((a) => a.caminho_video)) continue
      const { data } = await storage.list(env)
      const arqs = (data ?? []).filter((f) => /\.(webm|mp4)$/i.test(f.name))
      if (arqs.length === 1) {
        const caminho = `${env}/${arqs[0].name}`
        console.log(`VÍDEO ÓRFÃO: ${caminho} -> ${lista.length} análise(s) de ${env}`)
        for (const a of lista) set(a, 'caminho_video', caminho)
      }
    }
  } else console.log('Sem SUPABASE_SERVICE_ROLE_KEY: vídeos órfãos não verificados.')

  // 2. posições por ordem do código, dentro de cada caixa
  const porCaixa = new Map()
  for (const a of analises) if (a.veredito === 'aprovada' && a.caixa && a.posicao_caixa != null) {
    if (!porCaixa.has(a.caixa)) porCaixa.set(a.caixa, []); porCaixa.get(a.caixa).push(a)
  }
  for (const [caixa, lista] of SO_VIDEOS ? [] : porCaixa) {
    const posicoes = lista.map((a) => Number(a.posicao_caixa)).sort((x, y) => x - y)
    const porCodigo = [...lista].sort((x, y) => num(x.codigo_moeda) - num(y.codigo_moeda))
    porCodigo.forEach((a, i) => {
      if (Number(a.posicao_caixa) !== posicoes[i]) { console.log(`POSIÇÃO: ${a.codigo_moeda} ${caixa}/${a.posicao_caixa} -> ${posicoes[i]}`); set(a, 'posicao_caixa', posicoes[i]) }
    })
  }
  if (!mudancas.size) { console.log('Nada a corrigir.'); await c.end(); return }
  if (!APLICAR) { console.log(`
${mudancas.size} análise(s) mudariam. Rode com --aplicar.`); await c.end(); return }

  await c.query('begin')
  try {
    for (const [pos, m] of mudancas) {
      if ('caminho_video' in m) await c.query('UPDATE aurea.analises SET caminho_video=$1 WHERE posicao=$2', [m.caminho_video, pos])
      if ('posicao_caixa' in m) await c.query('UPDATE aurea.analises SET posicao_caixa=$1 WHERE posicao=$2', [m.posicao_caixa, pos])
    }
    const { rows: depois } = await c.query(`SELECT ${COLUNAS} FROM aurea.analises ORDER BY posicao`)
    const nova = correnteDe(depois)
    for (let i = 0; i < depois.length; i++) {
      await c.query('UPDATE aurea.analises SET hash_anterior=$1, hash=$2 WHERE posicao=$3', [nova[i].hashAnterior, nova[i].hash, depois[i].posicao])
      await c.query('UPDATE aurea.recibos SET hash=$1 WHERE codigo=$2', [nova[i].hash, depois[i].codigo_recibo])
    }
    const { rows: conf } = await c.query(`SELECT ${COLUNAS} FROM aurea.analises ORDER BY posicao`)
    const esp = correnteDe(conf)
    if (conf.some((a, i) => a.hash !== esp[i].hash || a.hash_anterior !== esp[i].hashAnterior)) throw new Error('corrente não fecha')
    await c.query('commit'); console.log('OK: banco atualizado e corrente refeita do GENESIS.')
  } catch (e) { await c.query('rollback'); console.error('ROLLBACK:', e.message); process.exitCode = 1 }
  await c.end()
})()
