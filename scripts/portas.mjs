// Escolha de portas livres, segura entre cópias que sobem ao mesmo tempo.
import net from 'node:net'
import { randomInt } from 'node:crypto'
import { anunciar, pastaCompartilhada } from './copia.mjs'

function consegueEscutar(porta, host) {
  return new Promise((resolve) => {
    const servidor = net.createServer()
    // Máquina sem IPv6 responde EADDRNOTAVAIL ou EAFNOSUPPORT: não é porta ocupada.
    servidor.once('error', (err) => resolve(err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT'))
    servidor.listen({ port: porta, host, exclusive: true, ipv6Only: host.includes(':') }, () => servidor.close(() => resolve(true)))
  })
}

function alguemAtende(porta, host) {
  return new Promise((resolve) => {
    const socket = net.connect({ port: porta, host })
    const fim = (resposta) => {
      socket.destroy()
      resolve(resposta)
    }
    socket.setTimeout(500, () => fim(false))
    socket.once('connect', () => fim(true))
    socket.once('error', () => fim(false))
  })
}

// Testa os quatro endereços: no macOS dá para escutar em 0.0.0.0 com 127.0.0.1 ocupado.
export async function portaLivre(porta) {
  for (const host of ['127.0.0.1', '::1', '0.0.0.0', '::']) if (!(await consegueEscutar(porta, host))) return false
  for (const host of ['127.0.0.1', '::1']) if (await alguemAtende(porta, host)) return false
  return true
}

// "atuais" são as portas do estado; "nossas" são os papéis cuja porta já está em uso por esta própria cópia.
// O anúncio fica de pé até este processo sair, quando os serviços já estão escutando.
export async function escolherPortas(papeis, atuais, nossas) {
  const anuncio = anunciar(pastaCompartilhada('portas'))
  const portas = {}
  const sortear = (papel) => {
    do portas[papel] = randomInt(20000, 30000)
    while (papeis.some((outro) => outro !== papel && portas[outro] === portas[papel]))
  }
  for (const papel of papeis) {
    if (Number.isInteger(atuais[papel])) portas[papel] = atuais[papel]
    else sortear(papel)
  }
  for (let tentativa = 0; tentativa < 100; tentativa++) {
    anuncio.escrever(Object.values(portas))
    const anunciadas = new Set(anuncio.outros().flat())
    let trocou = false
    for (const papel of papeis) {
      if (nossas.has(papel) && portas[papel] === atuais[papel]) continue
      if (!anunciadas.has(portas[papel]) && (await portaLivre(portas[papel]))) continue
      sortear(papel)
      trocou = true
    }
    if (!trocou) return portas
  }
  throw new Error('não encontrei portas livres entre 20000 e 29999')
}
