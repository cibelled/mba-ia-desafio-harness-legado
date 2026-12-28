import { server } from './config/server'
import { app } from './http/app'

const { port } = server

app.listen(port, () => {
  console.log(`API rodando em http://localhost:${port}`)
})
