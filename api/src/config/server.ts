import path from 'path'

// Sem validação que lance erro: os testes unitários importam os serviços sem env nenhuma.
export const server = {
  port: Number(process.env.PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret',
  // O padrão fica dentro da própria cópia, para duas cópias nunca dividirem anexos.
  uploadDir: process.env.UPLOAD_DIR || path.resolve(__dirname, '../../../.balcao/anexos'),
}
