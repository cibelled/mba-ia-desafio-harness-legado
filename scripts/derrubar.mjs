// npm run derrubar: encerra só o que a subida desta cópia iniciou.
// "npm run derrubar -- --limpar" apaga também o banco e os anexos.
import fs from 'node:fs'
import { compose, executar, lerEstado, pastas, projeto, travarCopia } from './copia.mjs'
import { PAPEIS, encerrar } from './processos.mjs'

executar(async () => {
  const args = process.argv.slice(2)
  const limpar = args.includes('--limpar')
  const estranho = args.find((arg) => arg !== '--limpar')
  if (estranho) throw new Error(`opção desconhecida: ${estranho} (a única é --limpar)`)

  await travarCopia()
  const total = await encerrar(PAPEIS, lerEstado()?.pids)
  const { codigo, saida } = await compose(limpar ? ['down', '-v'] : ['down'])
  if (codigo !== 0) throw new Error(`docker compose down falhou:\n${saida}`)
  if (limpar) fs.rmSync(pastas.anexos, { recursive: true, force: true })

  console.log(`Balcão derrubado (${projeto}): ${total} processo(s) encerrado(s), Postgres parado.`)
  console.log(limpar ? 'Banco e anexos apagados.' : 'Banco e anexos mantidos. Para apagar: npm run derrubar -- --limpar')
})
