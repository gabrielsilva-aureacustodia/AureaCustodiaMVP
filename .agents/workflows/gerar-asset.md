---
description: Gera um ativo visual do Real Olímpico (render de moeda, macro numismático, cofre, textura, OG, série de spots, frames), revisa nos 4 portões e entrega otimizado para web
---

# /gerar-asset

1. **Decidir (Portão 1):**
   - Qual ativo, para qual grupo (`moedas`, `macros`, `cenarios`, `fundos`, `animacoes`, `og`, `onboarding`, `admin`), e onde entra na interface (Landing, Plataforma ou Admin).
   - Proporção (`1:1`, `16:9`, `4:3`, `4:5`, etc.) e resolução (`4K` para original arquivado no Drive; larguras 640/960/1440/1920 para web).
   - Quais áreas devem ser deixadas limpas/livres para sobreposição de texto em HTML.
   - Referências selecionadas (fotos em `public/moedas/`, tokens da marca, referências de benchmark numismático).

2. **Escrever o pedido JSON:**
   - Criar `docs/polimento/assets/pedidos/<grupo>-<nome>.json` seguindo a anatomia de prompt do Real Olímpico (8 blocos).
   - Parametrizar `proporcao` e `tamanho: "4K"`.
   - Garantir referências reais de anverso/reverso da moeda brasileira comemorativa.

3. **Conferir (Portão 2 - Convergência):**
   - Zero adjetivos vazios ("premium", "luxuoso", "lindo"). Descrever aço inoxidável, cuproníquel, relevo cunhado, luz de recorte rasante a 45°, paleta em hex.
   - Bloco `evitar` preenchido com: núcleo anti-IA + anéis olímpicos + logos + texto na imagem + mão/pele + deformações numismáticas.
   - Nenhuma violação das proibições de marca e terminologia regulatória.

4. **Gerar:**
   - Acionar o modelo de imagem de alta precisão (controle fino de metal e micro-relevo).
   - Em caso de frames sequenciais (giro e brilho), travar iluminação, lente, distância focal e fundo, variando apenas o ângulo de rotação ou a posição da fonte pontual de luz.

5. **Olhar (Portão 3 - Física, Metalurgia e Composição):**
   - Fidelidade absoluta aos traços cunhados da moeda oficial da Casa da Moeda do Brasil (letras, busto, ramos, serrilha).
   - Ausência de artefatos plásticos, aberrações cromáticas ou reflexos impossíveis.
   - Espaço reservado para o HTML limpo e com contraste adequado.

6. **Pós-processo e Entrega (Portão 4):**
   - Recorte de fundo alfa onde aplicável (`recortar_fundo.sh`).
   - Conversão e geração de picture/srcset em WebP e AVIF nas larguras 640/960/1440/1920 (`imagem_para_web.sh`).
   - Vetorização de spots (`vetorizar.py` + SVGO), assegurando traços limpos e acessibilidade com `<title>`.
   - Envio do original bruto 4K para a pasta do Drive (não manter > 5 MB no Git).
   - Registro em `.json` em `public/visuais/<grupo>/<nome>.json` (modelo, data, parâmetros, prompt, referências, SynthID).
   - Atualização do catálogo `public/visuais/README.md` indicando a frente de destino (3 Landing, 4 Plataforma, 5 Admin) e o atributo `alt` semântico.
