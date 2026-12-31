# Decisão 2: tempo em minutos inteiros

**Situação:** aceita | **Data:** 31/12/2026

## Contexto

O dia tinha três períodos. Isso impedia atraso, deslocamento, atividade curta e conflito de horário, e deixava os dias parecidos.

## Decisão

O relógio é `state.minute`, um número inteiro contado desde a meia-noite do dia do jogo. Ele passa de 1440 quando o personagem vira a noite, e o dia só muda quando ele dorme. `state.period` continua existindo como resumo do minuto, e só `setClock` escreve nos dois.

## Alternativas

| Opção | A favor | Contra |
| --- | --- | --- |
| **Minutos inteiros** (escolhida) | Soma e compara sem erro; save simples | Toda regra por período precisou ser revista |
| Guardar data e hora do JavaScript | Formatação pronta | Fuso horário e horário de verão entram no jogo |
| Seis ou oito blocos por dia | Mudança menor | Continua sem atraso e sem deslocamento |

## Consequências

- Efeito de atividade escala com a duração, com arredondamento que nunca premia dividir em pedaços.
- Fome e emoções ainda são cobradas ao mudar de período, então os números antigos continuam valendo.
- A prévia do conflito e a cobrança usam a mesma função, `commitmentsOf`.
