# Contexto do projeto

Para quem for continuar o CLT Simulator, seja uma pessoa ou uma IA.

## O que é

Jogo de navegador em pixel art, de Manuela Mariano, desenvolvido com auxílio de IA. Humor brasileiro, sem servidor, cadastro ou serviço pago.

## Regras que não podem quebrar

1. `state` é a única fonte de verdade e é JSON puro. A interface só lê; quem muda é a classe `Game`.
2. Dinheiro é sempre inteiro, em centavos.
3. A prévia usa a mesma função que aplica o efeito.
4. Todo sorteio da partida passa por `rng.js`. `Math.random` só serve para visual e criação.
5. Pagamentos únicos usam `creditOnce`. O salário usa `salaryMonths`.
6. Todo evento tem uma opção que funciona sem dinheiro, e todo gasto opcional também.
7. Evento de trabalho diz para quem serve (`hasBoss`, `self`, `unemployed` ou `kind`).
8. As chaves do navegador começam com `sobrou-mes`. Não renomeie: os jogadores perderiam as partidas.
9. Se o formato do save mudar, aumente `SAVE_VERSION`, escreva a migração e guarde partidas antigas em `tests/`.
10. Texto do jogo nunca cita pessoas pelo nome. Use marcadores como `{rafa}` ou `{rafa:o}`, que `people.js` troca pelas escolhas da partida.
11. O tutorial roda em uma cópia (`js/training.js`). Nada dele pode chegar à partida, além do andamento do próprio tutorial e das ajudas já vistas.
12. Texto entra na tela pela função `el`, nunca como HTML. A página só carrega os próprios arquivos (política no `index.html`).
13. Campo novo no save precisa do seu tipo em `js/saveShape.js`.
14. O resultado de uma atividade é aplicado antes da animação. A animação é só visual.
15. As emoções são calculadas em `js/moods.js`. Penalidade de emoção mora só nas tabelas desse arquivo, para nunca ser cobrada duas vezes ([por quê](docs/decisoes/001-emocoes-calculadas.md)).
16. Os limites de "crítico" ficam em `LIMITS` (`js/gameState.js`). Motor, emoções e rosto do personagem usam os mesmos.
17. "Ver atividades" só navega. Nenhuma janela de emoção executa ou gasta algo.
18. A partida acaba no dia 30. Os valores `vida` e `realidade` de `mode` só existem para abrir partidas antigas.

## Onde mexer

| Quero mudar | Arquivo |
| --- | --- |
| Eventos, conversas, perguntas, itens, conquistas | `data/*.json` |
| Escalas, turnos, benefícios, níveis, comportamentos | `data/jobs.json` |
| Contas, dificuldades e limites | `data/config.json` |
| Dias de trabalho e agenda | `js/calendar.js` |
| Vagas, entrevistas, promoção e demissão | `js/career.js` |
| Salário, vales e dívidas | `js/economy.js` |
| Objetivos e nota | `js/objectives.js` |
| Emoções: textos / regras e efeitos | `data/moods.json` / `js/moods.js` |
| Ícones das emoções | `ICONS` em `js/art.js`, com o nome `mood_<id>` |
| Relógio, janela e álbum das emoções | `js/moodPanel.js`, `js/moodCare.js` |
| Convites: textos e preços / regras | `data/invites.json` / `js/invites.js` |
| Finais e retrospectiva | `js/endings.js`, `js/endScreen.js`, `js/shareImage.js` |
| Tela de criação | `js/creator.js` |
| Opções de visual por gênero | `js/look.js` |
| Gente nova: textos e lugar / regras | `meet` em `data/npcs.json` / `js/meet.js` |
| Aplicativo de empregos | `js/trampoja.js` |
| Nomes, tratamento e vida amorosa | `js/people.js`, `js/peopleEditor.js` |
| Passos do tutorial | `js/tutorial.js`, `js/training.js` |
| Respostas da ajuda | `data/help.json` |
| Dicas de contexto | `js/tips.js` |
| Corpo, roupas, poses e expressões | `js/person.js`, `js/look.js` |
| Desvio de móveis e ordem de desenho | `js/paths.js` |
| Cenários e logo | `js/scenes.js`, `js/art.js` |

## Depois de mudar

```bash
npm test
npm run simular -- 2
npm install && npm run build
python3 tests/navegador.py    # com npm start em outro terminal; CHROMIUM=caminho usa um navegador já instalado; "social antigas" no fim roda só essas partes
```

O simulador regrava `docs/simulacao.md`. O `clt-simulator-jogar.html` só muda depois do `build`.

Quem o jogador ainda não conhece não pode aparecer em contato, mensagem ou convite: confira com `isKnown`. Nome e visual dessas pessoas saem da seed e não vão para o save. Em textos para o jogador, escreva `cansado(a)`: a tela troca pela forma certa.

O par não é uma pessoa fixa. Em eventos, mensagens e convites de amor, use `{par:o}` ou `"par"` no lugar do id e ponha `"par": true` nas condições. Quem é o par fica em `state.social.with`.

## Estado atual

Versão 3.2.0, com save na versão 6, completa e testada. Os pontos em aberto estão no fim de [docs/TESTES.md](docs/TESTES.md).
