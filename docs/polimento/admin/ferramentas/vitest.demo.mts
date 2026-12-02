// Config só para gerar o estado de demonstração (ver gerar-estado-demo.test.ts). Rodar na raiz da worktree:
//   DEMO_SAIDA=<arquivo.json> npx vitest run --config docs/polimento/admin/ferramentas/vitest.demo.mts
import { resolve } from 'node:path'

import { defineConfig } from 'vitest/config'

const raiz = resolve(import.meta.dirname, '../../../..')

export default defineConfig({
  root: raiz,
  resolve: { alias: { '@': resolve(raiz, 'src') } },
  test: { include: ['docs/polimento/admin/ferramentas/gerar-estado-demo.test.ts'], environment: 'node' },
})
