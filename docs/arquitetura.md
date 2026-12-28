# Arquitetura

## API (`api/src/`)

| Pasta | Papel | Não pode |
|---|---|---|
| `api/src/config/` | única leitura de `process.env` | |
| `api/src/domain/` | tipos e `DomainError`, sem dependência de framework | importar o Prisma |
| `api/src/http/` | app Express, rotas, middlewares e tradução de erro em status | importar repositório ou o Prisma |
| `api/src/services/` | regras de negócio e validação da entrada | conhecer Express, multer ou `api/src/http/` |
| `api/src/repositories/` | único acesso ao banco | |
| `api/src/integrations/` | cliente de IA, real e fake; único lugar do pacote `openai` | |
| `api/src/jobs/` | worker de triagem, um processo separado da API | |

O caminho de uma requisição é rota, serviço, repositório. Quem liga as peças é `api/src/composition.ts`: `api/src/main.ts` entrega os serviços prontos ao `createApp`, e por isso `api/src/http/` nunca importa um repositório. O worker monta o seu serviço em `api/src/jobs/triage-worker.ts`.

**Rota nova**: método no repositório, serviço com teste ao lado, ligação em `api/src/composition.ts`, rota em `api/src/http/routes/` e registro em `api/src/http/app.ts`.

**Erro novo**: o serviço lança `DomainError` com um código de `api/src/domain/errors.ts`, e o status dele sai da tabela em `api/src/http/errors.ts`.

**Variável nova**: leia em `api/src/config/` e dê o valor em `scripts/subir.mjs`.

**Banco**: mude `api/prisma/schema.prisma` e, dentro de `api/`, crie a migration com `DATABASE_URL=<banco> npx prisma migrate dev --name <nome>`, em que `<banco>` é o endereço que a subida informou e `<nome>` descreve a mudança. Nunca edite uma migration já aplicada. A seed fica em `api/prisma/seed.ts` e precisa poder rodar de novo.

## Front (`web/src/`)

Telas em `web/src/pages/`, componentes em `web/src/components/` e chamadas à API em `web/src/api/`, sempre pelo `web/src/api/client.ts`. O endereço da API vem de `web/src/config/env.ts`, sem valor padrão: um padrão faria o front de uma cópia falar com a API de outra.

O front não importa nada de `api/`, nem tipos: declara os seus em `web/src/api/`.
