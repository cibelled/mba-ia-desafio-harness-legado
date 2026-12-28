// npm run subir: deixa banco, API, worker e front desta cópia no ar. Pode rodar de novo à vontade.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import {
  compose, espera, executar, gravarAtomico, gravarEstado, lerEstado, pastas, prepararPastas, projeto, raiz, rodar, travarCopia,
} from './copia.mjs'
import { escolherPortas } from './portas.mjs'
import { PAPEIS, arquivoLog, encerrar, fimDoLog, iniciar, processosDaCopia } from './processos.mjs'

const etapa = (texto) => console.log(`- ${texto}`)
const hash = (conteudo) => createHash('sha256').update(conteudo).digest('hex')

async function exigir(oQue, promessa) {
  const { codigo, saida } = await promessa
  if (codigo !== 0) throw new Error(`${oQue} falhou (código ${codigo}):\n${saida.trimEnd().split('\n').slice(-30).join('\n')}`)
  return saida
}

// O hash do lockfile fica dentro do node_modules: some junto com ele e não existe se o npm ci foi interrompido.
const marcaDoLock = (pasta) => path.join(raiz, pasta, 'node_modules', '.balcao-lock')
const hashDoLock = (pasta) => hash(fs.readFileSync(path.join(raiz, pasta, 'package-lock.json')))

function precisaInstalar(pasta) {
  try {
    return fs.readFileSync(marcaDoLock(pasta), 'utf8') !== hashDoLock(pasta)
  } catch {
    return true
  }
}

async function instalar(pasta) {
  await exigir(
    `npm ci em ${pasta}/`,
    rodar('npm', ['ci', '--include=dev', '--no-audit', '--no-fund'], { cwd: path.join(raiz, pasta), log: arquivoLog('npm') }),
  )
  fs.writeFileSync(marcaDoLock(pasta), hashDoLock(pasta))
}

// Muda quando o código que o processo carregou muda. O front fica só com a config: o Vite recarrega o resto.
function assinatura(caminhos, env) {
  const partes = [JSON.stringify(env)]
  const visitar = (caminho) => {
    if (fs.statSync(caminho).isDirectory()) {
      for (const nome of fs.readdirSync(caminho).sort()) visitar(path.join(caminho, nome))
    } else if (!caminho.endsWith('.test.ts')) {
      partes.push(caminho, hash(fs.readFileSync(caminho)))
    }
  }
  for (const caminho of caminhos) visitar(path.join(raiz, caminho))
  return hash(partes.join('\n'))
}

async function responde(url, conferir) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) })
    return res.ok && conferir(await res.text())
  } catch {
    return false
  }
}

const apiNoAr = (portas) =>
  responde(`http://localhost:${portas.api}/api/health`, (corpo) => corpo.includes('"status":"ok"') && corpo.includes('"db":"ok"'))
const webNoAr = (portas) => responde(`http://localhost:${portas.web}/`, (corpo) => corpo.includes('<div id="root">'))

async function esperarNoAr(portas) {
  const limite = Date.now() + 60_000
  for (;;) {
    // Vida antes da resposta: outro programa na mesma porta não pode passar pelo nosso processo.
    const processos = await processosDaCopia()
    const morto = PAPEIS.find((papel) => processos[papel].length === 0)
    if (morto) throw new Error(`${morto} não ficou no ar. Fim de ${arquivoLog(morto)}:\n${fimDoLog(morto)}`)
    const [api, web] = await Promise.all([apiNoAr(portas), webNoAr(portas)])
    const worker = fimDoLog('worker', Infinity).includes('worker de triagem rodando')
    if (api && web && worker) return processos
    if (Date.now() > limite) {
      const parado = !api ? 'api' : !web ? 'web' : 'worker'
      throw new Error(`${parado} não respondeu em 60 segundos. Fim de ${arquivoLog(parado)}:\n${fimDoLog(parado)}`)
    }
    await espera(300)
  }
}

