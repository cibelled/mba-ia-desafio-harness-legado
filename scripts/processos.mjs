// Processos da cópia. Cada um leva uma etiqueta com o projeto e o papel no fim da linha de comando:
// é ela, e não o PID guardado, que prova que o processo é nosso.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { ambiente, espera, pastas, projeto, raiz, rodar } from './copia.mjs'

const etiqueta = (papel) => `balcao:${projeto}:${papel}`

const COMANDOS = {
  api: { pasta: 'api', args: ['--import', 'tsx', 'src/main.ts'] },
  worker: { pasta: 'api', args: ['--import', 'tsx', 'src/jobs/triage-worker.ts'] },
  web: { pasta: 'web', args: ['node_modules/vite/bin/vite.js'] },
}
export const PAPEIS = Object.keys(COMANDOS)

export const arquivoLog = (papel) => path.join(pastas.logs, `${papel}.log`)

export function fimDoLog(papel, linhas = 30) {
  try {
    return fs.readFileSync(arquivoLog(papel), 'utf8').trimEnd().split('\n').slice(-linhas).join('\n')
  } catch {
    return '(sem log)'
  }
}

async function listar() {
  // Um -o por campo: pelo POSIX, em "pid=,pgid=" tudo depois do primeiro "=" pode virar título da coluna.
  const { codigo, saida } = await rodar('ps', ['axww', '-o', 'pid=', '-o', 'pgid=', '-o', 'stat=', '-o', 'command='])
  if (codigo !== 0) throw new Error(`não consegui listar os processos: ${saida}`)
  return saida.split('\n').flatMap((linha) => {
    const m = linha.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*?)\s*$/)
    return m && !m[3].startsWith('Z') ? [{ pid: Number(m[1]), grupo: Number(m[2]), comando: m[4] }] : []
  })
}

const temEtiqueta = (p, papel) => p.pid === p.grupo && p.comando.endsWith(` -- ${etiqueta(papel)}`)

// { api: [pid], worker: [pid], web: [pid] }
export async function processosDaCopia() {
  const todos = await listar()
  return Object.fromEntries(PAPEIS.map((papel) => [papel, todos.filter((p) => temEtiqueta(p, papel)).map((p) => p.pid)]))
}

export function iniciar(papel, env) {
  const { pasta, args } = COMANDOS[papel]
  const log = fs.openSync(arquivoLog(papel), 'w')
  // detached cria um grupo próprio: o processo sobrevive ao terminal e cai junto com os filhos.
  const filho = spawn(process.execPath, [...args, '--', etiqueta(papel)], {
    cwd: path.join(raiz, pasta),
    env: ambiente(env),
    detached: true,
    stdio: ['ignore', log, log],
  })
  fs.closeSync(log)
  filho.on('error', (err) => fs.appendFileSync(arquivoLog(papel), `${err.message}\n`))
  filho.unref()
  return filho
}

// Grupos a encerrar: os com etiqueta e os de um PID do estado cujo líder morreu e deixou filhos.
// O filho só conta se rodar um arquivo desta cópia, porque o PID guardado pode ter sido reusado.
async function membros(papeis, pidsDoEstado) {
  const todos = await listar()
  const lideres = new Set(todos.filter((p) => papeis.some((papel) => temEtiqueta(p, papel))).map((p) => p.pid))
  const orfaos = new Set(papeis.map((papel) => pidsDoEstado[papel]).filter((pid) => pid && !todos.some((p) => p.pid === pid)))
  return todos.filter((p) => lideres.has(p.grupo) || (orfaos.has(p.grupo) && p.comando.includes(`${raiz}/`)))
}

function sinalizar(processos, sinal) {
  for (const { pid } of processos) {
    try {
      process.kill(pid, sinal)
    } catch (err) {
      if (err.code !== 'ESRCH') throw err
    }
  }
}

export async function encerrar(papeis, pidsDoEstado = {}) {
  const alvos = await membros(papeis, pidsDoEstado)
  sinalizar(alvos, 'SIGTERM')
  const vivos = async () => {
    const todos = await listar()
    // Compara PID e comando: se o PID trocou de dono no meio do caminho, não é mais nosso.
    return alvos.filter((a) => todos.some((p) => p.pid === a.pid && p.comando === a.comando))
  }
  let restantes = alvos
  for (let i = 0; i < 25 && restantes.length > 0; i++) {
    await espera(200)
    restantes = await vivos()
  }
  if (restantes.length > 0) {
    sinalizar(restantes, 'SIGKILL')
    await espera(300)
    restantes = await vivos()
  }
  if (restantes.length > 0) throw new Error(`processos que não encerraram: ${restantes.map((p) => p.pid).join(', ')}`)
  return alvos.length
}
