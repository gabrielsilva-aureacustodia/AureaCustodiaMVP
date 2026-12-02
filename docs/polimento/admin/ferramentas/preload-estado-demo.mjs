// Carregado por NODE_OPTIONS=--import em cada processo do `next dev` do servidor de teste: põe o estado de
// demonstração (DEMO_ESTADO, gerado por gerar-estado-demo.test.ts) no mapa global que o store em memória
// lê (`globalThis.__aureaMemoryStore__`, src/server/store/memory.ts), na chave AUREA_STORE_KEY do processo.
// Só leitura de arquivo local: nada sai da máquina e nada do projeto é alterado.
import { readFileSync } from 'node:fs'

const arquivo = process.env.DEMO_ESTADO
const chave = process.env.AUREA_STORE_KEY
if (arquivo && chave) {
  const mapa = (globalThis.__aureaMemoryStore__ ??= new Map())
  if (!mapa.has(chave)) mapa.set(chave, readFileSync(arquivo, 'utf8'))
}
