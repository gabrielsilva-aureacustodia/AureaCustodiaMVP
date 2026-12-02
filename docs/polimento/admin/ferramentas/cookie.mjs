// Cookie de sessão do servidor local sem banco (SESSION_SECRET de teste, fixo no lançador). Uso: node cookie.mjs <email>
import { createHmac } from 'node:crypto'
const email = process.argv[2]
const p = Buffer.from(email).toString('base64url')
console.log(`${p}.${createHmac('sha256', 'teste-local-admin-sem-banco-nao-e-segredo').update(p).digest('hex')}`)
