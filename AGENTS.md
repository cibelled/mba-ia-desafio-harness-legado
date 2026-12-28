# Balcão: guia para agentes

Central de chamados: API em Express e Prisma, worker de triagem e front em React. Este arquivo é o índice; o detalhe está em `docs/`.

## Comandos (na raiz)

```bash
npm run subir                  # instala, sobe tudo, migra, roda a seed e informa os endereços
npm run derrubar               # encerra só esta cópia; mantém banco e anexos
npm run derrubar -- --limpar   # apaga também o banco e os anexos
npm run gates                  # tipos, lint, testes, camadas, código morto e documentação
npm run gates:testar           # prova que os gates barram as violações; exige git status limpo
```

- Mudou a API ou o worker? Rode a subida de novo. O front recarrega sozinho.
- O pre-commit roda os gates. Falhou? Corrija o código, não a regra, e não use `--no-verify`.

## Contas da seed

- admin: `admin@balcao.dev` / `Admin@123`
- atendente: `agente@balcao.dev` / `Agente@123`
- cliente: `cliente@balcao.dev` / `Cliente@123`

## Regras de camada

- `api/src/http/` não importa o Prisma nem `api/src/repositories/`: recebe os serviços prontos.
- `api/src/services/` não conhece Express, multer nem `api/src/http/`, nem em import de tipo.
- `@prisma/client` só em `api/src/repositories/`; `openai` só em `api/src/integrations/`.
- Variável de ambiente e endereço fixo só em `api/src/config/` e `web/src/config/`.
- `web/` não importa nada de `api/`, nem tipos.
- O contrato da API é a suíte `blackbox/`: não mude resposta, status nem código de erro sem a tarefa pedir.

## Uma tarefa, uma worktree

`<nome>` é o nome da tarefa, sem barra nem espaço: vira a pasta e a branch. `<principal>` é a pasta de onde você partiu.

```bash
git worktree add ../<nome> -b <nome>
cd ../<nome>
npm run subir
# trabalhe e faça os commits aqui
npm run derrubar -- --limpar   # antes de remover: sem isto, o Postgres e os processos ficam órfãos
cd ../<principal>
git worktree remove ../<nome>
```

## Aprendido com erros (`docs/incidentes.md`)

- Afirmação sobre uma biblioteca só entra em comentário ou commit depois de reproduzida com a versão instalada.
- Leia a saída do teste antes do commit, e não encadeie os dois no mesmo comando.
- Leia o aviso do pre-commit sobre o que está na pasta e não vai no commit: apague a sobra ou faça `git add`.
- Nunca use `kill -9` em processo que você não iniciou: `npm run derrubar` encerra os desta cópia.
- Errou? Registre o incidente, com a mudança no harness que evita repetir e o commit dela.

## Onde está o detalhe

- `docs/ambiente.md`: portas, logs, testes de integração e caixa-preta, problemas comuns.
- `docs/arquitetura.md`: camadas, e onde entram rota, erro, variável e migration novos.
- `docs/gates.md`: cada regra, a ferramenta dela, o hook e como criar uma violação de teste.
