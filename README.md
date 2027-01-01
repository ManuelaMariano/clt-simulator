# CLT Simulator

**Cansado, Liso e Tentando.**

Jogo em pixel art sobre trabalho, boletos e vida adulta no Brasil. O primeiro mês é para sobreviver. Os seguintes são para construir uma vida. **369 eventos, 29 histórias, 14 sonhos, 62 conquistas e 15 finais.** JavaScript puro, sem frameworks.

**[Jogar agora no navegador](https://manuelamariano.github.io/clt-simulator/)**

![O jogo no computador: necessidades e rotina à esquerda, a praça e os lugares no meio, o celular à direita](docs/capturas/computador.png)

## O jogo

A pergunta não é qual é a sua profissão, e sim em que condições você trabalha. A profissão é um texto livre: o que muda o jogo é a escala, o turno, o salário, os benefícios e a pressão.

- **30 dias, um desafio:** o mês acaba no dia 30, com um final, uma nota e uma retrospectiva para baixar ou compartilhar.
- **E depois, Modo Vida:** continue com tudo o que é seu, por meses ou anos. Dá para mudar de casa, financiar, investir, estudar, viajar, adotar um bicho e correr atrás de um sonho.
- **Seu jeito aparece:** 21 traços nascem do que você faz, mudam as conversas e perdem força quando você muda de hábito.
- **As pessoas também vivem:** trocam de emprego, namoram, mudam de cidade, postam no Espia e fofocam com quem conhecem.
- **Ano brasileiro:** 19 datas, do carnaval à confraternização da firma, e um resumo do ano para baixar.
- **O dia é seu, de minuto em minuto:** cada atividade dura um tempo, e várias deixam escolher quanto. Dá para chegar cedo, atrasar, avisar, faltar ou virar a noite.
- **29 histórias com escolhas**, 13 delas só do Modo Vida e com duração de meses, com capítulos e desfechos diferentes. O que você faz hoje volta duas semanas depois.
- **Rotina básica e o resto livre:** trabalho, aula, conta e combinado ficam na Agenda. Fora isso, você faz o que quiser. "E agora?" sugere caminhos para quem pedir.
- **Tudo à vista:** os lugares e o que dá para fazer ficam na tela. No celular, páginas no lugar de rolagem. As pessoas têm rotina, entram, saem e conversam.
- **37 emoções:** ficam ao lado do relógio, com ícone próprio. Um toque explica o que cada uma faz e leva até onde ela melhora.
- **Convites pelo ZapZap:** aceite, sugira algo mais barato, mude o dia, leve alguém ou diga não. Cada resposta tem consequência.
- **Dinheiro ou vida:** quem aceita tudo termina feliz e devendo. Quem só guarda termina com saldo e sem amigos.
- **7 situações profissionais:** CLT, estágio, jovem aprendiz, freelancer, autônomo, empreendedor e desempregado.
- **Escalas de verdade:** 5x2, 5x2 alternada, 6x1, 12x36, meio período e flexível, calculadas dia a dia entre os meses.
- **TrampoJá:** vagas que se renovam, entrevistas, propostas, negociação, promoções e bicos.
- **9 jeitos de encarar o expediente**, do "dar o máximo" ao "enrolar no banheiro".
- **369 eventos** que respeitam a sua situação: sem emprego, sem mensagem do chefe.
- **13 cenários**, celular com 11 aplicativos, sua família, 6 personagens fixos, 16 pessoas para conhecer, 62 conquistas e 15 finais.
- **Tutorial que se joga:** 28 passos em modo treino, sem gastar nada da sua partida. Dá para pular, continuar depois e refazer.
- **Personagem do seu jeito:** cabelo, rosto, olhos, corpo, roupa, cores de cada peça e acessórios, com textos que acompanham o gênero.
- **Sua família:** pai, irmã, irmão, avó, tia e priminho. Você escolhe quem existe, com nome e cara.
- **Quem é quem:** cada contato tem relação, idade, o que faz, do que gosta e o que vocês viveram.
- **Gente nova em cada lugar:** puxe papo, faça amizade e receba convites. As pessoas mudam a cada partida.
- **Você decide:** amizade, ficar ou namorar, com quem quiser.
- **Vida social:** romance opcional, ex só para quem quiser e nome e visual dos contatos editáveis no ZapZap.
- **Avisos e ajuda:** contas perto de vencer aparecem na tela com um botão até o boleto, e a central "Como jogar" tem busca e atalhos.
- **Personagens animados:** oito direções, expressões e uma pose para cada atividade.
- **3 espaços de save**, com exportação e importação. Partidas de todas as versões anteriores continuam funcionando.

| No celular | Agenda | Sua família | Quem é |
| --- | --- | --- | --- |
| ![Praça no celular](docs/capturas/celular.png) | ![Rotina de hoje na Agenda](docs/capturas/agenda.png) | ![Quem faz parte da família](docs/capturas/familia.png) | ![Ficha de uma pessoa no ZapZap](docs/capturas/quem-e.png) |

![Modo Vida: resumo do ano, sonhos, investimentos e a rede social do jogo](docs/capturas/modo-vida.png)

| Visual | Tutorial | Alguém novo | Fim do mês |
| --- | --- | --- | --- |
| ![Opções de aparência na criação](docs/capturas/criacao.png) | ![Passo do tutorial](docs/capturas/tutorial.png) | ![Conversa com alguém na praça](docs/capturas/gente-nova.png) | ![Final e nota](docs/capturas/final.png) |

![Personagem antes e depois do redesenho, parado, andando e em atividades](docs/capturas/personagem.png)

> É um jogo. Salários, descontos, férias, rescisão e décimo terceiro foram simplificados e não servem como cálculo trabalhista ou fiscal.

## Como jogar

Abra `clt-simulator-jogar.html` com dois cliques. É o jogo inteiro em um arquivo, sem instalar nada.

Para rodar a versão modular, usada no desenvolvimento:

```bash
cd clt-simulator
python3 -m http.server 8000
```

Abra <http://localhost:8000>. O `index.html` não funciona aberto direto do disco, porque o navegador bloqueia os arquivos de dados.

O jogo não usa servidor, cadastro, serviço pago nem inteligência artificial para funcionar.

## Tecnologias

JavaScript moderno sem framework, Canvas API, Web Audio API, LocalStorage, HTML e CSS. Nenhuma biblioteca é usada no jogo. O `esbuild` só monta o `clt-simulator-jogar.html`.

## Arquitetura

```text
data/              eventos, emoções, convites, vagas, itens, ajuda e regras em JSON
js/
  gameEngine.js    única porta de entrada para mudar uma partida
  gameState.js     estado, atributos e contas do mês
  economy.js       saldo, cartão, contas, dívidas e extrato
  effects.js       aplica personalidade, itens e dificuldade
  events.js        sorteio, condições e escolhas
  activities.js    disponibilidade e limites das atividades
  time.js          relógio em minutos
  routine.js       deslocamento, sono, compromissos e conflitos
  duty.js, shift.js      hora de sair, atraso e expediente em partes
  stories.js, memory.js  histórias, capítulos e o que os outros lembram
  missions.js, advisor.js, progress.js   rotina do dia, sugestões e as quatro semanas
  presence.js, talk.js   quem está onde e o que diz
  quickRoutines.js       rotinas rápidas
  calendar.js      escalas, turnos, folgas e agenda
  career.js        vagas, entrevistas, promoções, demissão e conta própria
  vida.js, vidaState.js    a virada do mês e o dia a dia do Modo Vida
  traits.js, fame.js, npcLife.js, later.js   jeito, reputação e boatos, vida dos outros e consequências
  wealth.js, home.js, study.js, dreams.js, seasons.js   patrimônio, moradia, cursos, sonhos e datas
  director.js, today.js, context.js   antirrepetição, lembretes e objetos que mudam
  yearbook.js, feed.js     resumo do ano e rede social
  lifeApp.js, futureTab.js, feedApp.js   telas do Modo Vida no celular
  moods.js         as 37 emoções: quando valem e o que fazem
  invites.js       convites, combinados e respostas
  objectives.js    objetivos, pontos e nota
  inventory.js, relationships.js, achievements.js, endings.js
  saveSystem.js    saves, migração, validação e recuperação
  saveShape.js     conferência de saves importados
  art.js, scenes.js, audio.js    pixel art, cenários e sons por código
  moodPanel.js, moodCare.js      relógio, janela e atalhos das emoções
  endScreen.js, shareImage.js    retrospectiva e imagem para compartilhar
  people.js        nomes, tratamento, visual e vida amorosa
  meet.js          desconhecidos dos lugares e como puxar papo
  person.js, look.js, paths.js   personagens, poses e caminhos
  tutorial.js, training.js       tutorial e partida de treino
  help.js, tips.js, peopleEditor.js   ajuda, dicas e edição de amigos
  hud.js, sheets.js, panels.js, dayScreens.js   barra, gavetas, painéis e telas do dia
  cast.js          pessoas andando pelo cenário
  ui.js, creator.js, phone.js, trampoja.js    telas e celular
tests/             regras do motor e teste no navegador
tools/             simulador de partidas e gerador do arquivo único
```

- **Uma fonte de verdade:** a interface só lê o estado. Quem muda é o motor.
- **Tudo ou nada:** cada ação roda em uma cópia do estado, que só vale se tudo der certo.
- **Prévia fiel:** a prévia usa a mesma função que aplica o efeito.
- **Partidas reproduzíveis:** a seed fica no save.

Regras em [docs/MECANICAS.md](docs/MECANICAS.md) e [docs/MODO-VIDA.md](docs/MODO-VIDA.md), andamento em [PROGRESSO.md](PROGRESSO.md), mudanças em [CHANGELOG.md](CHANGELOG.md), decisões em [docs/decisoes](docs/decisoes) e guia para continuar o projeto em [CONTEXTO.md](CONTEXTO.md).

## Testes

```bash
npm test               # 263 testes das regras
npm run simular -- 2   # 968 partidas de 30 dias
node tools/simular-vida.mjs todos 12   # 10 estilos de jogador por 12 meses
npm install && npm run build   # gera o clt-simulator-jogar.html de novo
npm install --no-save playwright-core && node tests/navegador.mjs   # joga no navegador, em seis tamanhos de tela
```

Resultados, falhas encontradas e limitações estão em [docs/TESTES.md](docs/TESTES.md).

## Próximas ideias

- [ ] Modo universitário: trabalho, ônibus para outra cidade, aula até 22h30 e PI para entregar.
- [ ] Dificuldades mais apertadas para quem joga com cuidado.
- [ ] Testes no Firefox, no Safari e em celulares físicos.
- [ ] Instalação como aplicativo, com uso offline.

## Créditos e licenças

Projeto de Manuela Mariano, desenvolvido com auxílio de IA (Claude). Pixel art, música e efeitos sonoros são originais e gerados por código.

- Código: licença MIT, em [LICENSE](LICENSE).
- Fontes [Jersey 15](assets/fonts/Jersey15-OFL.txt) e [Atkinson Hyperlegible](assets/fonts/AtkinsonHyperlegible-LICENSE.txt): SIL Open Font License 1.1.

Pessoas, empresas e valores são fictícios.
