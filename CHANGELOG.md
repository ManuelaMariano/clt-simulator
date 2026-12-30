# Mudanças

## 2.1.1 (30/12/2026)

### Segurança
- Saves importados têm o tipo de cada campo conferido. Arquivos com dados falsos são recusados com o motivo.
- A página só pode rodar os próprios scripts e não chama outros sites. No arquivo único, a rede fica bloqueada.
- O navegador não informa a outros sites de onde a pessoa veio.

## 2.1.0 (30/12/2026)

### Novo
- **Tutorial interativo** de 20 passos em uma partida de treino: mudar de lugar, comprar, pagar um boleto, ler o extrato, achar um contato e convidar para sair. Dá para voltar, pular, continuar depois e refazer pela pausa.
- **Avisos de contas** que vencem amanhã, hoje ou estão atrasadas, com um botão que abre o banco no boleto certo. Cada conta mostra o saldo depois de pagar.
- **ZapZap com todos os contatos**, mesmo sem mensagem nova. O convite mostra custo, tempo e chance, e diz o motivo quando está bloqueado.
- **Vida amorosa opcional**, com seis opções. O ex só existe para quem escolher.
- **Amigos personalizáveis** em cada partida: nome, tratamento, gênero, visual e, na criação, afinidade inicial.
- **Central de ajuda** com 36 respostas em 14 assuntos, busca sem depender de acento e atalhos para a tela certa.
- **Dicas de contexto**, uma por vez, que podem ser desligadas.
- **Personagens redesenhados**, com oito direções, caminhada de oito quadros, sete expressões além da normal, poses por atividade e caminhos que desviam dos móveis.
- Sete eventos sobre vida amorosa e recomeços, conforme as escolhas da criação. O total foi a 161.

### Mudou
- No Desafio, o salário inicial é fixo por situação e aumentos são conquistados jogando. No Vida Adulta e em Minha realidade, ele continua livre.
- As animações de atividade podem ser puladas e não seguram a próxima jogada.

### Compatibilidade
- Saves passam da versão 1 ou 2 para a 3 sozinhos, com os nomes e as pessoas que já tinham. O original fica guardado em `sobrou-mes:slot:N:v1` ou `:v2`.
- Desafios já começados com outro salário continuam com ele.

## 2.0.0 (29/12/2026)

O jogo **Sobrou Mês** agora é **CLT Simulator: Cansado, Liso e Tentando**.

### Novo
- Sete situações profissionais no lugar das profissões fixas, com profissão em texto livre.
- Seis escalas, cinco turnos e três modalidades, com sorteio de condições e prévia dos primeiros 14 dias.
- Salário de R$ 1.200 a R$ 7.000, personalizado ou sorteado. Ganhar mais traz mais pressão.
- Nove benefícios, com vale-alimentação e vale-refeição em saldos separados no banco.
- TrampoJá, com vagas, filtros, comparação, entrevistas, propostas, negociação e indicadores.
- Nove comportamentos no expediente, dez níveis de carreira, advertências, demissão, férias e décimo terceiro.
- Modos Desafio, Vida Adulta e Minha realidade.
- Histórico mensal e anual, moto, carro, viagem e apartamento.
- 54 eventos, 23 perguntas de entrevista e 16 conquistas.
- Automático de vários dias e tela de carregamento com dez frases.

### Mudou
- O app Trampos virou TrampoJá.
- A criação exige um nome e sorteia o visual. Não há mais nome nem profissão pré-escolhidos.
- O arquivo único agora se chama `clt-simulator-jogar.html`.

### Compatibilidade
- Saves passam da versão 1 para a 2 sozinhos. O original fica guardado em `sobrou-mes:slot:N:v1`.
- As chaves no navegador continuam começando com `sobrou-mes`, para não perder partidas.

## 1.0.0

Primeira versão, com o nome Sobrou Mês.
