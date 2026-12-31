# Decisão 4: o cenário é o menu

**Situação:** aceita | **Data:** 31/12/2026

## Contexto

As ações ficavam em uma lista embaixo do cenário. No celular era preciso rolar a página, e o quarto servia só de enfeite.

## Decisão

A tela de jogo ocupa a altura da janela e não rola. Em pé, o quarto fica em cima e as ações sobem em gavetas. No computador, necessidades e missões ficam à esquerda e o celular do personagem à direita. Tocar em um móvel ou pessoa abre só o que dá para fazer ali. Uma lista com tudo continua disponível para quem usa teclado ou leitor de tela.

A animação roda depois que o motor já decidiu. Pular a animação nunca muda o resultado.

## Alternativas

| Opção | A favor | Contra |
| --- | --- | --- |
| **Cenário com gavetas** (escolhida) | Mostra o mundo o tempo todo; botões no alcance do polegar | Duas disposições para manter |
| Lista de botões embaixo | Simples | Exige rolagem e esconde o cenário |
| Um menu por aba | Pouco código | Parece um sistema de escritório |

## Consequências

- `css/game.css` cuida só da disposição da tela de jogo. As demais telas seguem em `main.css`.
- Quem anda pelo cenário (`js/cast.js`) é só desenho: nada vai para o save.
