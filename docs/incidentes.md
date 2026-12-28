# Registro de incidentes

Erros reais de agentes neste repositório. Cada entrada diz o que aconteceu, o que mudou no harness para não repetir e o commit da mudança.

## 1. Formato ambíguo do `ps` nos scripts de ambiente

- **O que aconteceu**: o agente escreveu a listagem de processos de `scripts/processos.mjs` como `ps -o pid=,pgid=,stat=,command=` e testou só no Linux. Pelo POSIX, tudo depois do primeiro `=` pode ser lido como título da coluna, e os scripts precisam rodar também no macOS. Se a lista viesse errada, a subida duplicaria processos e a derrubada não encerraria nada. O erro foi achado em revisão, depois do commit do script; a falha não chegou a ser reproduzida num macOS.
- **Mudança no harness**: um `-o` por campo, com um comentário no script explicando o motivo.
- **Commit**: `4096871`

## 2. Afirmação falsa sobre o `sendFile` virou código e comentário

- **O que aconteceu**: ao mover os anexos para `.balcao/`, o agente leu parte do código do `send`, concluiu que o Express responderia 404 para arquivo em pasta com ponto e acrescentou `dotfiles: 'allow'` na rota de download, com um comentário afirmando isso (`eb988da`). Não reproduziu. Com o `send` 0.19.2 instalado, `.balcao/anexos/nota.txt` responde 200 sem a opção; o 404 só acontece quando o próprio nome do arquivo começa com ponto, o que os anexos (`uuid.ext`) nunca fazem. A linha voltou ao original em `68247ec`.
- **Mudança no harness**: regra no `AGENTS.md`: afirmação sobre biblioteca só entra em comentário ou commit depois de reproduzida com a versão instalada.
- **Commit**: `1f4918e`

## 3. `vite.config.ts` com erro de tipo que o `tsc` não via

- **O que aconteceu**: o agente passou a ler `process.env.WEB_PORT` em `web/vite.config.ts` (`b4a60b3`) sem declarar `@types/node`, rodou o `tsc`, viu zero erro e deu por certo. O `tsconfig.json` do front só inclui `src`, então o arquivo nunca foi verificado e tinha dois erros TS2591.
- **Mudança no harness**: `web/tsconfig.node.json` e `api/tsconfig.node.json` cobrem os arquivos de configuração (`1bd3c28`), e a G1 acusa todo arquivo de código de `api/` e `web/` que nenhum tsconfig inclui.
- **Commit**: `706d254`

## 4. G3 não dizia em que arquivo estava o erro não capturado

- **O que aconteceu**: o agente escreveu a G3 supondo que o relatório JSON do Vitest traz `success: false` quando há erro não capturado. Traz `success: true`, e a violação saía com `api/src` no lugar do arquivo. A primeira correção (`8a4ce41`) foi para o commit sem funcionar: o teste já mostrava a falha e o agente não leu a saída antes de seguir. O texto do Vitest vem colorido no ambiente limpo dos gates, e a busca pelo nome do arquivo não casava.
- **Mudança no harness**: as ferramentas rodam com `NO_COLOR=1`, e a violação `gates/violacoes/G03-erro-nao-capturado` faz o `npm run gates:testar` falhar se a G3 deixar de citar o arquivo.
- **Commit**: `ac1e40e`

## 5. Duas correções foram para o commit sem funcionar

- **O que aconteceu**: o agente encadeou teste e commit no mesmo comando duas vezes. Em `8a4ce41` (incidente 4) e em `59ed810`, que dizia mostrar a causa quando o ESLint não carrega a configuração, o teste mostrava que nada tinha mudado, e o commit entrou assim mesmo. A mensagem só foi corrigida de fato em `93aa672`.
- **Mudança no harness**: regra no `AGENTS.md`: ler a saída do teste antes do commit, sem encadear os dois.
- **Commit**: `f322afa`

## 6. Relatório do Vitest solto dentro do repositório

- **O que aconteceu**: ao comparar os nomes dos testes antes e depois da refatoração, o agente supôs que `--reporter=json` imprimia na saída padrão. O Vitest 5 instalado grava em `api/.vitest/json/output.json`: o script de comparação quebrou e a pasta ficou sem rastreio na árvore, onde um `git add -A` a levaria para o commit e o `kit-gates/` se recusaria a rodar. Foi vista no `git status` e apagada antes de qualquer commit.
- **Mudança no harness**: o hook `.githooks/pre-commit` lista, a cada commit, o que está na pasta e não está rastreado, e uma sobra dessas aparece antes de ser levada junto. O `.gitignore` (`73a4960`) só esconde esta pasta; o aviso vale para qualquer outra.
- **Commit**: `c455362`
