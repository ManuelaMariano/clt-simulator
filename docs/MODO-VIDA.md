# Modo Vida

O primeiro mês continua sendo o desafio de 30 dias. No fim dele, a retrospectiva oferece **Continuar minha história**, **Começar uma nova vida** e **Voltar ao menu**. Quem continua leva saldo, dívidas, contas abertas, emprego, casa, objetos, amizades e lembranças. Não há limite de meses.

Tudo aqui confere `state.vida.on`, que liga na primeira virada de mês. O primeiro mês não muda.

## Virada do mês

`continueLife()` em `js/gameEngine.js` chama `nextMonth` em `js/vida.js`. A ordem é: guarda o resumo do mês, avança a data, soma rendimentos, cria as contas novas ao lado das que ficaram abertas, cobra parcelas e assinaturas e marca as histórias do mês. O salário usa uma chave por mês (`paidOnce`), então não entra duas vezes.

## Jeito

21 traços, de 0 a 1000, em `data/traits.json`. Sobem com escolhas (`traits` no efeito) e com hábitos do dia (`habitsOfDay`). Níveis em 300, 550 e 800. Um traço enfraquece o oposto, e o ganho diminui quanto mais alto ele está. Traço muda efeito de atividade, fala das pessoas e evento que aparece.

## Pessoas

- **Vida própria** (`js/npcLife.js`, `data/lives.json`): 21 arcos, como trocar de emprego, namorar, mudar de cidade e ficar doente. Até 3 ao mesmo tempo. Quem está longe não aparece em cena, e o mesmo arco demora 210 dias para voltar.
- **Novidade:** o que acontece com alguém pode virar assunto. "Perguntar da novidade" abre uma conversa com 4 ou 5 tons de resposta.
- **Reputação** (`js/fame.js`): trabalho, amigos, família e crédito da palavra são números separados.
- **Boatos:** só passam entre pessoas que se conhecem. Dá para explicar, negar ou pedir desculpas.

## Consequências

Uma escolha pode plantar algo (`later`): o evento, o intervalo em dias, a chance e a condição. `js/later.js` guarda a decisão e, quando volta, a tela diz de onde veio. Se a condição não aparece em 45 dias além do prazo, o item é descartado.

## Repetição

`js/director.js` muda o peso de cada evento:

- cai a cada vez que o evento já apareceu;
- cai mais se foi há menos de 45 ou de 120 dias;
- cai se o assunto é o mesmo dos últimos eventos;
- depois de dias cheios, a chance geral diminui.

Eventos também podem ter `variants`, com outra abertura a cada vez.

## Dinheiro

| Regra | Valor |
| --- | --- |
| Reajuste de contas e preços | 4,5% por ano |
| Padrão de vida | as contas sobem 45% do que subiam com o salário no primeiro mês |
| Imposto de renda | 15% acima de R$ 4.000 e 27,5% acima de R$ 7.500, com salário de emprego |
| CDB | 0,9% ao mês |
| Ações | de -8% a +11% ao mês, depois do curso de finanças |
| Acordo de dívidas | 20% de desconto, sem juros, em até 48 vezes, a cada 90 dias, só para quem não tem como pagar |
| Conta atrasada | juros limitados a 50% do valor; com mais de 60 dias, sai do saldo e sobram R$ 300 |
| Financiamento | a parcela cabe em um terço da renda; três atrasos e o banco leva o bem |
| Bicos | do 11º no mês em diante pagam 60% |

O imposto, o financiamento e os rendimentos são simplificações de jogo.

**Moradia** (`js/home.js`): seis opções, uma mudança por mês. A tela mostra o aluguel e a soma das contas com o seu salário de hoje, e o boleto usa a mesma conta. A imobiliária pede renda de duas vezes o aluguel. Voltar para a casa da família é sempre possível.

**Carreira:** cada promoção pede 75 dias de casa mais 30 por nível. As vagas de fora chegam a, no máximo, um cargo acima do maior que você já teve.

## Sonhos, cursos, viagens e datas

- **14 sonhos**, até 3 por vez, com etapas medidas pela própria partida. Trocar não custa nada.
- **7 cursos.** Um por vez, com aulas à noite. Liberam carro, investimento, vagas e viagens.
- **8 viagens.** Os dias passam de verdade, e só cabem em folga.
- **19 datas** em `data/calendar.json`, com eventos que só existem nelas, mais os aniversários.

## No dia a dia

- **Hoje na sua vida** (`js/today.js`): até quatro lembretes, cada um com atalho. Ignorar não custa nada.
- **Objetos** (`js/context.js`): cama, geladeira, computador, TV, sofá, guarda-roupa e mesa mudam de frase e de atalho conforme a situação.
- **Rotina própria:** a ordem do que fazer no tempo livre, usada pelo automático. Ele para quando chega decisão, entrevista ou proposta.
- **Espia:** a rede social mostra o que aconteceu com as pessoas. Dá para curtir, comentar, mandar mensagem e publicar um momento seu por dia.

## Resumos

A retrospectiva do mês compara com o anterior. Ao fim de dezembro há também a do ano, com imagem para baixar. As duas só usam o que ficou registrado na partida.

## Save

Versão 8. Partidas da 4.0 ganham o bloco `vida` e continuam. O arquivo original fica guardado antes da conversão. Listas têm limite: 60 novidades, 60 consequências, 12 boatos e a linha do tempo descarta primeiro o que não é marco.
