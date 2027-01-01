# Relatório de testes

Execução de 01/01/2027, versão 5.1.0, com Node.js 22 e Chromium.

| Suíte | Resultado | Como repetir |
| --- | --- | --- |
| Regras do motor | 263 de 263 | `npm test` |
| Navegador, arquivo único | 29 de 29 | `node tests/navegador.mjs file:///caminho/clt-simulator-jogar.html` |
| Simulação econômica | 484 partidas de 30 dias, 0 erros | `npm run simular -- 1` |
| Modo Vida, 14 meses | 40 partidas, 0 erros | `node tools/simular-vida.mjs caotico 14 a1` |
| Modo Vida, 5 anos | 10 estilos, 0 erros na versão final | `node tools/simular-vida.mjs todos 60` |

O teste no navegador precisa de `npm install --no-save playwright-core`.

## Modo Vida em partidas longas

Em cada dia de cada partida simulada, o robô confere: saldo inteiro e nunca negativo, atributos entre 0 e 100, um salário por mês, boletos sem repetição, tempo sempre para a frente, evento com ao menos uma saída, texto sem marcador sobrando e ninguém em cena estando longe. No fim, o save precisa abrir de novo.

| Estilo, 5 anos | Patrimônio | Eventos diferentes | Metade das repetições veio depois de |
| --- | ---: | ---: | ---: |
| Automático | R$ 276 mil | 281 | 203 dias |
| Econômico | R$ 109 mil | 277 | 207 dias |
| Consumista | R$ 118 mil | 267 | 196 dias |
| Carreira | R$ 70 mil | 263 | 210 dias |
| Relacionamentos | R$ 190 mil | 310 | 209 dias |
| Desempregado | R$ 25 mil | 183 | 127 dias |
| Endividado | R$ 129 mil | 286 | 205 dias |
| Ignora convites | R$ 250 mil | 272 | 200 dias |
| Caótico | R$ 289 mil | 315 | 216 dias |
| Sonhador, que muda de casa, viaja e financia | R$ 13 mil | 286 | 210 dias |

Também houve rodadas de 3, 6, 12, 24, 36 e 48 meses durante os ajustes. O save de cinco anos fica entre 120 e 143 KB. Um robô leva cerca de 40 segundos para jogar cinco anos sozinho no computador de teste.

**Falhas que só apareceram nessas partidas, já corrigidas:** mural do Espia sem limite, lembrança com pessoa inválida, capítulo órfão depois de viagem, resposta sobre o expediente depois de perder o emprego, evento repetido no mesmo dia depois de viagem, vaga alta demais depois de demissão, aluguel diferente do mostrado e lucro em não pagar contas.

**O que os robôs não medem:** se é divertido, se uma piada cansa e se uma conversa soa natural.

## O que foi verificado

**Automático, nas regras**

- **Tempo:** soma de minutos, virada da meia-noite, sono, deslocamento, horário de funcionamento, conflito com compromisso e hora igual no painel e no celular.
- **Rotina:** ir, avisar, faltar, atraso, expediente em partes igual ao expediente inteiro, e rotina rápida com prévia idêntica ao resultado.
- **Histórias:** todos os caminhos das 27 histórias chegam a um desfecho, sem capítulo órfão e sempre com uma opção de graça.
- **Rotina:** só itens da agenda, no máximo quatro, e nenhum efeito ao tocar em "Ir até lá".
- **Família (5.1):** um mês com ninguém e outro com todo mundo, sem citar quem não existe.
- **Celular (5.1):** em 360x640, 360x800, 390x844, 412x915, 768x1024 e 844x390, jogo, aplicativos, criação e tela final não rolam.
- **Pessoas:** uma pessoa em um lugar por vez, falas sem marcador sobrando e sem repetição seguida, desconhecido nunca fala como íntimo.
- **Cenário:** toda porta tem saída e ninguém atravessa móvel.
- **Emoções, convites, eventos, carreira, dinheiro, escalas, vida social e gênero:** as verificações das versões anteriores continuam, adaptadas aos minutos.
- **Migração:** 71 partidas das versões 1 a 7 abrem, mantêm o que tinham e seguem até o fim do mês. O original fica guardado.
- **Segurança:** saves com tipos errados, textos enormes, referências falsas ou `__proto__` são recusados.