executar(async () => {
  await travarCopia()
  prepararPastas()
  const estado = lerEstado() ?? { portas: {}, pids: {}, assinaturas: {} }
  console.log(`Subindo o Balcão em ${raiz}`)
  for (const log of ['npm', 'banco', 'docker']) fs.rmSync(arquivoLog(log), { force: true })

  // Portas
  const antes = await processosDaCopia()
  const { codigo, saida } = await compose(['port', 'db', '5432'])
  const portaDoContainer = codigo === 0 ? Number(saida.trim().split('\n').at(-1).split(':').at(-1)) : 0
  const nossas = new Set(['api', 'web'].filter((papel) => antes[papel].length === 1))
  const atuais = { ...estado.portas }
  if (portaDoContainer) {
    atuais.db = portaDoContainer
    nossas.add('db')
  }
  const portas = await escolherPortas(['db', 'api', 'web'], atuais, nossas)

  // Ambiente de cada processo
  const urls = {
    api: `http://localhost:${portas.api}`,
    web: `http://localhost:${portas.web}`,
    banco: `postgresql://balcao:balcao@127.0.0.1:${portas.db}/balcao`,
  }
  const envApi = {
    NODE_ENV: 'development',
    DATABASE_URL: urls.banco,
    JWT_SECRET: 'dev-secret',
    AI_MODE: 'fake',
    UPLOAD_DIR: pastas.anexos,
    PORT: String(portas.api),
    CORS_ORIGIN: urls.web,
    TRIAGE_INTERVAL_MS: '2000',
  }
  const envWeb = { WEB_PORT: String(portas.web), VITE_API_URL: urls.api }
  const linhas = Object.entries({ ...envApi, ...envWeb }).map(([nome, valor]) => `${nome}=${JSON.stringify(valor)}`)
  gravarAtomico(path.join(pastas.base, 'env'), linhas.join('\n') + '\n')

  // O que já está no ar, saudável e com o código atual continua como está
  const assinaturas = {
    api: assinatura(['api/src', 'api/prisma', 'api/package-lock.json', 'api/tsconfig.json'], envApi),
    web: assinatura(['web/vite.config.ts', 'web/package-lock.json'], envWeb),
  }
  const instalarPastas = ['api', 'web'].filter(precisaInstalar)
  const unico = (papel) => antes[papel].length === 1
  const manterApi =
    !instalarPastas.includes('api') && unico('api') && unico('worker') && estado.assinaturas.api === assinaturas.api && (await apiNoAr(portas))
  const manterWeb = !instalarPastas.includes('web') && unico('web') && estado.assinaturas.web === assinaturas.web && (await webNoAr(portas))
  const reiniciar = [...(manterApi ? [] : ['api', 'worker']), ...(manterWeb ? [] : ['web'])]

  // Antes do npm ci e do prisma generate, que mexem no node_modules que esses processos usam
  await encerrar(reiniciar, estado.pids)
  const pids = Object.fromEntries(PAPEIS.filter((papel) => !reiniciar.includes(papel)).map((papel) => [papel, antes[papel][0]]))
  gravarEstado({ portas, pids, assinaturas })

  etapa(instalarPastas.length > 0 ? `Postgres e npm ci (${instalarPastas.join(', ')})` : 'Postgres')
  const resultados = await Promise.allSettled([
    exigir('docker compose up', compose(['up', '-d', '--wait', '--wait-timeout', '120'], { porta: portas.db, log: arquivoLog('docker') })),
    ...instalarPastas.map(instalar),
  ])
  const falha = resultados.find((r) => r.status === 'rejected')
  if (falha) throw falha.reason

  const prisma = (...args) =>
    rodar(process.execPath, ['node_modules/prisma/build/index.js', ...args], {
      cwd: path.join(raiz, 'api'),
      env: { ...envApi, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
      log: arquivoLog('banco'),
    })
  etapa('Migrations e seed')
  if (!manterApi) await exigir('prisma generate', prisma('generate'))
  await exigir('prisma migrate deploy', prisma('migrate', 'deploy'))
  await exigir(
    'seed',
    rodar(process.execPath, ['--import', 'tsx', 'prisma/seed.ts'], { cwd: path.join(raiz, 'api'), env: envApi, log: arquivoLog('banco') }),
  )

  etapa(reiniciar.length > 0 ? `Iniciando ${reiniciar.join(', ')}` : 'API, worker e front já estavam no ar')
  try {
    for (const papel of reiniciar) {
      pids[papel] = iniciar(papel, papel === 'web' ? envWeb : envApi).pid
      gravarEstado({ portas, pids, assinaturas })
    }
    await esperarNoAr(portas)
  } catch (err) {
    await encerrar(reiniciar, pids)
    throw err
  }

  console.log(`
Balcão no ar (${projeto})
  API:    ${urls.api}
  Front:  ${urls.web}
  Banco:  ${urls.banco}
  Anexos: ${pastas.anexos}
  Logs:   ${pastas.logs}`)
})
