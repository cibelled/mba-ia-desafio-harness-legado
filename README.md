# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma e o worker de triagem.
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta da API.

## Pré-requisitos

- Node.js 22 ou superior
- Docker com `docker compose`

## Como subir

Na raiz do projeto, num clone limpo ou não:

```bash
npm run subir
```

O comando instala as dependências, sobe o Postgres, migra, roda a seed, inicia API, worker e front e informa os endereços, o banco e a pasta de anexos. Cada cópia do projeto (clone ou worktree) tem as suas portas, o seu banco e os seus anexos, então várias rodam ao mesmo tempo. Rode de novo para aplicar mudanças no código da API ou do worker.

```bash
npm run derrubar               # encerra tudo desta cópia e mantém banco e anexos
npm run derrubar -- --limpar   # apaga também o banco e os anexos
```

O estado, os logs e os anexos da cópia ficam em `.balcao/`, fora do Git.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## IA

A subida roda sempre em modo fake (`AI_MODE=fake`), que classifica os chamados por palavras-chave e não precisa de chave nenhuma.

## Testes

**Unitários**, dentro de `api/` (não precisam de banco):

```bash
npm test
```

**Integração**, dentro de `api/`, com o Balcão no ar. Eles usam um banco separado, `balcao_test`, que precisa ser criado e migrado na mão antes da primeira vez. Troque `<banco>` pelo endereço do banco que a subida informou:

```bash
echo "CREATE DATABASE balcao_test" | DATABASE_URL=<banco> npx prisma db execute --stdin --schema prisma/schema.prisma
DATABASE_URL=<banco>_test npx prisma migrate deploy
DATABASE_URL_TEST=<banco>_test npm run test:integration
```

**Caixa-preta**, com o Balcão no ar, a partir da raiz. Troque `<api>` pelo endereço da API que a subida informou:

```bash
cd blackbox && npm ci && API_URL=<api> npm test
```

## Problemas comuns

- **A subida falhou**: ela mostra o fim do log de quem falhou. Os logs completos ficam em `.balcao/logs/`. Corrija e rode `npm run subir` de novo.
- **Chamado fica "Em triagem" para sempre**: o worker caiu. Rode `npm run subir` de novo.
- **Erro de CORS no navegador**: abra o front no endereço que a subida informou, com `localhost`, e não `127.0.0.1`.
