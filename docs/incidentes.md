# Registro de incidentes

Erros reais de agentes neste repositório. Cada entrada diz o que aconteceu, o que mudou no harness para não repetir e o commit da mudança.

## 1. Formato ambíguo do `ps` nos scripts de ambiente

- **O que aconteceu**: o agente escreveu a listagem de processos de `scripts/processos.mjs` como `ps -o pid=,pgid=,stat=,command=` e testou só no Linux. Pelo POSIX, tudo depois do primeiro `=` pode ser lido como título da coluna, e os scripts precisam rodar também no macOS. Se a lista viesse errada, a subida duplicaria processos e a derrubada não encerraria nada. O erro foi achado em revisão, depois do commit do script; a falha não chegou a ser reproduzida num macOS.
- **Mudança no harness**: um `-o` por campo, com um comentário no script explicando o motivo.
- **Commit**: `4096871`
