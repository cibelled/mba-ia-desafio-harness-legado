import { services } from './composition'
import { server } from './config/server'
import { createApp } from './http/app'

const { port } = server

createApp(services).listen(port, () => {
  console.log(`API rodando em http://localhost:${port}`)
})
