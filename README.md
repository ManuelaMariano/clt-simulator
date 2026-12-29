# CLT Simulator

**Cansado, Liso e Tentando.** Escolha sua escala, seu salário e sua sorte em um jogo de pixel art sobre trabalho, boletos e vida adulta no Brasil.

![Tela do jogo com as vagas do TrampoJá abertas no celular](docs/capturas/jogo.png)

## O jogo

A pergunta não é qual é a sua profissão, e sim em que condições você trabalha. A profissão é um texto livre: o que muda o jogo é a escala, o turno, o salário, os benefícios e a pressão.

- **3 modos:** Desafio (30 dias, objetivos e nota), Vida Adulta (sem data para acabar) e Minha realidade (com os seus números).
- **7 situações profissionais:** CLT, estágio, jovem aprendiz, freelancer, autônomo, empreendedor e desempregado.
- **Escalas de verdade:** 5x2, 5x2 alternada, 6x1, 12x36, meio período e flexível, calculadas dia a dia entre os meses.
- **TrampoJá:** vagas que se renovam, entrevistas, propostas, negociação, promoções e bicos.
- **9 jeitos de encarar o expediente**, do "dar o máximo" ao "enrolar no banheiro".
- **154 eventos** que respeitam a sua situação: sem emprego, sem mensagem do chefe.
- **12 cenários**, celular com 10 aplicativos, 8 personagens, 51 conquistas e 9 finais.
- **3 espaços de save**, com exportação e importação. Partidas do Sobrou Mês continuam funcionando.

| Criação | Entrevista | Fim do desafio |
| --- | --- | --- |
| ![Escolha das condições de trabalho](docs/capturas/criacao.png) | ![Pergunta de entrevista](docs/capturas/entrevista.png) | ![Nota e objetivos do mês](docs/capturas/final.png) |

> É um jogo. Salários, descontos, férias, rescisão e décimo terceiro foram simplificados e não servem como cálculo trabalhista ou fiscal.

## Como jogar

Abra `clt-simulator-jogar.html` com dois cliques. É o jogo inteiro em um arquivo, sem instalar nada.

Para rodar a versão modular, usada no desenvolvimento:

```bash
cd clt-simulator
python3 -m http.server 8000
```

Abra <http://localhost:8000>. O `index.html` não funciona aberto direto do disco, porque o navegador bloqueia os arquivos de dados.

## Publicar no GitHub Pages

1. Envie o conteúdo desta pasta para um repositório.
2. No GitHub, abra **Settings > Pages**.
3. Em **Source**, escolha **Deploy from a branch**, a branch `main` e a pasta `/ (root)`.
4. Salve e aguarde alguns minutos. O endereço aparece na mesma página.

O jogo não usa servidor, cadastro, serviço pago nem inteligência artificial para funcionar.

## Tecnologias

JavaScript moderno sem framework, Canvas API, Web Audio API, LocalStorage, HTML e CSS. Nenhuma biblioteca é usada no jogo. O `esbuild` só monta o `clt-simulator-jogar.html`.

## Arquitetura

```text
data/              eventos, vagas, entrevistas, itens e regras em JSON
js/
  gameEngine.js    única porta de entrada para mudar uma partida
  gameState.js     estado, atributos e contas do mês
  economy.js       saldo, cartão, contas, dívidas e extrato
  effects.js       aplica personalidade, itens e dificuldade
  events.js        sorteio, condições e escolhas
  activities.js    disponibilidade e limites das atividades
  calendar.js      escalas, turnos, folgas e agenda
  career.js        vagas, entrevistas, promoções, demissão e conta própria
  objectives.js    objetivos e nota do Modo Desafio
  inventory.js, relationships.js, achievements.js, endings.js
  saveSystem.js    saves, migração, validação e recuperação
  art.js, scenes.js, audio.js    pixel art, cenários e sons por código
  ui.js, creator.js, phone.js, trampoja.js    telas e celular
tests/             regras do motor e teste no navegador
tools/             simulador de partidas e gerador do arquivo único
```

- **Uma fonte de verdade:** a interface só lê o estado. Quem muda é o motor.
- **Tudo ou nada:** cada ação roda em uma cópia do estado, que só vale se tudo der certo.
- **Prévia fiel:** a prévia usa a mesma função que aplica o efeito.
- **Partidas reproduzíveis:** a seed fica no save.

Regras em [docs/MECANICAS.md](docs/MECANICAS.md), mudanças em [CHANGELOG.md](CHANGELOG.md) e guia para continuar o projeto em [CONTEXTO.md](CONTEXTO.md).

## Testes

```bash
npm test               # 80 testes das regras
npm run simular -- 4   # 1.440 partidas de um mês e 30 de treze meses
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
