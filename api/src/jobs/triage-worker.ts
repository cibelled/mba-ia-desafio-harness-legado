import { worker } from '../config/worker'
import { classifyTicket } from '../integrations/ai-client'
import { ticketRepository } from '../repositories/ticket-repository'
import { TriageService } from '../services/triage-service'

const triage = new TriageService(ticketRepository, classifyTicket)

async function loop() {
  try {
    await triage.runOnce()
  } catch (err) {
    console.log('erro no worker', err)
  }
  setTimeout(loop, worker.intervalMs)
}

console.log(`worker de triagem rodando a cada ${worker.intervalMs}ms`)
loop()
