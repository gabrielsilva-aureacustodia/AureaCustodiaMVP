/**
 * Recibo de custódia em PDF — porte de `downloadNftPdf`
 * (MVP, linhas 1951-2026).
 *
 * Roda no CLIENTE: o jsPDF monta um Blob e dispara o download pelo DOM, coisa
 * que não existe no servidor. O import é dinâmico dentro da função porque o
 * jsPDF pesa algumas centenas de KB e só é usado quando o usuário clica em
 * "Baixar recibo PDF" — não pode entrar no bundle inicial da aplicação.
 *
 * Todas as coordenadas, cores e tamanhos vêm do original, em pontos (unit:'pt')
 * numa página de 480x660. Não são números escolhidos ao acaso: mexer em um
 * desloca a moldura, o selo ou o QR.
 */

import type { jsPDF } from 'jspdf'
import type { Coin } from '@/domain/types'
import { COIN } from '@/domain/constants'
import { rotuloDaCaixaEPosicao, rotuloDoNumeroDaMoeda } from '@/components/recibo/numero-da-moeda'

/**
 * Desenha o "QR" decorativo ponto a ponto. Usa o mesmo PRNG do QR em SVG da
 * tela (ver lib/qr-seed.ts) para que o recibo impresso e o recibo em tela
 * mostrem o desenho idêntico para o mesmo recibo.
 */
/**
 * Gera e baixa o recibo. Diferente do MVP, não conhece `state` nem exibe toast:
 * quem chama já resolveu o dono da moeda e é quem avisa o usuário
 * ('Recibo em PDF gerado com sucesso.' era a mensagem original).
 *
 * A única exceção que pode escapar daqui é a falha de carregamento do jsPDF, e
 * ela sai com o texto exato que o MVP mostrava, para o chamador só repassar ao
 * toast.
 *
 * FIDELIDADE: o recibo imprime CINCO campos e não inclui o valor estimado. Uma
 * versão anterior deste port aceitava `valorEstimado` e o ignorava — parâmetro
 * que não faz nada é convite a erro de quem chama, então ele saiu do contrato.
 * Imprimir valor no recibo é mudança de escopo, e vem junto com o
 * reposicionamento da página.
 */
export async function baixarReciboPdf(params: {
  coin: Coin
  ownerName: string
  caixa?: string | null
  posicao?: number | null
}): Promise<void> {
  const doc = await montarReciboPdf(params)
  doc.save(`recibo-${params.coin.recibo.codigo}.pdf`)
}

/**
 * Monta o documento do recibo SEM baixar. Foi separado de `baixarReciboPdf` em 17/11/2026 só para o
 * teste conseguir ler o que vai impresso (o `doc.save` depende do DOM do navegador); a página, as
 * coordenadas e os textos são exatamente os de antes, com UMA linha a mais — o número da moeda.
 */
