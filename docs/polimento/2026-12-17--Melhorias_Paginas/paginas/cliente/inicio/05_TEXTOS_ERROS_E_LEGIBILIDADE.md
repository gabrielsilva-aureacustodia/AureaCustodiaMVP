# /inicio — textos, erros e legibilidade

> Todo texto visível da página, com o problema e a proposta. Regras: brandbook §2 (tom de voz) e §11 (vocabulário).
> Medição de legibilidade (Flesch-Kincaid) e revisão ortográfica: feitas por leitura direta nesta rodada; a medição
> formal com a skill `legibilidade-flesch-kincaid` entra na execução, nos textos que forem reescritos.

## A. Erros de digitação
Nenhum erro de ortografia encontrado nos textos da página (lidos no código e na tela).

## B. Textos com problema

| # | Texto atual | Onde | Problema | Texto proposto |
|---|---|---|---|---|
| T1 | "Envie suas moedas para custódia com total segurança." | cartão Enviar | promessa proibida (§1.3, §11) | "Envie suas moedas para o cofre. Você recebe o recibo de custódia." |
| T2 | "Moedas em custódia" (faixa) | faixa | mesmo rótulo do total da plataforma | "Moedas na sua custódia" |
| T3 | "Moedas em custódia" (mercado de hoje) | indicador | o número é de todos, mas o rótulo diz "em custódia" como se fosse meu | "Moedas guardadas no Real Olímpico" |
| T4 | "Última negociação" + "10s" | indicador | "10s" é jargão de atualização | "Última negociação" (sem o "10s") |
| T5 | "Mediana dos anúncios à venda" | cartão de moeda | jargão; §11 pede "valor estimado" | "Valor estimado (mediana de 24 h)" |
| T6 | "Referência de mercado externo — flor de cunho" | cartão de moeda | rótulo longo | "Referência: flor de cunho (loja externa)" |
| T7 | "Veja ofertas de venda e de compra, ou publique a sua." | cartão Comprar | "a sua" é ambíguo (a sua oferta? a sua moeda?) | "Veja as ofertas de venda e de compra, ou anuncie a sua oferta." |
| T8 | "Acesse e gerencie seus recibos digitais de forma fácil." | cartão Recibos | "digitais" e "de forma fácil" não dizem nada | "Veja e baixe os recibos das suas moedas." |
| T9 | "Anuncie uma ou várias moedas, ou venda direto para uma oferta de compra." | cartão Vender | frase longa (passa de 20 palavras) | "Anuncie suas moedas ou venda direto para uma oferta de compra." |
| T10 | "Adicione saldo à sua conta por Pix ou cartão para negociar na plataforma." | cartão Depositar | "na plataforma" é vago | "Adicione saldo por Pix ou cartão para comprar e vender." |
| T11 | "Acompanhe as ofertas de venda e de compra e os gráficos." | cartão Mercado | "gráficos" pode não existir na tela de entrada | "Acompanhe as ofertas de venda e de compra." (confirmar gráfico antes) |
| T12 | "Olá, [nome] — seu acervo em custódia e o mercado do dia." | subtítulo | "acervo" é palavra de museu, pouco usada pelo cliente | "Olá, [nome]. Aqui estão suas moedas e o mercado de hoje." |
| T13 | "Cotado em outubro/2026" (com fonte) | cartão de moeda | 11 px, cinza, difícil de ler | 13 px, mesma linha do valor, data por extenso ("out/2026") |
| T14 | "Sem ofertas de compra no momento" | cartão de moeda | sem ação | "Sem ofertas de compra. Anuncie a sua para aparecer aqui." (com link) |
| T15 | "Sua conta · quinta-feira, 17 de dezembro" | faixa, sobretítulo | o sobretítulo é caixa-alta (§5.2 "única caixa-alta") e a data também é; no celular quebra em duas linhas | manter; só ajustar a quebra (já foi corrigido na rodada de hoje) |

## C. Legibilidade (critérios, não nota)
- Texto de cartão: 14 a 16 px no desktop, 12 a 13 px no celular. **Abaixo de 12 px: nada.** A referência externa e a data
  de cotação estão em 11 px (T13).
- Linha de texto: até 68 caracteres (`--ro-container-texto`). Os cartões de ação passam de 68 no celular: ok, são curtos.
- Contraste: texto suave 7,05:1 no escuro (passa, §4.4).

## D. Textos por papel
- **Cliente**: T1 a T15.
- **Sócio / CEO**: mesma tela. T1 e T3 são os que mais importam, porque o sócio testa a tela como se fosse cliente e
  precisa ver o vocabulário que o cliente vê.
- **Gerente e operacional**: nenhum texto aqui é deles.