**Automático, no navegador**

- Oito telas em 360x800, 390x844, 412x915, 768x1024, 1366x768 e 1920x1080: nada sobra para o lado, a página não rola e nenhum botão é menor que 34 px.
- Modo Vida nos mesmos seis tamanhos: as três opções do fim do mês, a virada, onze telas de Minha Vida, Futuro, Espia, um objeto do quarto e a conversa sobre a novidade.
- Tutorial inteiro no celular e no computador, criação de partida, recarregar a página, teclado e script injetado bloqueado.
- Toques ao acaso. Durante o desenvolvimento foram mais de 14 mil, sem erro.

**Manual, por captura de tela**

- As telas principais foram olhadas uma a uma em 360, 390 e 1366 px, e por amostra nos outros tamanhos.

**Não feito:** aparelhos físicos, Firefox e Safari.

**Desempenho:** o motor resolve um mês inteiro em cerca de 0,2 segundo.

## Mudanças nos testes antigos

As situações que usavam três períodos passaram a usar horas. O teste de navegador em Python foi trocado por `tests/navegador.mjs`, porque a tela antiga não existe mais. Ele cobre menos casos que o antigo no TrampoJá e no ZapZap. As regras desses aplicativos seguem cobertas em `npm test`.

## Falhas encontradas e corrigidas

| Falha | Como apareceu | Correção |
| --- | --- | --- |
| Resposta ruim não mudava a chance de contratação | Teste da entrevista | Conhecimento e experiência têm um teto no cálculo |
| Histórico não mostrava os meses | Teste no navegador | Janelas aceitam listas aninhadas |
| A palavra "null" aparecia na criação e em eventos | Captura de tela | Partes vazias são ignoradas |
| Meio período mostrava turno de 8 horas | Captura de tela | O horário depende da escala |
| Balão do tutorial cobria os atalhos em 360 px | Teste no navegador | A tela rola até sobrar espaço |
| Personagem sumia atrás do banco da praça | Captura de tela | A ordem de desenho só usa relações certas |
| Pé da frente era cortado na caminhada | Teste de imagem | O quadro ficou maior |
| O jogo travava em convites sem opção de exagero | Simulação | Convites sem exagero têm um padrão |
| Postar todo dia era a melhor estratégia, e de graça | Simulação | As publicações rendem menos |
| Quem só economizava tirava mais nota S que todos | Simulação | A nota S pede felicidade e vida social |
| Desmarcar um combinado na hora em que ele começava quebrava o evento | Revisão do código | O motor recusa e pede para resolver o evento |
| Gráfico final sem valores no eixo | Captura de tela | Os textos do gráfico voltaram |
| Cenário encolhia no celular | Capturas de antes e depois | Em telas densas ele usa a largura toda |
| Avisos da partida anterior cobriam o menu | Captura de tela | O menu limpa os avisos |
| Dia cheio de atividades curtas deixava felicidade e saúde no máximo | Simulação | Ganhos menores para quem já está bem e volta à média à noite |
| Sugestão apontava para um aplicativo que não existia | Teste no navegador | Os atalhos usam os nomes reais, e um teste confere |
| O valor que sobra no mês era cortado em 360 px | Captura de tela | A barra do topo ganhou outra divisão |
| Saldo grande quebrava em duas linhas no resumo do dia | Captura de tela | As colunas se ajustam ao valor |
| A mesma fala saía duas vezes seguidas | Teste das conversas | A última fala dita fica de fora do sorteio |

## Balanceamento

Terminar no azul é ter tudo pago e não dever mais do que se tem. O que os números mostram:

- **Aceitar tudo** termina com vida social alta e sempre no vermelho.
- **Só economizar** fecha no azul com felicidade perto de 46 e estresse perto de 55.
- **Quem namora e sai** passa no Normal na maioria das vezes, e aperta no Difícil e no Caótico.
- **Nenhum estilo** termina com tudo no máximo.

