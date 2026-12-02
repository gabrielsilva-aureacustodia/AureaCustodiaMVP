// Sobe o next dev da worktree do admin SEM banco e SEM integrações reais (memória), para clicar em ações
// sem tocar o Supabase de produção, os Correios, o Mercado Pago nem a Sefin. Variável vazia no processo
// não é sobrescrita pelo .env.local (o @next/env só preenche o que está undefined).
// Uso (na raiz da worktree do admin): node docs/polimento/admin/ferramentas/dev-sem-banco.mjs → http://127.0.0.1:3105
// (127.0.0.1 e não localhost: outro app em outra porta de localhost sobrescreve o cookie de sessão).
// Entrar: node docs/polimento/admin/ferramentas/cookie.mjs gabrielsilva@testeaurea.com.br e gravar o valor no cookie
// aurea_session. O segredo e a lista de admins abaixo são de TESTE e só valem neste processo.
import { spawn } from 'node:child_process'
const vazias = ['POSTGRES_URL','POSTGRES_URL_DIRECT','DATABASE_URL','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_STORAGE_BUCKET',
  'NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_ANON_KEY','MP_ACCESS_TOKEN','CORREIOS_USUARIO','CORREIOS_CODIGO_ACESSO',
  'CORREIOS_CARTAO_POSTAGEM','CORREIOS_CONTRATO','CORREIOS_DR','NFSE_CERT_PFX_BASE64','NFSE_CERT_SENHA','KV_REST_API_URL','KV_REST_API_TOKEN',
  'UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN','EVOLUTION_API_URL','EVOLUTION_API_KEY','RESEND_API_KEY','VERCEL_OIDC_TOKEN']
const env = { ...process.env, SESSION_SECRET: 'teste-local-admin-sem-banco-nao-e-segredo', AUREA_ADMIN_EMAILS: 'gabrielsilva@testeaurea.com.br' }
for (const k of vazias) env[k] = ''
// Com DEMO_ESTADO=<json do gerar-estado-demo>, a memória nasce com as contas do seed e saques de exemplo.
if (process.env.DEMO_ESTADO) {
  const preload = new URL('./preload-estado-demo.mjs', import.meta.url).href
  env.AUREA_STORE_KEY = 'aurea-admin-demo'
  env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} --import ${preload}`.trim()
}
const p = spawn('npm', ['run', 'dev', '--', '-p', '3105'], { cwd: 'C:/dev/AureaCustodiaMVP-admin', env, stdio: 'inherit', shell: true })
p.on('exit', (c) => process.exit(c ?? 0))
