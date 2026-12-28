# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma e o worker de triagem.
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta da API.

Agentes de código começam pelo [AGENTS.md](AGENTS.md).

## Como rodar

Pré-requisitos: Linux ou macOS, Docker com `docker compose`, Git e Node.js LTS (22 ou superior). No Windows, use o WSL.

Na raiz do projeto, num clone limpo ou não:

```bash
npm run subir
```

É o único passo. Ele instala as dependências, sobe o Postgres, migra, roda a seed, inicia API, worker e front em segundo plano e ativa o hook de pre-commit. No fim, informa o que é desta cópia:

- **API** e **Front**: os endereços. Abra o do front no navegador.
- **Banco**: o endereço do Postgres.
- **Anexos**: a pasta dos arquivos enviados aos chamados.
- **Logs**: a pasta com o log de cada processo.

Pode rodar de novo sem derrubar: nada duplica, e as mudanças no código da API e do worker entram no ar. Cada clone ou worktree tem as suas portas, o seu banco e os seus anexos, então várias cópias rodam ao mesmo tempo.

```bash
npm run derrubar               # encerra tudo desta cópia e mantém banco e anexos
npm run derrubar -- --limpar   # apaga também o banco e os anexos
npm run gates                  # roda todas as verificações
```

A IA roda em modo fake, que classifica por palavras-chave e não precisa de chave. Testes, logs e problemas comuns estão em [docs/ambiente.md](docs/ambiente.md).

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Gates

`npm run gates` roda tudo, sem parar na primeira falha, e termina com uma linha por violação, com o ID da regra e o arquivo. O hook `.githooks/pre-commit` roda os mesmos gates antes de cada commit e o bloqueia se algum falhar.

| Regra | O que exige | Ferramenta |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | TypeScript (`tsc`) |
| G2 | Lint sem erro nem warning, sem variável ou import sem uso e sem `any` explícito | ESLint |
| G3 | Os testes unitários da API rodam e passam | Vitest |
| G4 | `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/` | dependency-cruiser |
| G5 | `process.env` só em `api/src/config/`, e `import.meta.env` só em `web/src/config/` | ESLint, regra própria |
| G6 | `api/src/services/` não importa `express`, `multer` nem `api/src/http/` | dependency-cruiser |
| G7 | `openai` só em `api/src/integrations/` | dependency-cruiser |
| G8 | `web/` não importa arquivos de `api/` | dependency-cruiser |
| G9 | Nenhum import circular | dependency-cruiser |
| G10 | Nenhum arquivo, export ou dependência sem uso | knip |
| R1 | Em `api/src/`, `@prisma/client` só em `api/src/repositories/` | dependency-cruiser |
| R2 | Endereço fixo (host local com porta, ou `/tmp`) só em `api/src/config/` e `web/src/config/` | ESLint, regra própria |
| R3 | Caminhos e scripts do npm citados na documentação existem, e o `AGENTS.md` tem no máximo 60 linhas | script próprio |

G4, G6, G7, G8, G9 e R1 contam também os imports só de tipo. Configuração, limites e como criar uma violação: [docs/gates.md](docs/gates.md).

### As três regras próprias

Cada exemplo abaixo aplica uma violação versionada, mostra os gates falhando e desfaz. Rode na raiz, depois da subida.

**R1, um só acesso ao banco.** O worker tinha o seu próprio cliente do Prisma e consultava o banco direto. A G4 só protege `api/src/http/`, então a consulta espalhada voltaria pelo worker ou pelos serviços.

```bash
cp gates/violacoes/R01-prisma-no-servico/arquivos/api/src/services/conta-chamados.ts.modelo api/src/services/conta-chamados.ts
npm run gates   # falha com R1 api/src/services/conta-chamados.ts
rm api/src/services/conta-chamados.ts
```