Partidas de 30 dias: 484 | erros: 0 | tempo: 49 s

Cada coluna de dificuldade mostra quantas partidas terminaram no azul.

| Estratégia | Fácil | Normal | Difícil | Caótico | Saldo final | Felicidade | Vida social | Estresse | Lazer | Convites aceitos | Pontos |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| prudente | 100% | 100% | 100% | 100% | R$ 1.646 | 73 | 48 | 19 | R$ 29 | 10.0 de 17.8 | 818 |
| equilibrado | 91% | 91% | 82% | 100% | R$ 780 | 80 | 73 | 14 | R$ 762 | 12.1 de 17.8 | 776 |
| mao de vaca | 100% | 100% | 91% | 100% | R$ 2.518 | 46 | 37 | 55 | R$ 29 | 1.9 de 18.5 | 775 |
| acumulador | 100% | 100% | 100% | 100% | R$ 2.565 | 55 | 28 | 40 | R$ 29 | 1.6 de 18.5 | 795 |
| aceita tudo | 0% | 0% | 0% | 0% | R$ -1.709 | 74 | 69 | 33 | R$ 1.914 | 15.2 de 18.3 | 505 |
| romantico | 100% | 82% | 64% | 36% | R$ 639 | 85 | 81 | 14 | R$ 835 | 14.9 de 18.4 | 781 |
| previdente | 100% | 100% | 100% | 100% | R$ 2.967 | 71 | 44 | 25 | R$ 23 | 1.3 de 18.2 | 873 |
| vitrine | 0% | 0% | 0% | 0% | R$ -1.189 | 86 | 69 | 18 | R$ 476 | 8.4 de 18.5 | 640 |
| encostado | 100% | 91% | 64% | 55% | R$ 888 | 67 | 33 | 28 | R$ 264 | 4.4 de 18.2 | 602 |
| festeiro | 0% | 0% | 0% | 0% | R$ -2.018 | 70 | 63 | 25 | R$ 1.945 | 15.4 de 19.1 | 349 |
| aleatorio | 0% | 0% | 0% | 0% | R$ -1.828 | 83 | 73 | 18 | R$ 1.678 | 8.6 de 18.4 | 448 |

Por situação profissional, com as estratégias prudente, equilibrado e acumulador:

| Vida profissional | Fácil | Normal | Difícil | Caótico | Renda média | Saldo final | Dívida média | Pontos | Estresse |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desempregado | 100% | 100% | 100% | 100% | R$ 1.322 | R$ 934 | R$ 0 | 761 | 24 |
| Estágio 1.400 | 100% | 67% | 67% | 100% | R$ 2.184 | R$ 1.000 | R$ 32 | 769 | 24 |
| Jovem aprendiz 1.000 | 67% | 100% | 100% | 100% | R$ 1.806 | R$ 833 | R$ 14 | 813 | 24 |
| Freelancer | 100% | 100% | 100% | 100% | R$ 4.230 | R$ 2.644 | R$ 0 | 830 | 15 |
| Autônomo | 100% | 100% | 100% | 100% | R$ 4.975 | R$ 2.706 | R$ 0 | 826 | 13 |
| Empreendedor | 100% | 100% | 100% | 100% | R$ 7.148 | R$ 2.803 | R$ 15 | 850 | 13 |
| CLT 2.000 5x2 | 100% | 100% | 100% | 100% | R$ 2.814 | R$ 1.654 | R$ 0 | 771 | 33 |
| CLT 2.000 6x1 | 100% | 100% | 100% | 100% | R$ 2.730 | R$ 1.575 | R$ 0 | 790 | 36 |
| CLT 2.000 12x36 noturno | 100% | 100% | 100% | 100% | R$ 2.640 | R$ 1.490 | R$ 0 | 775 | 20 |
| CLT 2.000 home office | 100% | 100% | 100% | 100% | R$ 2.824 | R$ 1.565 | R$ 0 | 792 | 35 |
| CLT 2.000 sem benefícios | 100% | 100% | 67% | 100% | R$ 2.749 | R$ 1.096 | R$ 6 | 783 | 28 |

