# Decisão 3: histórias e missões com sorteio próprio

**Situação:** aceita | **Data:** 31/12/2026

## Contexto

A partida é reproduzível: a mesma seed com as mesmas decisões repete tudo. Histórias, missões e pessoas nos lugares precisam de sorteio, mas consultar uma tela não pode mudar o resultado do próximo evento.

## Decisão

Cada um usa um sorteio calculado da seed, do dia e do nome do sistema, sem gastar o sorteio guardado no save. Presença nem vai para o save: é uma conta pura. Histórias guardam só o plano do mês, o capítulo atual e o desfecho.

## Alternativas

| Opção | A favor | Contra |
| --- | --- | --- |
| **Sorteio calculado por sistema** (escolhida) | Abrir uma tela não muda nada; cada parte é testada sozinha | Precisa de um nome único por sistema |
| Um sorteio só para tudo | Menos código | Olhar o mapa mudaria o evento da tarde |
| Guardar a posição de cada pessoa | Leitura direta | Save maior, e ela pode discordar da hora |

## Consequências

- Texto e caminho das histórias ficam em `data/stories.json`. Um teste percorre todos os caminhos e acusa capítulo sem saída.
- Condição de história e de missão usa as mesmas funções das atividades, então o jogo nunca pede algo impossível.
