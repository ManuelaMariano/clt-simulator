# Decisão 1: emoções calculadas, não guardadas

**Situação:** aceita | **Data:** 30/12/2026

## Contexto

O jogo já cobrava penalidades por fome, estresse, saúde, tristeza e solidão, espalhadas pelo motor. As emoções precisavam mostrar essas mesmas regras, criar outras e nunca cobrar duas vezes pela mesma coisa.

## Decisão

`js/moods.js` calcula as emoções a partir do estado, sempre que alguém pergunta. O save guarda só o que não dá para calcular: até quando duram as emoções que nascem de um acontecimento (`state.moods.until`) e quais já foram vividas (`state.moods.seen`).

As penalidades antigas saíram do motor e viraram uma tabela nesse arquivo. O motor aplica a tabela e a janela de detalhes mostra a mesma tabela.

## Alternativas

| Opção | A favor | Contra |
| --- | --- | --- |
| **Calcular do estado** (escolhida) | Nunca fica desatualizada; save pequeno; prévia igual ao resultado | A regra roda várias vezes por tela |
| Guardar a lista de emoções no save | Leitura direta | Pode discordar dos atributos; migração difícil |
| Uma classe por emoção | Isola cada regra | Muito código para 28 regras de uma linha |

## Consequências

- Criar uma emoção pede uma regra em `RULES`, um item em `data/moods.json` e um ícone `mood_<id>` em `js/art.js`. Um teste acusa se faltar algum.
- Efeitos novos entram nas tabelas `PERIOD`, `SLEEP`, `NIGHT` ou `TUNES`. Não crie penalidades em outro arquivo.
- As telas leem as emoções uma vez por atualização e reaproveitam o valor.
