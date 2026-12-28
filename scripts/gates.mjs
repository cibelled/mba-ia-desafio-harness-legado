// npm run gates [-- G1 G2 ...]: roda todas as verificações e termina com uma linha por violação.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { conferirDocs } from '../gates/regras-docs.mjs'
import { enderecoFixo } from '../gates/regras-eslint.mjs'
import { raiz, rodar } from './copia.mjs'
import { PASTAS_NPM, precisaInstalar, semNodeModules } from './dependencias.mjs'

const CODIGO = /\.(?:[cm]?[jt]s|[jt]sx)$/
const LIMITE = 3 * 60_000

const relativo = (arquivo) => path.relative(raiz, path.resolve(raiz, arquivo)).split(path.sep).join('/')
const umaLinha = (texto) => String(texto ?? '').replace(/\x1b\[[0-9;]*m/g, '').trim().split('\n')[0].trim()
function primeiroErro(texto) {
  // O ESLint abre com duas linhas que não dizem a causa.
  const linhas = texto.split('\n').map(umaLinha).filter((linha) => linha && !/^(?:Oops!|ESLint: \d)/.test(linha))
  return linhas.find((linha) => /error|erro|cannot|could not|invalid/i.test(linha)) ?? linhas[0] ?? 'sem saída'
}
// Sem cor: o texto das ferramentas é interpretado, e o Vitest colore mesmo fora de um terminal.
const ferramenta = (caminho, args, opcoes) =>
  rodar(process.execPath, [path.join(raiz, caminho), ...args], { timeout: LIMITE, env: { NO_COLOR: '1' }, ...opcoes })

function listar(pasta) {
  const lista = []
  for (const item of fs.readdirSync(path.join(raiz, pasta), { withFileTypes: true })) {
    const caminho = `${pasta}/${item.name}`
    if (item.name === 'node_modules' || caminho === 'api/dist' || caminho === 'web/dist') continue
    if (item.isDirectory()) lista.push(...listar(caminho))
    else lista.push(caminho)
  }
  return lista
}

const arquivos = [...listar('api'), ...listar('web')]
const codigo = arquivos.filter((a) => CODIGO.test(a))

// Arquivo que a ferramenta não viu é violação: exclusão em configuração não desliga uma regra em silêncio.
const naoVistos = (esperados, vistos, id, oQue) =>
  esperados.filter((a) => !vistos.has(a)).map((a) => ({ id, arquivo: a, mensagem: `arquivo fora da verificação: ${oQue}` }))

async function tsc(projeto) {
  const [pasta] = projeto.split('/')
  const { codigo, saida } = await ferramenta(
    `${pasta}/node_modules/typescript/bin/tsc`,
    ['-p', projeto, '--noEmit', '--incremental', 'false', '--pretty', 'false', '--listFiles'],
  )
  const violacoes = []
  const vistos = new Set()
  for (const linha of saida.split('\n')) {
    const erro = linha.match(/^(?:(.+?)\((\d+),\d+\): )?error (TS\d+: .*)$/)
    if (erro) violacoes.push({ id: 'G1', arquivo: erro[1] ? relativo(erro[1]) : projeto, mensagem: erro[2] ? `linha ${erro[2]}: ${erro[3]}` : erro[3] })
    else if (path.isAbsolute(linha.trim())) vistos.add(relativo(linha.trim()))
  }
  return { codigo, saida, violacoes, vistos }
}

const VERIFICACOES = [
  {
    ids: ['G1'],
    config: 'api/tsconfig.json',
    nome: 'tsc',
    async rodar() {
      const projetos = ['api/tsconfig.json', 'api/tsconfig.node.json', 'web/tsconfig.json', 'web/tsconfig.node.json']
      const partes = await Promise.all(projetos.map(tsc))
      const violacoes = partes.flatMap((p, i) =>
        p.codigo !== 0 && p.violacoes.length === 0
          ? [{ id: 'G1', arquivo: projetos[i], mensagem: `o tsc saiu com código ${p.codigo}: ${primeiroErro(p.saida)}` }]
          : p.violacoes,
      )
      const vistos = new Set(partes.flatMap((p) => [...p.vistos]))
      return [...violacoes, ...naoVistos(codigo, vistos, 'G1', 'nenhum tsconfig inclui')]
    },
  },
  {
    ids: ['G2', 'G5', 'R2'],
    config: 'eslint.config.mjs',
    nome: 'ESLint',
    async rodar() {
      const { codigo: saiu, saida, stdout } = await ferramenta('node_modules/eslint/bin/eslint.js', ['api', 'web', '--format', 'json', '--max-warnings', '0'])
      const resultados = lerJson(stdout, saida)
      const violacoes = []
      for (const { filePath, messages, suppressedMessages } of resultados) {
        const arquivo = relativo(filePath)
        for (const m of [...messages, ...suppressedMessages]) {
          const prefixo = m.ruleId?.match(/^(g5|r2)\//)?.[1].toUpperCase()
          // Arquivo que nem foi lido não passou em nenhuma das três.
          for (const id of m.fatal ? this.ids : [prefixo ?? 'G2']) {
            violacoes.push({ id, arquivo, mensagem: `linha ${m.line ?? 0}: ${umaLinha(m.message)}${m.ruleId && !prefixo ? ` (${m.ruleId})` : ''}` })
          }
        }
      }
      exigirViolacao(saiu, violacoes, saida)
      // Arquivos que não são código (CSS, JSON) o ESLint não lê.
      for (const arquivo of arquivos) {
        if (!/^(api|web)\/src\/(?!config\/)/.test(arquivo) || CODIGO.test(arquivo)) continue
        fs.readFileSync(path.join(raiz, arquivo), 'utf8').split('\n').forEach((linha, i) => {
          const achado = linha.match(enderecoFixo)
          if (achado) violacoes.push({ id: 'R2', arquivo, mensagem: `linha ${i + 1}: endereço fixo "${achado[0]}" fora de config/` })
        })
      }
      const vistos = new Set(resultados.map((r) => relativo(r.filePath)))
      return [...violacoes, ...this.ids.flatMap((id) => naoVistos(codigo, vistos, id, 'o ESLint não leu'))]
    },
  },
  {
    ids: ['G3'],
    config: 'api/vitest.config.mts',
    nome: 'Vitest',
    async rodar() {
      const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-gates-'))
      try {
        const relatorio = path.join(pasta, 'vitest.json')
        const { codigo: saiu, saida } = await ferramenta(
          'api/node_modules/vitest/vitest.mjs',
          ['run', '--allowOnly=false', '--reporter=default', '--reporter=json', `--outputFile.json=${relatorio}`],
          { cwd: path.join(raiz, 'api') },
        )
        if (!fs.existsSync(relatorio)) throw new Error(`saiu com código ${saiu} sem relatório: ${primeiroErro(saida)}`)
        const { success, testResults } = JSON.parse(fs.readFileSync(relatorio, 'utf8'))
        const violacoes = []
        for (const suite of testResults) {
          const arquivo = relativo(suite.name)
          const ruins = suite.assertionResults.filter((t) => t.status !== 'passed')
          for (const t of ruins) {
            const motivo = t.status === 'failed' ? `falhou: ${umaLinha(t.failureMessages[0])}` : `não rodou (${t.status})`
            violacoes.push({ id: 'G3', arquivo, mensagem: `teste "${umaLinha(t.fullName)}" ${motivo}` })
          }
          // Quebra no import, .only ou arquivo sem teste: o arquivo falha sem nenhum teste falho.
          if (suite.status === 'failed' && !ruins.some((t) => t.status === 'failed')) {
            violacoes.push({ id: 'G3', arquivo, mensagem: `o arquivo falhou: ${umaLinha(suite.message) || 'sem mensagem'}` })
          }
        }
        // Erro não capturado: o JSON do Vitest diz success=true, e só o texto e o código de saída o mostram.
        const naoCapturados = saida.split('⎯ Unhandled Errors ⎯')[1] ?? ''
        if (naoCapturados || ((!success || saiu !== 0) && violacoes.length === 0)) {
          const citados = new Set([...naoCapturados.matchAll(/originated in "([^"]+)" test file/g)].map((m) => `api/${m[1]}`))
          const motivo = naoCapturados.split('\n').find((l) => /^\w*(?:Error|Exception)\b/.test(l)) ?? primeiroErro(saida)
          for (const arquivo of citados.size > 0 ? citados : ['api/src']) {
            violacoes.push({ id: 'G3', arquivo, mensagem: `erro não capturado durante os testes: ${umaLinha(motivo)}` })
          }
        }
        const testes = arquivos.filter((a) => /^api\/src\/.*\.test\.ts$/.test(a))
        return [...violacoes, ...naoVistos(testes, new Set(testResults.map((s) => relativo(s.name))), 'G3', 'o Vitest não rodou')]
      } finally {
        fs.rmSync(pasta, { recursive: true, force: true })
      }
    },
  },
  {
    ids: ['G4', 'G6', 'G7', 'G8', 'G9', 'R1'],
    config: '.dependency-cruiser.cjs',
    nome: 'dependency-cruiser',
    async rodar() {
      const { codigo: saiu, saida, stdout } = await ferramenta('node_modules/dependency-cruiser/bin/dependency-cruiser.mjs', [
        '--config', '.dependency-cruiser.cjs', '--output-type', 'json', ...codigo,
      ])
      const { modules, summary } = lerJson(stdout, saida)
      const violacoes = summary.violations.flatMap(({ rule, from, to, cycle }) => {
        if (rule.name !== 'G9') return [{ id: rule.name, arquivo: from, mensagem: `importa ${to}` }]
        // A ferramenta reporta o ciclo por um arquivo só: cita todos, sempre a partir do mesmo.
        const nomes = cycle.map((c) => c.name)
        const inicio = nomes.indexOf([...nomes].sort()[0])
        const volta = [...nomes.slice(inicio), ...nomes.slice(0, inicio)]
        return volta.map((arquivo) => ({ id: 'G9', arquivo, mensagem: `import circular: ${[...volta, volta[0]].join(' -> ')}` }))
      })
      exigirViolacao(saiu, violacoes, saida)
      const vistos = new Set(modules.map((m) => m.source))
      return [...violacoes, ...this.ids.flatMap((id) => naoVistos(codigo, vistos, id, 'o dependency-cruiser não leu'))]
    },
  },
  ...['api', 'web'].map((pasta) => ({
    ids: ['G10'],
    config: `${pasta}/knip.json`,
    nome: 'knip',
    async rodar() {
      const { codigo: saiu, saida, stdout } = await ferramenta(
        'node_modules/knip/bin/knip.js',
        ['--include', 'files,exports,types,dependencies,devDependencies', '--reporter', 'json', '--no-suppressions', '--no-config-hints'],
        { cwd: path.join(raiz, pasta) },
      )
      const TIPOS = {
        files: () => 'arquivo sem uso',
        exports: (nome) => `export sem uso: ${nome}`,
        types: (nome) => `tipo exportado sem uso: ${nome}`,
        dependencies: (nome) => `dependência declarada sem uso: ${nome}`,
        devDependencies: (nome) => `devDependency declarada sem uso: ${nome}`,
      }
      const violacoes = lerJson(stdout, saida).issues.flatMap((item) =>
        Object.entries(TIPOS).flatMap(([tipo, mensagem]) =>
          (item[tipo] ?? []).map(({ name }) => ({ id: 'G10', arquivo: `${pasta}/${item.file}`, mensagem: mensagem(name) })),
        ),
      )
      exigirViolacao(saiu, violacoes, saida)
      return violacoes
    },
  })),
  {
    ids: ['R3'],
    config: 'gates/regras-docs.mjs',
    nome: 'conferência dos documentos',
    async rodar() {
      const { codigo: saiu, saida, stdout } = await rodar('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { timeout: LIMITE })
      if (saiu !== 0) throw new Error(`git ls-files saiu com código ${saiu}: ${primeiroErro(saida)}`)
      return conferirDocs(raiz, stdout.split('\0').filter(Boolean))
    },
  },
]

function lerJson(stdout, saida) {
  try {
    return JSON.parse(stdout)
  } catch {
    throw new Error(`não devolveu um relatório legível: ${primeiroErro(saida)}`)
  }
}

function exigirViolacao(codigo, violacoes, saida) {
  if (codigo !== 0 && violacoes.length === 0) throw new Error(`saiu com código ${codigo} sem violação interpretada: ${primeiroErro(saida)}`)
}

const TODAS = [...new Set(VERIFICACOES.flatMap((v) => v.ids))].sort((a, b) => a[0].localeCompare(b[0]) || a.slice(1) - b.slice(1))

const nomeDaPasta = (p) => (p === '.' ? 'raiz' : p)

function conferirAmbiente() {
  const faltas = PASTAS_NPM.filter(semNodeModules).map((p) => `node_modules de ${nomeDaPasta(p)} ausente`)
  // Este arquivo só existe depois do prisma generate.
  if (!fs.existsSync(path.join(raiz, 'api/node_modules/.prisma/client/schema.prisma'))) faltas.push('client do Prisma não gerado')
  return faltas
}

const pedidas = process.argv.slice(2).map((id) => id.toUpperCase())
const desconhecidas = pedidas.filter((id) => !TODAS.includes(id))
if (desconhecidas.length > 0) {
  console.error(`Regra desconhecida: ${desconhecidas.join(', ')}. As regras são ${TODAS.join(', ')}.`)
  process.exit(2)
}
const faltas = conferirAmbiente()
if (faltas.length > 0) {
  console.error(`Os gates não rodaram: ${faltas.join('; ')}.\nRode "npm run subir" na raiz e tente de novo.`)
  process.exit(2)
}
// Só avisa: dependência recém-instalada muda o lockfile, e é justamente ela que a G10 precisa listar.
const desatualizadas = PASTAS_NPM.filter(precisaInstalar).map(nomeDaPasta)
if (desatualizadas.length > 0) {
  console.log(`AVISO: node_modules diferente do lockfile em ${desatualizadas.join(', ')}. Os gates rodam assim mesmo; "npm run subir" reinstala.`)
}

const regras = new Set(pedidas.length > 0 ? pedidas : TODAS)
const inicio = Date.now()
const segundos = () => ((Date.now() - inicio) / 1000).toFixed(1)
const verificacoes = VERIFICACOES.filter((v) => v.ids.some((id) => regras.has(id)))
const achadas = await Promise.all(
  verificacoes.map(async (v) => {
    try {
      return await v.rodar()
    } catch (err) {
      // Falha fechado: ferramenta quebrada reprova todas as regras que dependem dela.
      return v.ids.map((id) => ({ id, arquivo: v.config, mensagem: `a ferramenta ${v.nome} falhou: ${umaLinha(err.message)}` }))
    } finally {
      console.log(`${v.nome} (${v.config}): ${segundos()}s`)
    }
  }),
)

// Mensagem de ferramenta ou nome de teste pode conter o ID de outra regra, e a linha tem que citar só a sua.
const linha = ({ id, arquivo, mensagem }) => `${id} ${arquivo} - ${mensagem.replace(/\b[GR][1-9]\d*\b/g, (outro) => (outro === id ? outro : '[regra]'))}`
const linhas = [...new Set(achadas.flat().filter((v) => regras.has(v.id)).map(linha))].sort((a, b) => {
  const ordem = (l) => TODAS.indexOf(l.slice(0, l.indexOf(' ')))
  return ordem(a) - ordem(b) || a.localeCompare(b, 'pt', { numeric: true })
})

if (linhas.length === 0) {
  console.log(`\nGates ok em ${segundos()}s: ${[...regras].join(', ')}`)
} else {
  console.log(`\n${linhas.length} violação(ões) em ${segundos()}s:\n`)
  console.log(linhas.join('\n'))
  process.exitCode = 1
}