export async function montarReciboPdf(params: {
  coin: Coin
  ownerName: string
  /** Caixa e posição da análise da moeda (11/12/2026). Sem caixa, a linha não é impressa. */
  caixa?: string | null
  posicao?: number | null
}): Promise<jsPDF> {
  const { coin, ownerName } = params
  const caixaEPosicao = rotuloDaCaixaEPosicao(params.caixa, params.posicao)

  const mod = await import('jspdf').catch((): never => {
    throw new Error('Não foi possível carregar o gerador de PDF — verifique sua conexão e tente novamente.')
  })
  const doc = new mod.jsPDF({ unit: 'pt', format: [480, 660] })

  // Fundo pergaminho + moldura dupla dourada.
  doc.setFillColor(245, 240, 228)
  doc.rect(0, 0, 480, 660, 'F')
  doc.setDrawColor(184, 148, 66)
  doc.setLineWidth(1.4)
  doc.rect(20, 20, 440, 620)
  doc.setLineWidth(0.5)
  doc.rect(26, 26, 428, 608)

  // Cabeçalho institucional. O subtítulo espaçado imita o lettering da marca.
  doc.setTextColor(20, 36, 66)
  doc.setFont('times', 'bold')
  doc.setFontSize(26)
  doc.text('REAL OLÍMPICO', 240, 92, { align: 'center' })
  doc.setFont('times', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(138, 108, 42)
  doc.text('R E A L   O L Í M P I C O', 240, 108, { align: 'center' })
  doc.setDrawColor(201, 162, 75)
  doc.setLineWidth(1.4)
  doc.line(210, 124, 270, 124)

  doc.setFont('times', 'bold')
  doc.setFontSize(19)
  doc.setTextColor(20, 36, 66)
  doc.text('Recibo de Custódia', 240, 150, { align: 'center' })
  doc.setFont('times', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(138, 108, 42)
  doc.text(coin.recibo.codigo, 240, 168, { align: 'center' })

  // NÚMERO DA MOEDA (item 12, 17/11/2026): logo abaixo do código do recibo, na mesma tinta e no
  // mesmo corpo — a mesma 2ª linha que a folha da tela desenha dentro da .cert-code. É uma linha do
  // CABEÇALHO, e não um sexto campo: um campo a mais empurraria o selo e o rodapé 30pt. O texto vem
  // do helper que a tela usa; aqui o espaço inseparável vira espaço comum, porque a linha é
  // centralizada e curta (não há quebra a evitar) e a métrica da fonte padrão do jsPDF não tem
  // garantia para o U+00A0.
  doc.text(rotuloDoNumeroDaMoeda(coin.id).replace(/ /g, ' '), 240, 185, { align: 'center' })

  // Os CINCO campos do original, nesta ordem. Não acrescente linha aqui: o `y`
  // é acumulador (30pt por campo) e tudo que vem depois — selo, QR e rodapé —
  // é posicionado a partir dele. Um campo a mais empurra o recibo inteiro
  // 30pt para baixo e desmonta a página de 660pt. O primeiro campo começa em
  // y=206 (era 198) para abrir o respiro depois da linha do número da moeda; o
  // selo e o rodapé acompanham os 8pt, e sobram mais de 150pt até a moldura.
  // O ano só aparece junto do tipo quando NÃO é a moeda negociável — para ela
  // o ano é sempre 2012 e repetir seria ruído.
  const fields: Array<[string, string]> = [
    ['Moeda', coin.tipoMoeda + (coin.tipoMoeda !== COIN.name ? ' ' + coin.ano : '')],
    [
      'Status',
      coin.recibo.status === 'Extinto'
        ? 'Retirado da custódia'
        : coin.recibo.status === 'Bloqueado'
        ? 'Bloqueado — pendência'
        : 'Moeda física recebida e custodiada',
    ],
    ['Data de emissão', coin.recibo.dataEmissao],
    ['Proprietário atual', ownerName],
    // Sexta linha (11/12/2026), a mesma da folha da tela. Empurra selo e rodapé 30pt; a folga da página cobre.
    ...(caixaEPosicao ? ([['Caixa e posição', caixaEPosicao]] as Array<[string, string]>) : []),
    ['Hash (curto)', coin.recibo.hash],
  ]
  let y = 206
  for (const [k, v] of fields) {
    doc.setFont('times', 'normal')
    doc.setFontSize(10.5)
    doc.setTextColor(107, 98, 72)
    doc.text(k, 56, y)
    doc.setFont('times', 'bold')
    doc.setTextColor(20, 36, 66)
    doc.text(v, 424, y, { align: 'right' })
    doc.setDrawColor(227, 219, 192)
    doc.setLineWidth(0.6)
    doc.line(56, y + 7, 424, y + 7)
    y += 30
  }

  // Selo circular "CUSTÓDIA VERIFICADA" à esquerda, QR à direita.
  doc.setDrawColor(138, 108, 42)
  doc.setLineWidth(1)
  doc.circle(112, y + 40, 24)
  doc.setFont('times', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(138, 108, 42)
  doc.text('CUSTÓDIA', 112, y + 37, { align: 'center' })
  doc.text('VERIFICADA', 112, y + 47, { align: 'center' })

  // O QR decorativo saiu em 20/09/2026, por decisão do Gabriel. Ele era um
  // desenho gerado do código e do hash do recibo, sem nada para ler: não abria
  // página, não verificava nada, e levava embaixo o rótulo "código simulado"
  // justamente para não sugerir verificação externa. Num recibo publicado, um
  // quadrado que parece QR e não é convida a pessoa a apontar a câmera e não
  // acontecer nada. O que autentica o recibo é o código e o hash impressos.

  doc.setFont('times', 'italic')
  doc.setFontSize(9.5)
  doc.setTextColor(138, 117, 80)
  doc.text('Este recibo certifica a custódia e o vínculo documental.', 240, y + 130, { align: 'center' })
  doc.text('A moeda física permanece sob guarda do Real Olímpico.', 240, y + 143, { align: 'center' })

  // Se o recibo foi extinto (retirada física solicitada), estampa a marca indelével
  if (coin.recibo.status === 'Extinto') {
    doc.setDrawColor(185, 28, 28)
    doc.setTextColor(185, 28, 28)
    doc.setLineWidth(2)
    doc.rect(80, 240, 320, 52)
    doc.setFont('times', 'bold')
    doc.setFontSize(15)
    doc.text('RECIBO EXTINTO — RETIRADA FÍSICA', 240, 263, { align: 'center' })
    doc.setFont('times', 'normal')
    doc.setFontSize(9)
    doc.text('A moeda correspondente foi desvinculada da custódia institucional.', 240, 280, { align: 'center' })
  } else if (coin.recibo.status === 'Bloqueado') {
    doc.setDrawColor(217, 119, 6)
    doc.setTextColor(180, 83, 9)
    doc.setLineWidth(2)
    doc.rect(80, 240, 320, 52)
    doc.setFont('times', 'bold')
    doc.setFontSize(15)
    doc.text('RECIBO BLOQUEADO — RESTRIÇÃO', 240, 263, { align: 'center' })
    doc.setFont('times', 'normal')
    doc.setFontSize(9)
    doc.text('Recibo temporariamente bloqueado por pendência administrativa ou financeira.', 240, 280, { align: 'center' })
  }

  return doc
}