| Estratégia | Notas | Finais mais comuns |
|---|---|---|
| prudente | S 14%, A 55%, B 32%, C 0%, D 0% | equilibrio 64%, eremita 20%, adulto 7%, sobrevivente 5% |
| equilibrado | S 5%, A 45%, B 48%, C 2%, D 0% | equilibrio 68%, roles 16%, romance 7%, endividado 7% |
| mao de vaca | S 11%, A 32%, B 55%, C 2%, D 0% | adulto 39%, eremita 30%, rico 16%, equilibrio 9% |
| acumulador | S 23%, A 23%, B 50%, C 5%, D 0% | eremita 55%, adulto 18%, equilibrio 11%, ceo 7% |
| aceita tudo | S 0%, A 0%, B 9%, C 73%, D 18% | mae 59%, memorias 18%, consumista 16%, serasa 7% |
| romantico | S 11%, A 34%, B 55%, C 0%, D 0% | romance 41%, equilibrio 25%, memorias 18%, endividado 7% |
| previdente | S 39%, A 36%, B 25%, C 0%, D 0% | equilibrio 55%, eremita 23%, ceo 9%, adulto 7% |
| vitrine | S 0%, A 2%, B 57%, C 41%, D 0% | mae 50%, endividado 20%, memorias 18%, consumista 11% |
| encostado | S 0%, A 5%, B 39%, C 43%, D 14% | eremita 32%, adulto 25%, mae 11%, endividado 7% |
| festeiro | S 0%, A 0%, B 2%, C 25%, D 73% | mae 70%, consumista 14%, serasa 9%, memorias 7% |
| aleatorio | S 0%, A 0%, B 2%, C 50%, D 48% | memorias 57%, mae 39%, consumista 5% |

Finais: mae 104, equilibrio 103, eremita 70, memorias 53, adulto 42, romance 21, consumista 21, endividado 18, ceo 10, roles 10, serasa 8, sobrevivente 8, rico 8, firma 4, paz 4
Emoção principal do dia: desesperado 21.0%, realizado 14.6%, descansado 9.1%, apaixonado 8.8%, bateria_social 7.0%, solitario 6.0%, preocupado 4.8%, estressado 4.5%, economizou 4.2%, frustrado 3.8%, pos_role 3.4%, fome 3.0%, focado 2.8%, empolgado 1.9%, de_boa 1.6%, arrependido 0.9%, motivado 0.8%, coracao_partido 0.5%, ressaca 0.4%, na_bad 0.2%, tranquilo 0.2%, cansado 0.1%, confuso 0.1%, em_paz 0.1%, alto_astral 0.1%, doente 0.0%, esgotado 0.0%
Emoções vistas: 28 de 28. Não vistas: nenhuma | por partida: 15.7
Demissões: 90 | desempregados que conseguiram vaga: 100% | eventos diferentes por partida: 40.1

Conquistas obtidas pelos robôs: 60 de 62. Não vistas: fitness_janeiro, zen. Depois desta rodada, "Modo zen" passou a pedir até 8 de estresse, porque 0 tinha ficado inalcançável.

## Limitações conhecidas

- **Dá para ficar ou namorar uma pessoa por vez.**
- **Quem controla bem os gastos quase sempre fecha no azul, mesmo no Difícil.** O que muda é a nota e o final.
- **A pontuação média de quem equilibra e de quem só economiza é parecida**, entre 775 e 875. A diferença aparece na nota S, no final e nas conquistas.
- Os testes usaram Chromium. As larguras de celular foram emuladas, com toque. Firefox, Safari e aparelhos físicos ainda não foram testados.
- O botão Compartilhar só aparece onde o navegador aceita enviar imagens. O envio para um aplicativo de verdade não foi testado.
- A conquista "Fitness de janeiro" não apareceu nesta rodada dos robôs. Ela pede treinar uma única vez no mês.
- Os robôs da simulação não usam tutorial, dicas nem nomes personalizados, que não mudam os números da economia.
- O som não foi avaliado por ouvido humano.
