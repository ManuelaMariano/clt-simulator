# CLT Simulator

**Cansado, Liso e Tentando.**

Jogo em pixel art sobre trabalho, boletos e vida adulta no Brasil. Você tem 30 dias para pagar as contas e ainda ter uma vida. **203 eventos, 62 conquistas e 15 finais.** JavaScript puro, sem frameworks.

**[Jogar agora no navegador](https://manuelamariano.github.io/clt-simulator/)**

![Tela do jogo com o relógio, as emoções e um convite no celular](docs/capturas/jogo.png)

## O jogo

A pergunta não é qual é a sua profissão, e sim em que condições você trabalha. A profissão é um texto livre: o que muda o jogo é a escala, o turno, o salário, os benefícios e a pressão.

- **30 dias, um desafio:** o mês acaba no dia 30, com um final, uma nota e uma retrospectiva para baixar ou compartilhar.
- **28 emoções:** ficam ao lado do relógio, com ícone próprio. Um toque explica o que cada uma faz e leva até onde ela melhora.
- **Convites pelo ZapZap:** aceite, sugira algo mais barato, mude o dia, leve alguém ou diga não. Cada resposta tem consequência.
- **Dinheiro ou vida:** quem aceita tudo termina feliz e devendo. Quem só guarda termina com saldo e sem amigos.
- **7 situações profissionais:** CLT, estágio, jovem aprendiz, freelancer, autônomo, empreendedor e desempregado.
- **Escalas de verdade:** 5x2, 5x2 alternada, 6x1, 12x36, meio período e flexível, calculadas dia a dia entre os meses.
- **TrampoJá:** vagas que se renovam, entrevistas, propostas, negociação, promoções e bicos.
- **9 jeitos de encarar o expediente**, do "dar o máximo" ao "enrolar no banheiro".
- **203 eventos** que respeitam a sua situação: sem emprego, sem mensagem do chefe.
- **12 cenários**, celular com 10 aplicativos, 8 personagens, 16 pessoas para conhecer, 62 conquistas e 15 finais.
- **Tutorial que se joga:** 25 passos em modo treino, sem gastar nada da sua partida. Dá para pular, continuar depois e refazer.
- **Personagem do seu jeito:** gênero, visual correspondente e textos que acompanham.
- **Gente nova em cada lugar:** puxe papo, faça amizade e receba convites. As pessoas mudam a cada partida.
- **Você decide:** amizade, ficar ou namorar, com quem quiser.
- **Vida social:** romance opcional, ex só para quem quiser e nome e visual dos contatos editáveis no ZapZap.
- **Avisos e ajuda:** contas perto de vencer aparecem na tela com um botão até o boleto, e a central "Como jogar" tem busca e atalhos.
- **Personagens animados:** oito direções, expressões e uma pose para cada atividade.
- **3 espaços de save**, com exportação e importação. Partidas de todas as versões anteriores continuam funcionando.

| Emoções | Tutorial | Entrevista | Fim do mês |
| --- | --- | --- | --- |
| ![Janela da emoção Com fome](docs/capturas/emocao.png) | ![Treino de como ler uma emoção](docs/capturas/tutorial.png) | ![Pergunta de entrevista](docs/capturas/entrevista.png) | ![Final, nota e retrospectiva](docs/capturas/final.png) |

![Praça com pessoas para conhecer](docs/capturas/gente-nova.png)

![Contato no ZapZap com as opções de amizade e paquera](docs/capturas/zapzap.png)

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
  calendar.js      escalas, turnos, folgas e agenda
  career.js        vagas, entrevistas, promoções, demissão e conta própria
  moods.js         as 28 emoções: quando valem e o que fazem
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
  ui.js, creator.js, phone.js, trampoja.js    telas e celular
tests/             regras do motor e teste no navegador
tools/             simulador de partidas e gerador do arquivo único
```

- **Uma fonte de verdade:** a interface só lê o estado. Quem muda é o motor.
- **Tudo ou nada:** cada ação roda em uma cópia do estado, que só vale se tudo der certo.
- **Prévia fiel:** a prévia usa a mesma função que aplica o efeito.
- **Partidas reproduzíveis:** a seed fica no save.

Regras em [docs/MECANICAS.md](docs/MECANICAS.md), mudanças em [CHANGELOG.md](CHANGELOG.md), decisões em [docs/decisoes](docs/decisoes) e guia para continuar o projeto em [CONTEXTO.md](CONTEXTO.md).

## Testes

```bash
npm test               # 179 testes das regras
npm run simular -- 2   # 968 partidas de 30 dias
npm install && npm run build   # gera o clt-simulator-jogar.html de novo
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