**R2, nenhum endereço fixo.** O front caía em `localhost:4000` quando faltava a configuração, o CORS só aceitava a porta 5173 e os anexos iam para uma pasta comum em `/tmp`. Com duas cópias no ar, o front de uma falaria com a API da outra, e as duas misturariam os anexos.

```bash
cp gates/violacoes/R02-localhost-no-front/arquivos/web/src/endereco-api.ts.modelo web/src/endereco-api.ts
npm run gates   # falha com R2 web/src/endereco-api.ts
rm web/src/endereco-api.ts
```

**R3, documentação que não mente.** O `CLAUDE.md` original mandava rodar um script de migração que não existia e criar rotas numa pasta que não existia. O agente segue o que lê, e nada avisava.

```bash
cp gates/violacoes/R03-caminho-e-comando-inexistentes/arquivos/docs/guia-antigo.md.modelo docs/guia-antigo.md
npm run gates   # falha com R3 docs/guia-antigo.md, duas vezes
rm docs/guia-antigo.md
```

Para testar todas as violações de uma vez, as do `kit-gates/` e as de `gates/violacoes/`, com o `git status` limpo:

```bash
npm run gates:testar
```

## Decisões

### Isolamento das cópias

- **Identidade pelo caminho.** O nome do projeto no Docker sai do caminho da pasta. Clone e worktree funcionam igual, sem nada para configurar.
- **Um Postgres por cópia**, com volume próprio, em vez de uma base por cópia num Postgres comum. Derrubar ou limpar uma cópia não tem como afetar outra.
- **Portas livres sorteadas** entre 20000 e 29999 e mantidas entre subidas. Cópias que sobem ao mesmo tempo anunciam as suas portas umas às outras para não colidir.
- **Configuração passada pela subida.** A API recebe a origem do CORS e a pasta de anexos, e o front recebe o endereço da API. O front não tem endereço padrão: sem configuração ele falha, em vez de falar com a API errada.
- **Cada processo leva uma etiqueta** com o nome da cópia na linha de comando. A derrubada encerra só o que tem a etiqueta dela, e não o que estiver numa porta ou num PID anotado.
- **Seed idempotente.** As contas são atualizadas e os chamados de exemplo têm ID fixo, então subir de novo não duplica nada.

### Como as violações existentes foram corrigidas

As regras vieram antes, e a saída delas guiou a correção. Nenhuma supressão e nenhum arquivo excluído.

- **G4 e R1**: as consultas de estatísticas e de saúde saíram das rotas para serviços e repositórios. A triagem saiu do worker para um serviço. `api/src/composition.ts` monta tudo, e o `createApp` recebe os serviços prontos.
- **G6**: o serviço de anexos recebe usuário, chamado e arquivo, e não o `Request`. Os serviços lançam `DomainError` com um código, e só `api/src/http/errors.ts` o traduz em status.
- **G5 e R2**: toda variável e todo valor padrão foram para `api/src/config/` e `web/src/config/`.
- **G7**: a sugestão de resposta, que chamava a OpenAI de dentro da rota, passou para `api/src/integrations/`.
- **G8**: o front declara os próprios tipos em `web/src/api/`.
- **G9**: a função que fechava o ciclo foi para `api/src/domain/`.
- **G2 e G10**: `any` virou tipo do domínio, e o código morto, o lodash e o axios saíram.

O comportamento da API não mudou, e a suíte caixa-preta é a prova.

### Documentação para agentes

- O `CLAUDE.md` tinha mais de cem linhas, com comandos e pastas que não existiam. Agora só aponta para o `AGENTS.md`.
- O `AGENTS.md` é um índice de até 60 linhas: comandos, contas, regras de camada e fluxo com worktree. O detalhe fica em `docs/`, para ser lido só quando precisar.
- Sempre que possível, a regra virou verificação. A R3 cobra a própria documentação.
- Erro de agente vira mudança no harness e entrada no registro.

## Registro de incidentes

Os erros reais dos agentes neste repositório e o que mudou por causa de cada um: [docs/incidentes.md](docs/incidentes.md).
