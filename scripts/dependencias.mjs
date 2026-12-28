// Saber se o node_modules de cada pasta existe e corresponde ao lockfile.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { raiz } from './copia.mjs'

// A raiz tem as ferramentas dos gates.
export const PASTAS_NPM = ['.', 'api', 'web']

// O hash do lockfile fica dentro do node_modules: some junto com ele e não existe se o npm ci foi interrompido.
const marca = (pasta) => path.join(raiz, pasta, 'node_modules', '.balcao-lock')
const hashDoLock = (pasta) => createHash('sha256').update(fs.readFileSync(path.join(raiz, pasta, 'package-lock.json'))).digest('hex')

export const semNodeModules = (pasta) => !fs.existsSync(path.join(raiz, pasta, 'node_modules'))

export function precisaInstalar(pasta) {
  try {
    return fs.readFileSync(marca(pasta), 'utf8') !== hashDoLock(pasta)
  } catch {
    return true
  }
}

export const marcarInstalada = (pasta) => fs.writeFileSync(marca(pasta), hashDoLock(pasta))
