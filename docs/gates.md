# Gates

`npm run gates` roda todas as verificações em paralelo, sem parar na primeira falha, e termina com uma linha por violação: o ID da regra, o arquivo e o motivo. `npm run gates -- <regra>` roda só as regras pedidas, por exemplo `npm run gates -- G4 R1`.

| Regra | Ferramenta | Onde está |
|---|---|---|
| G1 | `tsc` | `api/tsconfig.json`, `web/tsconfig.json` `api/tsconfig.node.json` e `web/tsconfig.node.json` |
| G2, G5, R2 | ESLint | `eslint.config.mjs` e `gates/regras-eslint.mjs` |
| G3 | Vitest | `api/vitest.config.mts` |
| G4, G6, G7, G8, G9, R1 | dependency-cruiser | `.dependency-cruiser.cjs` |
| G10 | knip | `api/knip.json` e `web/knip.json` |
| R3 | script próprio | `gates/regras-docs.mjs` |

Quem junta tudo é `scripts/gates.mjs`. O texto de cada regra e a motivação das próprias estão no [README](../README.md#gates).

## Falha fechado

- Ferramenta que quebra reprova todas as regras que dependem dela.
- Arquivo de código em `api/` ou `web/` que a ferramenta não leu é violação: excluir na configuração não desliga a regra.
- Comentário de supressão não funciona e ainda é acusado pela G2.

Corrija o código, não a regra. Se a regra estiver errada, mude-a num commit próprio, com um exemplo em `gates/violacoes/`.

## Hook

`.githooks/pre-commit` roda todos os gates antes de cada commit. Quem o ativa é `npm run subir`. Os gates leem os arquivos da pasta, e não o que está em stage. Por isso o hook:

- bloqueia se um arquivo tem mudança em stage e também fora dele;
- avisa, sem bloquear, sobre o que está na pasta e não vai no commit.

O Git não chama o pre-commit num `git merge` sem conflito: rode `npm run gates` depois dele.

## Testar os gates

`npm run gates:testar` planta, em clones temporários do último commit, cada violação do `kit-gates/` e de `gates/violacoes/` e confere se foi barrada. Precisa do `git status` limpo. Aceita uma regra (`npm run gates:testar -- <regra>`) e `--completo`, que roda todos os gates em cada violação e demora bem mais.

Para criar uma violação, copie o formato de `gates/violacoes/R02-css/`: o `manifesto` diz a regra e o nome citado na saída, e cada arquivo leva a extensão "modelo" no fim, para nenhuma ferramenta o ler antes da hora.

## O que a R3 confere

Em `AGENTS.md`, `CLAUDE.md`, `README.md` e `docs/`, o que estiver entre crases, em bloco cercado ou em link relativo:

- **Caminho**: toda palavra com barra, com extensão conhecida ou começada por ponto. Vale a partir da raiz, com maiúsculas e minúsculas exatas. Asterisco e placeholder precisam casar com algo que existe.
- **Script do npm**: precisa estar no `package.json` da pasta em que o comando roda. Ela entende `cd` no mesmo bloco e `--prefix`.
- **Tamanho**: o `AGENTS.md` tem no máximo 60 linhas.

Arquivo ignorado pelo Git não conta como existente, porque só existe na máquina de quem o criou. As exceções são duas listas no começo de `gates/regras-docs.mjs`:

- `docs/incidentes.md` fica fora: é histórico e cita de propósito o que já saiu do repositório.
- Os caminhos que a subida cria: `.balcao/`, `.balcao/env`, `.balcao/logs` e `.balcao/anexos`.

Dentro de um bloco, o destino de um `cp` passa a existir. Ela não confere URL, caminho absoluto, caminho fora do repositório nem outros comandos, como `npx` e `docker`. Fora de um repositório Git, a regra falha.
