# Prompt de crítica — /inicio (Gemini pelas cinco lentes; Grok com a variação)

> Anexos, nesta ordem: (1) `prints/anotados/inicio-desk-topo-anotado.png` (estado atual, marcações 1 a 9);
> (2) `mockups/principal/inicio-desktop-principal-gpt.png` (mockup principal). Acompanha sempre
> `00_CONTEXTO_DO_NEGOCIO.md` (colar o conteúdo).
> Observação para quem critica: o nome que aparece no cabeçalho é só um espaço de nome do cliente; não é para criticar o nome.

## Texto do pedido (colar)

Você é um revisor de produto e de design de uma plataforma financeira brasileira de custódia de moedas comemorativas
("Real Olímpico", operado pela AUREA CUSTODIA LTDA). Leia o contexto de negócio anexado e o brandbook antes de avaliar.
Avalie o **painel do cliente logado** (`/inicio`) em duas imagens: o estado atual, com as marcações numeradas de 1 a 9
(legenda no contexto), e o mockup proposto. Não reescreva a tela inteira. Diga o que está certo, o que está errado e por quê,
com base nas regras do contexto e do brandbook.

Avalie com as cinco lentes abaixo e dê uma nota de 0 a 10 para cada uma, com uma frase de justificativa:
1. **Estrutura e hierarquia**: a ordem de leitura leva o cliente ao que importa (saldo, custódia, próximo passo)? Há uma
   ação dourada só?
2. **Responsivo a 375 px**: o que acontece no celular? Algum elemento flutuante cobre conteúdo? Algum alvo fica menor que 44 px?
3. **Status e etiquetas**: o cliente entende o que é "Moedas na sua custódia", "Moedas guardadas no Real Olímpico", "Valor
   estimado", "Custódia a pagar"? Algum rótulo é jargão?
4. **Estados**: como a tela se comporta sem moeda, com moeda, com custódia a pagar, sem ofertas no mercado? Há estado vazio
   desenhado com próximo passo?
5. **Acessibilidade e números**: contraste (texto e fundo), tamanho de texto (nada abaixo de 12 px), números tabulares,
   ícone sempre com texto, linguagem clara (até 20 palavras por frase no botão e no aviso).

Depois, responda:
- Escolha **uma** direção entre as opções (mockup principal ou variações A a E, se anexadas) e diga por quê, em três razões
  ligadas ao papel do cliente e à regra de negócio.
- Liste **quebras de regra**: qualquer palavra proibida pelo brandbook (token, NFT, cripto, ativo, investimento,
  rentabilidade, "100% seguro", "total segurança"), qualquer moeda desenhada em vez de foto real, qualquer história de moeda
  que não esteja no contexto (a história é fato; inventar é reprovado).
- Liste **o que falta**: botões ou dados que o cliente procura e a tela não entrega.

Formato da resposta: tabela com as cinco lentes (nota e justificativa); depois a escolha com as três razões; depois as
quebras de regra e o que falta, em lista. Sem elogio genérico. Português do Brasil.

## Versão para Grok (variação)
Mesmo texto, com uma diferença: a Grok deve propor **uma** variação do mockup escolhido, dizendo **uma** mudança declarada
por vez (por exemplo: "mover o saldo para a coluna esquerda"). Não redesenhe a tela inteira.

## Depois de criticar
1. Copiar a resposta na íntegra para `criticas/gemini-inicio.md` (ou `criticas/grok-inicio.md`), com data, link da
   conversa e os anexos usados. Sem dado pessoal: o link de conversa fica fora do Git se contiver dado da conta.
2. Montar `criticas/SCORES.md`: a nota de cada lente em cada crítica, e a média. É o "score de facilidade" da página.
3. Só então escolher a direção do MD de execução.
