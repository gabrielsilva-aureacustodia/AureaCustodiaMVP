---
name: assets-web
description: Criação, revisão técnica numismática e pós-processamento de ativos visuais do Real Olímpico (renders de moedas comemorativas brasileiras, macros de relevo, texturas, cofres de custódia física, frames de animação, spots vetoriais e OG).
---

# assets-web (Real Olímpico)

## 1. Mapeamento de Ativos e Técnica de Execução
| Ativo / Necessidade | Técnica de Execução | Pós-processamento e Saída |
|---|---|---|
| Renders de moedas comemorativas ("Bandeira" e "Direitos Humanos", anverso/reverso) | Modelo de imagem fotorrealista (4K), referências reais de `public/moedas/` | Fundo recortado alfa (`recortar_fundo.sh`), WebP/AVIF em 640/960/1440/1920 |
| Macro de relevo numismático e serrilha | Modelo macro focal rasante, controle fino de textura metálica | WebP/AVIF em 640/960/1440/1920 |
| Composição cenográfica de cofre/custódia física | Perspectiva de cofre de alta segurança, iluminação dramática, sem pessoas | WebP/AVIF em 640/960/1440/1920, reservando espaço lateral para texto |
| Texturas e fundos institucionais (claro e escuro) | Padrões sutis de segurança, guilloché ou micro-malha de metal | WebP/AVIF em várias larguras, contraste WCAG AA preservado |
| Frames de animação (giro e brilho de relevo) | Geração seriada com semente/luz/câmera travadas em passos angulares precisos | Sequência numerada (`giro-0001.webp`...) e metadados de FPS |
| Imagem Open Graph (1200x630) | Composição horizontal 16:9, metade esquerda lisa para injeção de título HTML | WebP/PNG 1200×630 |
| Ilustrações de tutorial, onboarding e empty states | Estilo flat spot minimalista ou linha técnica, máximo 5 tons | Vetorização via `vetorizar.py` + otimização SVGO, `<title>` semântico |
| Ilustrações de sistema para painel admin | Linhas isométricas ou diagramas discretos de custódia e auditoria | SVG ou WebP discreto |

## 2. Anatomia Obrigatória do Pedido JSON
Todo pedido deve residir em `docs/polimento/assets/pedidos/<grupo>-<nome>.json` com:
1. `nome`: identificador semântico único.
2. `modelo`: ex. `gemini-3-pro-image` para alta fidelidade metálica ou `gemini-nano-banana-2.1`.
3. `proporcao`: ex. `1:1`, `16:9`, `4:3`.
4. `tamanho`: `"4K"`.
5. `prompt`: 8 blocos (o que é, assunto, composição/reserva de HTML, cenário/objetos, luz física por comportamento, tratamento metálico e paleta, registro, evitar).
6. `referencias`: lista de caminhos relativos ou absolutos das fotos oficiais das moedas e guias de estilo.
7. `evitar`: núcleo fixo anti-IA + cauda estrita (sem anéis olímpicos, sem marcas de terceiros, sem logos, sem textos fictícios, sem dedos/rostos, sem distorção do desenho oficial da moeda).

## 3. Entrega e Higiene
- Saída organizada em `public/visuais/<grupo>/`.
- Um `.json` de auditoria para cada ativo gerado.
- `public/visuais/README.md` como catálogo mestre com tags de destino (Frente 3 Landing, Frente 4 Plataforma, Frente 5 Admin).
- NENHUM arquivo > 5 MB na worktree (originais pesados arquivados no Google Drive).
- NUNCA commitar: o orquestrador faz o commit no merge.
