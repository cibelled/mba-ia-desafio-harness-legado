// R3: o que a documentação cita existe. Confere caminhos e scripts do npm entre crases, em bloco de
// código cercado (```) e em link relativo. O que ela entende e o que ela ignora está em docs/gates.md.
import fs from 'node:fs'
import path from 'node:path'

const LIMITE_DO_AGENTS = 60
const OBRIGATORIOS = ['AGENTS.md', 'CLAUDE.md', 'README.md']
// Histórico: cita de propósito arquivos e comandos que já saíram do repositório.
const FORA = ['docs/incidentes.md']
// Criados pela subida e ignorados pelo Git. Lista fechada: outro nome dentro de .balcao/ é violação.
const CRIADOS_EM_EXECUCAO = ['.balcao', '.balcao/env', '.balcao/logs', '.balcao/anexos']

const EXTENSAO = /\.(?:md|[cm]?[jt]s|[jt]sx|json|ya?ml|sh|css|html|prisma|sql|modelo)$/
const PLACEHOLDER = '\0'

// Devolve [{ linha, texto, bloco }]: cada trecho de código, com um número de bloco para os comandos de um mesmo cercado.
function trechosDeCodigo(texto) {
  const trechos = []
  const prosa = []
  let cerca = null
  let bloco = 0
  texto.split('\n').forEach((conteudo, i) => {
    const marca = conteudo.match(/^[\s>]*(`{3,}|~{3,})(.*)$/)
    if (cerca) {
      if (marca && marca[1].startsWith(cerca) && marca[2].trim() === '') cerca = null
      else trechos.push({ linha: i + 1, texto: conteudo, bloco })
      prosa.push('')
    } else if (marca && !marca[2].includes('`')) {
      cerca = marca[1]
      bloco++
      prosa.push('')
    } else prosa.push(conteudo)
  })
  const corrido = prosa.join('\n')
  const linhaDe = (indice) => corrido.slice(0, indice).split('\n').length
  for (const m of corrido.matchAll(/(?<!`)(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g)) {
    trechos.push({ linha: linhaDe(m.index), texto: m[2].replaceAll('\n', ' '), bloco: ++bloco })
  }
  const links = [...corrido.matchAll(/\]\(\s*<?([^)\s>]+)/g)].map((m) => ({ linha: linhaDe(m.index), alvo: m[1].split('#')[0] }))
  return { trechos, links }
}

// Caminho com * ou placeholder vira expressão regular e precisa casar com algum arquivo ou pasta.
function comoRegex(caminho) {
  const partes = caminho.split(/(\*\*\/|\*\*|\*|\0)/).map((p) => {
    if (p === '**/') return '(?:.*/)?'
    if (p === '**') return '.*'
    if (p === '*' || p === PLACEHOLDER) return '[^/]*'
    return p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
  })
  return new RegExp(`^${partes.join('')}$`)
}

// "versionaveis": arquivos rastreados e novos, sem os ignorados. Arquivo ignorado existe só na máquina de quem o criou.
export function conferirDocs(raiz, versionaveis) {
  const violacoes = []
  const existentes = new Set(CRIADOS_EM_EXECUCAO)
  for (const arquivo of versionaveis) {
    if (!fs.existsSync(path.join(raiz, arquivo))) continue
    for (let c = arquivo; c !== '.'; c = path.posix.dirname(c)) existentes.add(c)
  }
  const existe = (caminho) => {
    if (caminho === '.' || existentes.has(caminho)) return true
    if (!/[*\0]/.test(caminho)) return false
    const regex = comoRegex(caminho)
    return [...existentes].some((e) => regex.test(e))
  }
  const scripts = (pasta) => {
    const arquivo = path.posix.join(pasta, 'package.json')
    return existentes.has(arquivo) ? (JSON.parse(fs.readFileSync(path.join(raiz, arquivo), 'utf8')).scripts ?? {}) : {}
  }

  const docs = [...existentes].filter((a) => /^docs\/.*\.md$/.test(a) && !FORA.includes(a))
  for (const doc of [...OBRIGATORIOS, ...docs]) {
    if (!existentes.has(doc)) {
      violacoes.push({ id: 'R3', arquivo: doc, mensagem: 'documento obrigatório não existe' })
      continue
    }
    const texto = fs.readFileSync(path.join(raiz, doc), 'utf8')
    const acusar = (linha, mensagem) => violacoes.push({ id: 'R3', arquivo: doc, mensagem: `linha ${linha}: ${mensagem}` })
    const total = texto.split('\n').length - (texto.endsWith('\n') ? 1 : 0)
    if (doc === 'AGENTS.md' && total > LIMITE_DO_AGENTS) {
      violacoes.push({ id: 'R3', arquivo: doc, mensagem: `tem ${total} linhas, e o máximo é ${LIMITE_DO_AGENTS}` })
    }

    const { trechos, links } = trechosDeCodigo(texto)
    for (const { linha, alvo } of links) {
      if (!alvo || /^[a-z][a-z\d+.-]*:/i.test(alvo)) continue
      const caminho = path.posix.join(path.posix.dirname(doc), alvo).replace(/\/$/, '')
      if (!existe(caminho)) acusar(linha, `link para caminho que não existe: ${caminho}`)
    }

    let blocoAtual = 0
    let pasta = '.'
    let pilha = []
    let copiados = new Set()
    for (const { linha, texto: codigo, bloco } of trechos) {
      if (bloco !== blocoAtual) {
        blocoAtual = bloco
        pasta = '.'
        pilha = []
        copiados = new Set()
      }
      const mostrar = (p) => p.replaceAll(PLACEHOLDER, '<...>')
      // null: fora do repositório ou não é caminho deste projeto, e não há o que conferir.
      const resolver = (palavra) => {
        if (/^[/~$]/.test(palavra) || palavra.startsWith(PLACEHOLDER)) return null
        const caminho = path.posix.join(pasta, palavra).replace(/\/$/, '')
        return caminho.startsWith('..') ? null : caminho
      }
      const conferirCaminho = (palavra) => {
        const caminho = resolver(palavra)
        if (caminho && !copiados.has(caminho) && !existe(caminho)) acusar(linha, `caminho que não existe: ${mostrar(caminho)}`)
      }

      const palavras = codigo
        .replace(/<[^<>\s][^<>\n]*>/g, PLACEHOLDER)
        .replace(/["'`,]/g, ' ')
        .replace(/&&|\|\||[;|()]/g, ' $& ')
        .split(/\s+/)
        .filter(Boolean)
      const comandos = [[]]
      for (const palavra of palavras) {
        if (/^(?:&&|\|\||[;|()])$/.test(palavra)) comandos.push([palavra], [])
        else comandos.at(-1).push(palavra)
      }
      for (const comando of comandos) {
        if (comando[0] === '(') pilha.push(pasta)
        if (comando[0] === ')') pasta = pilha.pop() ?? pasta
        const nomes = comando.map((p) => p.replace(/^(?:-{0,2}[\w-]+)=/, '').replace(/[.:!?]+$/, '').replace(/:\d+$/, ''))
        if (comando[0] === 'cd' && nomes[1]) {
          const destino = resolver(nomes[1])
          conferirCaminho(nomes[1])
          // Fora do repositório é outra cópia dele (uma worktree): vale a raiz.
          pasta = destino ?? '.'
          continue
        }
        // O destino de um cp passa a existir para o resto do bloco, desde que a pasta exista.
        if (comando[0] === 'cp' && nomes.length === 3) {
          const destino = resolver(nomes[2])
          if (destino && existe(path.posix.dirname(destino))) copiados.add(destino)
        }
        nomes.forEach((nome, i) => {
          if (/^@|:\/\//.test(nome)) return
          if (/^-/.test(comando[i]) && !comando[i].includes('=')) return
          if (/^\.+$/.test(nome) || !(nome.includes('/') || EXTENSAO.test(nome) || nome.startsWith('.'))) return
          conferirCaminho(nome)
        })
        for (let i = comando.indexOf('npm'); i >= 0 && i < comando.length; i = proximo(comando, i)) {
          const chamada = lerNpm(comando.slice(i + 1, proximo(comando, i)))
          if (!chamada || chamada.script.includes(PLACEHOLDER)) continue
          const onde = path.posix.join(pasta, chamada.prefixo)
          if (!Object.hasOwn(scripts(onde), chamada.script)) {
            acusar(linha, `script do npm que não existe em ${path.posix.join(onde, 'package.json')}: ${chamada.script}`)
          }
        }
      }
    }
  }
  return violacoes
}

function proximo(comando, i) {
  const j = comando.indexOf('npm', i + 1)
  return j < 0 ? comando.length : j
}

// npm [opções] run <script>, e os atalhos npm test e npm start.
function lerNpm(args) {
  const soltos = []
  let prefixo = '.'
  for (let i = 0; i < args.length && args[i] !== '--'; i++) {
    if (args[i] === '--prefix' || args[i] === '-C') prefixo = args[++i] ?? '.'
    else if (args[i].startsWith('--prefix=')) prefixo = args[i].slice('--prefix='.length)
    else if (!args[i].startsWith('-')) soltos.push(args[i].replace(/[.:!?]+$/, ''))
  }
  const [acao, nome] = soltos
  if (acao === 'run' || acao === 'run-script') return nome ? { prefixo, script: nome } : null
  if (acao === 'test' || acao === 't') return { prefixo, script: 'test' }
  if (acao === 'start') return { prefixo, script: 'start' }
  return null
}
