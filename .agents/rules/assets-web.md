# Regras do workspace: ativos visuais do Real Olímpico (Frente 2)

Este repositório é a worktree `C:\dev\AureaCustodiaMVP-assets` da branch `assets/real-olimpico-visuais`.
O agente gera imagens e ativos visuais usando o método Prompt-Lens reduzido, em alta fidelidade (até 4K).

## 1. Escopo de Geração
- Gere imagens SOMENTE para:
  - Renders fotorrealistas das moedas oficiais em custódia ("Entrega da Bandeira Olímpica" e "Direitos Humanos", anverso e reverso);
  - Macros de relevo numismático, serrilha e bimetalismo/alpaca;
  - Composições cenográficas de custódia, segurança e cofre físico;
  - Texturas e fundos institucionais (claro e escuro) para hero, cards e painéis;
  - Sequências de frames de animação (giro da moeda com luz travada, varredura de luz no relevo);
  - Imagens de Open Graph (área livre limpa para título injetado em HTML);
  - Ilustrações em série de spots consistentes para estados vazios, tutorial e onboarding;
  - Ilustrações discretas de auditoria/sistema para o painel administrativo.

## 2. Proibições Absolutas
- **NUNCA gerar, redesenhar, "melhorar" ou substituir a logo.** A logo é patrimônio intocável da marca, servida estritamente a partir dos arquivos oficiais de `public/brand/` (`logo-real-olimpico-marca.webp` e `logo-real-olimpico-emblema.webp`).
- **NUNCA incluir os anéis olímpicos** em qualquer arte ou render (risco severo de infração de propriedade intelectual do COB/COI).
- **NUNCA renderizar moeda inventada, fictícia ou estilizada tipo pirata/fantasia:** as moedas geradas devem ser rigorosamente fiéis aos desenhos oficiais do Banco Central do Brasil / Casa da Moeda do Brasil presentes em `public/moedas/`.
- **NADA de pessoa real, rosto humano, mãos, depoimentos ou provas sociais inventadas.** A segurança e a solidez decorrem da integridade física e institucional, não de fotos de banco de imagem.
- **NENHUM texto que alguém precise ler, número, preço, cotação ou taxa dentro da imagem raster:** todo texto informativo, título, valor em reais e botão CTA fica no HTML com contraste WCAG AA por cima da imagem.
- **Terminologia jurídica e regulatória estrita:** nos nomes de arquivo, metadados e `.json`, é expressamente PROIBIDO o uso dos termos `token`, `NFT`, `cripto`, `ativo digital`, `investimento`, `investidor`, `corretora`, `rentabilidade`. Termos aprovados: `recibo de custódia`, `custódia física`, `moeda comemorativa`, `item`, `marketplace`, `potencial de valorização`.
- **Higiene de repositório e limites de tamanho:** nenhum arquivo acima de 5 MB entra no Git. Originais 4K brutos vão para o Google Drive (`C:\dev\aprendizado_frontend\DRIVE.md`). Na pasta `public/visuais/` entram apenas as versões web otimizadas (AVIF e WebP nas larguras especificadas, e SVGs vetorizados/auditados).
- **Fronteiras de edição estritas:** editar SOMENTE `.agents/**`, `public/visuais/**` e `docs/polimento/assets/**`. As pastas `src/**`, `public/brand/` e `public/moedas/` são estritamente só leitura.

## 3. Método de Pedido e Portões
- Cada ativo nasce de um pedido estruturado em JSON (`docs/polimento/assets/pedidos/<grupo>-<nome>.json`).
- `aspect_ratio` e `image_size: "4K"` são sempre parâmetros da ferramenta, nunca texto embutido no prompt.
- Texto entre aspas é literal. Adjetivo de qualidade sem âncora ("lindo", "premium", "moderno") é proibido: descreva luz física, materiais, ângulo de câmera e paleta em hex.
- Todo pedido possui o bloco `evitar` com núcleo anti-IA + cauda específica de numismática e composição.
- Passagem obrigatória pelos 4 portões: (1) Decisão, (2) Convergência, (3) Física e Legibilidade, (4) Entrega e Otimização.
