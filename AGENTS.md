# Balcão: guia provisório para agentes
- O enunciado está em ENUNCIADO.md. O contrato da API é a suíte blackbox/.
- Não mude o comportamento da API nem do front.
- Não mova as pastas e entradas fixas listadas no enunciado.
- Nunca use kill -9 em processo que você não iniciou.
- Errou? Anote em docs/incidentes.md: o que houve e o que no harness evita repetir.
- Afirmação sobre o comportamento de uma biblioteca só entra em comentário ou commit depois de reproduzida com a versão instalada.
- Correção só vai para o commit depois de ler a saída do teste que a prova. Não encadeie teste e commit no mesmo comando.
