# Ambiente

Cada cópia do projeto (clone ou worktree) tem portas, banco, anexos e processos próprios. Tudo deriva do caminho da pasta, e nada precisa ser configurado.

## O que a subida faz

`npm run subir` ativa o hook de pre-commit, escolhe portas livres entre 20000 e 29999, sobe um Postgres só desta cópia, roda `npm ci` onde o lockfile mudou, migra, roda a seed e inicia API, worker e front em segundo plano. No fim, informa os endereços, o banco, a pasta de anexos e a de logs.

- Pode rodar de novo à vontade: as portas se mantêm, a seed não duplica e só reinicia quem morreu ou teve o código mudado. **Mudou a API ou o worker? Rode de novo.** O front recarrega sozinho.
- A IA roda sempre em modo fake (`AI_MODE=fake`), sem chave. Um chamado com `[falha-ia]` no título simula a falha da triagem.
- O ambiente do seu terminal não chega aos processos. O valor de cada variável está em `scripts/subir.mjs`.

## O que fica em `.balcao/`

Criada pela subida e ignorada pelo Git.

| Caminho | Conteúdo |
|---|---|
| `.balcao/env` | variáveis desta cópia, para scripts avulsos |
| `.balcao/logs` | um log por processo, mais os do npm, do Docker e do banco |
| `.balcao/anexos` | arquivos enviados aos chamados |

## Derrubar

`npm run derrubar` encerra os processos e o Postgres desta cópia e mantém banco e anexos. `npm run derrubar -- --limpar` apaga também os dois. Nenhum deles toca em outra cópia.

Removeu a worktree sem derrubar? O Postgres e os processos continuam no ar. Ache o projeto com `docker compose ls` e apague-o com `docker compose -p <projeto> down -v`. Os processos trazem o mesmo nome no fim da linha de comando (`ps axww`).

## Testes

Os unitários ficam ao lado do código e rodam sem banco: `npm --prefix api test`.

A suíte caixa-preta é o contrato da API. Troque `<api>` pelo endereço que a subida informou:

```bash
cd blackbox
npm ci
API_URL=<api> npm test
```

Os de integração apagam as tabelas, e por isso usam outro banco, `balcao_test`, no mesmo Postgres. Troque `<banco>` pelo endereço que a subida informou. As duas primeiras linhas depois do `cd` só são necessárias uma vez por cópia:

```bash
cd api
echo "CREATE DATABASE balcao_test" | DATABASE_URL=<banco> npx prisma db execute --stdin --schema prisma/schema.prisma
DATABASE_URL=<banco>_test npx prisma migrate deploy
npm run test:integration
```

## Problemas comuns

- **A subida falhou**: ela mostra o fim do log de quem falhou. Corrija e rode de novo.
- **Chamado "Em triagem" para sempre**: o worker caiu. Veja `.balcao/logs` e rode `npm run subir`.
- **Erro de CORS**: abra o front no endereço informado, com `localhost`, e não `127.0.0.1`.
