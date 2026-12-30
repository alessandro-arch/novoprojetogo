# Preenchimento automático e homologação em bloco

## Fluxo

1. O coletor grava o edital e os documentos, como hoje.
2. Ao terminar cada fonte, o coletor chama `operon-ia-extrair` uma vez por edital novo ou retificado. A IA lê a chamada, a diretriz estadual e as retificações, e preenche a ficha.
3. A curadoria abre "Preencher e homologar em bloco", confere as prontas e publica todas. Só as que têm pendência precisam ser abertas.

## Chamada do coletor

```
POST {SUPABASE_URL}/functions/v1/operon-ia-extrair
apikey: {chave pública}
x-operon-coletor: {OPERON_COLETOR_SEGREDO}
Content-Type: application/json

{"edital_id": "...", "etapa": "preencher"}
```

- Resposta: `{"campos": {campo: estado}, "faltam": [...], "documentos": n, "avisos": [...]}`. Se `faltam` não vier vazio, chamar mais uma vez. Não passar de duas.
- 409: alguém editou a ficha durante a leitura; repetir depois. 429: limite da IA; parar e tentar na próxima coleta.
- Saiu retificação: enviar também `"sobrescrever": true`, que reabre o que estava como "não consta". Texto já escrito na ficha nunca é trocado.
- Um edital por vez, com limite de espera de 180 segundos.
- `OPERON_COLETOR_SEGREDO`: valor aleatório de 32 caracteres ou mais, guardado nos segredos da função e no servidor do coletor. Sem ele, a entrada do coletor fica fechada.

## Regras de gravação

- Ficha na fila: a IA grava só em campo vazio, ou cortado pelo coletor e nunca verificado.
- Ficha publicada: a resposta fica "proposta" e só entra com a homologação.
- Todo texto precisa de um trecho encontrado no edital. Palavra-chave precisa estar escrita no edital. Sem isso, o campo vira pendência.
- Valor preenchido pela IA continua não confirmado e fora das somas até a confirmação individual.
