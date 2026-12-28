// Identidade, pastas e estado desta cópia. Tudo deriva do caminho real da raiz.
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const raiz = fs.realpathSync.native(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))

const apelido = path.basename(raiz).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24)
export const projeto = ['balcao', apelido, createHash('sha256').update(raiz).digest('hex').slice(0, 10)]
  .filter(Boolean)
  .join('-')

const base = path.join(raiz, '.balcao')
export const pastas = { base, logs: path.join(base, 'logs'), anexos: path.join(base, 'anexos') }
const arquivoEstado = path.join(base, 'estado.json')

// Pasta da máquina, comum a todas as cópias do mesmo usuário. Não usa TMPDIR, que muda de shell para shell.
const compartilhada = `/tmp/balcao-${process.getuid()}`

export const espera = (ms) => new Promise((r) => setTimeout(r, ms))
export const nomeUnico = () => `${process.pid}-${randomBytes(4).toString('hex')}`

export function pastaCompartilhada(nome) {
  const pasta = path.join(compartilhada, nome)
  fs.mkdirSync(pasta, { recursive: true, mode: 0o700 })
  return pasta
}

export function gravarAtomico(arquivo, conteudo) {
  const temporario = `${arquivo}.${nomeUnico()}.tmp`
  fs.writeFileSync(temporario, conteudo)
  fs.renameSync(temporario, arquivo)
}

// Só o que as ferramentas precisam para rodar. O resto do shell (PORT, DATABASE_URL, AI_MODE,
// NODE_ENV, NODE_OPTIONS, COMPOSE_*...) não chega a nenhum processo.
const PERMITIDAS = [
  'PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'TZ', 'TMPDIR',
  'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'no_proxy', 'NODE_EXTRA_CA_CERTS',
  'DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_CONFIG', 'DOCKER_CERT_PATH', 'DOCKER_TLS_VERIFY',
  'XDG_RUNTIME_DIR', 'XDG_CONFIG_HOME', 'SSH_AUTH_SOCK',
]

export function ambiente(extra = {}) {
  const limpo = {}
  for (const nome of PERMITIDAS) if (process.env[nome] !== undefined) limpo[nome] = process.env[nome]
  return { ...limpo, ...extra }
}

// Roda um comando até o fim, com a saída no log, e devolve { codigo, saida, stdout }. "saida" junta stdout e stderr.
export function rodar(comando, args, { cwd = raiz, env = {}, log, timeout } = {}) {
  return new Promise((resolve) => {
    const filho = spawn(comando, args, { cwd, env: ambiente(env), stdio: ['ignore', 'pipe', 'pipe'], timeout })
    let saida = ''
    let stdout = ''
    const guardar = (pedaco) => {
      saida += pedaco
      if (log) fs.appendFileSync(log, pedaco)
    }
    filho.stdout.setEncoding('utf8').on('data', (pedaco) => {
      stdout += pedaco
      guardar(pedaco)
    })
    filho.stderr.setEncoding('utf8').on('data', guardar)
    filho.on('error', (err) => resolve({ codigo: 127, saida: `${saida}${comando}: ${err.message}\n`, stdout }))
    filho.on('close', (codigo) => resolve({ codigo: codigo ?? 1, saida, stdout }))
  })
}

export function compose(args, { porta, log } = {}) {
  return rodar('docker', ['compose', '-p', projeto, '--project-directory', raiz, '-f', path.join(raiz, 'docker-compose.yml'), ...args], {
    env: porta ? { BALCAO_DB_PORT: String(porta) } : {},
    log,
  })
}

// Estado gravado por outra raiz (pasta copiada ou movida) não vale aqui.
export function lerEstado() {
  let estado
  try {
    estado = JSON.parse(fs.readFileSync(arquivoEstado, 'utf8'))
  } catch {
    return null
  }
  return estado?.raiz === raiz ? estado : null
}

export function gravarEstado(estado) {
  gravarAtomico(arquivoEstado, JSON.stringify({ raiz, projeto, ...estado }, null, 2) + '\n')
}

export function prepararPastas() {
  // Os anexos que vieram junto de uma pasta copiada são da outra cópia: saem do caminho sem ser apagados.
  if (fs.existsSync(arquivoEstado) && !lerEstado()) {
    if (fs.existsSync(pastas.anexos)) fs.renameSync(pastas.anexos, path.join(base, `anexos-de-outra-copia-${Date.now()}`))
    fs.rmSync(pastas.logs, { recursive: true, force: true })
    fs.rmSync(path.join(base, 'env'), { force: true })
    fs.rmSync(arquivoEstado)
    console.log('Estado de outra pasta descartado: esta cópia ganha portas, banco e anexos próprios.')
  }
  for (const pasta of Object.values(pastas)) fs.mkdirSync(pasta, { recursive: true })
}

export function pidVivo(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err.code === 'EPERM'
  }
}

// Cada processo escreve primeiro o seu arquivo e só depois lê os dos outros: de dois simultâneos,
// pelo menos um vê o outro e recua. Dispensa flock, e arquivo de processo morto é ignorado.
export function anunciar(pasta) {
  const meu = path.join(pasta, nomeUnico())
  const apagar = () => fs.rmSync(meu, { force: true })
  process.on('exit', apagar)
  return {
    escrever: (dados) => gravarAtomico(meu, JSON.stringify(dados)),
    apagar,
    outros() {
      const lista = []
      for (const nome of fs.readdirSync(pasta)) {
        const arquivo = path.join(pasta, nome)
        if (arquivo === meu || nome.endsWith('.tmp')) continue
        if (!pidVivo(Number(nome.split('-')[0]))) {
          fs.rmSync(arquivo, { force: true })
          continue
        }
        try {
          lista.push(JSON.parse(fs.readFileSync(arquivo, 'utf8')))
        } catch {
          // O dono apagou o arquivo entre a listagem e a leitura.
        }
      }
      return lista
    },
  }
}

// Uma subida ou derrubada por vez na mesma cópia. Vale até o processo sair.
export async function travarCopia() {
  const pasta = pastaCompartilhada(`trava-${projeto}`)
  const anuncio = anunciar(pasta)
  const limite = Date.now() + 10 * 60_000
  let avisou = false
  for (;;) {
    anuncio.escrever({})
    if (anuncio.outros().length === 0) return
    anuncio.apagar()
    if (!avisou) console.log('Outra subida ou derrubada desta cópia está em andamento; esperando...')
    avisou = true
    if (Date.now() > limite) throw new Error(`a outra subida ou derrubada desta cópia não terminou em 10 minutos. Se nenhuma estiver rodando, apague ${pasta}`)
    await espera(200 + Math.random() * 800)
  }
}

export function executar(principal) {
  // Sair por process.exit garante a limpeza dos anúncios também no Ctrl+C.
  for (const [sinal, codigo] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sinal, () => process.exit(codigo))
  principal().then(
    () => process.exit(0),
    (err) => {
      console.error(`\nERRO: ${err.message}`)
      process.exit(1)
    },
  )
}
