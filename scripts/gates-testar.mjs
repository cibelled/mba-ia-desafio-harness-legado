// npm run gates:testar [-- G4 --completo]: planta as violações do kit-gates/ e de gates/violacoes/ e confere se são barradas.
// Reaproveita o verificar.sh do kit sem alterá-lo: ele procura as violações na pasta em que está, então cada
// lote ganha uma cópia dele. Os lotes rodam em clones temporários do último commit; a sua árvore não é tocada.
// Cada violação roda só as ferramentas da sua regra; com --completo, o comando de gates inteiro, bem mais lento.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { executar, raiz, rodar } from './copia.mjs'
import { PASTAS_NPM } from './dependencias.mjs'

// O kit só sabe acrescentar em "dependencies". Uma violação que planta <pasta>/dev-dependencia.txt
// ("nome versão") pede a mesma coisa em devDependencies, só enquanto os gates rodam.
function gatesComDevDependency() {
  const desfazer = []
  let codigo = 1
  try {
    for (const pasta of ['api', 'web']) {
      const pedido = path.join(pasta, 'dev-dependencia.txt')
      if (!fs.existsSync(pedido)) continue
      const [nome, versao] = fs.readFileSync(pedido, 'utf8').trim().split(' ')
      const arquivo = path.join(pasta, 'package.json')
      const original = fs.readFileSync(arquivo)
      desfazer.push(() => fs.writeFileSync(arquivo, original))
      const pacote = JSON.parse(original)
      pacote.devDependencies[nome] = versao
      fs.writeFileSync(arquivo, JSON.stringify(pacote, null, 2) + '\n')
    }
    codigo = spawnSync('npm', ['run', 'gates', '--', ...process.argv.slice(3)], { stdio: 'inherit' }).status ?? 1
  } finally {
    for (const f of desfazer) f()
  }
  process.exit(codigo)
}

if (process.argv[2] === '--rodar-gates') gatesComDevDependency()

const git = async (...args) => {
  const { codigo, saida } = await rodar('git', args)
  if (codigo !== 0) throw new Error(`git ${args[0]} falhou:\n${saida}`)
  return saida
}

executar(async () => {
  const args = process.argv.slice(2)
  const completo = args.includes('--completo')
  const regra = args.find((a) => a !== '--completo')?.toUpperCase()
  const regraDa = (v) => fs.readFileSync(path.join(v, 'manifesto'), 'utf8').match(/^regra=(\S+)/m)?.[1]
  if (await git('status', '--porcelain')) throw new Error('faça commit antes: o teste roda sobre o último commit e ignoraria o que está pendente')

  const violacoes = ['kit-gates/violacoes', 'gates/violacoes'].flatMap((pasta) =>
    fs
      .readdirSync(path.join(raiz, pasta))
      .map((nome) => path.join(raiz, pasta, nome))
      .filter((v) => fs.existsSync(path.join(v, 'manifesto')))
      .filter((v) => !regra || regraDa(v) === regra),
  )
  if (violacoes.length === 0) throw new Error(`nenhuma violação para ${regra}`)

  const temporaria = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-gates-testar-')))
  process.on('exit', () => fs.rmSync(temporaria, { recursive: true, force: true }))

  // Lotes pequenos e de uma regra só, distribuídos entre alguns clones.
  const lotes = Object.entries(Object.groupBy(violacoes, regraDa)).flatMap(([id, lista]) =>
    Array.from({ length: Math.ceil(lista.length / 6) }, (_, i) => ({ id, violacoes: lista.slice(i * 6, i * 6 + 6) })),
  )
  const trabalhadores = Math.min(lotes.length, Math.max(1, Math.floor(os.availableParallelism() / (completo ? 4 : 2))))
  console.log(`${violacoes.length} violações em ${lotes.length} lotes, ${trabalhadores} por vez`)

  const inicio = Date.now()
  const saidas = []
  const fila = lotes.map((lote, n) => ({ ...lote, n }))
  await Promise.all(
    Array.from({ length: trabalhadores }, async (_, i) => {
      const clone = path.join(temporaria, `clone-${i}`)
      await git('clone', '-q', raiz, clone)
      for (const pasta of PASTAS_NPM) fs.symlinkSync(path.join(raiz, pasta, 'node_modules'), path.join(clone, pasta, 'node_modules'))
      for (let lote = fila.shift(); lote; lote = fila.shift()) {
        const kit = path.join(temporaria, `kit-${lote.n}`)
        fs.mkdirSync(path.join(kit, 'violacoes'), { recursive: true })
        fs.copyFileSync(path.join(raiz, 'kit-gates/verificar.sh'), path.join(kit, 'verificar.sh'))
        for (const v of lote.violacoes) fs.cpSync(v, path.join(kit, 'violacoes', path.basename(v)), { recursive: true })
        const comando = `node scripts/gates-testar.mjs --rodar-gates${completo ? '' : ` ${lote.id}`}`
        saidas.push({ id: lote.id, ...(await rodar('bash', [path.join(kit, 'verificar.sh'), clone, comando])) })
      }
    }),
  )

  const texto = saidas.map((s) => s.saida).join('\n')
  const resultados = [...texto.matchAll(/^\[\d+\/\d+\] (\S+) \.\.\. (.*)$/gm)].map(([, nome, resultado]) => ({ nome, resultado }))
  for (const { nome, resultado } of resultados.sort((a, b) => a.nome.localeCompare(b.nome))) console.log(`${nome} ... ${resultado}`)

  const barradas = resultados.filter((r) => r.resultado.startsWith('barrada')).length
  const vermelhas = [...new Set(saidas.filter((s) => !s.saida.includes('Linha de base: gates passaram')).map((s) => (completo ? 'todas' : s.id)))].sort()
  console.log(`\n${barradas} de ${violacoes.length} barradas em ${Math.round((Date.now() - inicio) / 1000)}s.`)
  console.log(`Linha de base: ${vermelhas.length === 0 ? 'os gates passaram' : `os gates FALHARAM sem violação plantada (${vermelhas.join(', ')}), então o resultado ainda não vale`}.`)
  const logs = [...texto.matchAll(/^Logs: (.*)$/gm)].map((m) => m[1])
  if (logs.length > 0) console.log(`Logs: ${logs.join(' ')}`)
  if (barradas !== violacoes.length || saidas.some((s) => s.codigo !== 0)) {
    if (resultados.length !== violacoes.length) console.log(texto)
    throw new Error('o teste dos gates não passou')
  }
})
