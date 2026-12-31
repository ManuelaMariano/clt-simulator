# Relatório de testes

Execução de 31/12/2026, versão 3.2.0, com Node.js 22 e Chromium.

| Suíte | Resultado | Como repetir |
| --- | --- | --- |
| Regras do motor | 179 de 179 | `npm test` |
| Navegador, versão modular | 159 de 159 | `npm start` e, em outro terminal, `python3 tests/navegador.py` |
| Navegador, arquivo único | 159 de 159 | `python3 tests/navegador.py file:///caminho/clt-simulator-jogar.html`, sem servidor |
| Simulação econômica | 968 partidas de 30 dias, 0 erros | `npm run simular -- 2` |

## O que foi verificado

- **Relógio:** hora, data e período iguais no painel e no celular, durante o mês inteiro.
- **Emoções:** cada uma liga e desliga no limite certo, tem ícone, frases e caminho de melhora. O que a janela mostra é o que o motor cobra, uma vez só. "Ver atividades" não muda a partida.
- **Convites novos:** custo da prévia igual ao cobrado, choque com trabalho e prova, versão barata, companhia, furo e convite ignorado.
- **Eventos de gasto:** 42 novos, com 3 a 5 opções e pelo menos uma de graça.
- **Fim da partida:** nada avança depois do dia 30, os 15 finais e as 62 conquistas são alcançáveis, e a imagem é gerada no aparelho.
- **Escalas:** folgas certas em todas as escalas, inclusive na virada do mês, e um mês inteiro em cada combinação de escala, turno e modalidade.
- **Dinheiro:** salário, vales, bônus, férias e décimo terceiro entram uma única vez. O extrato fecha com o saldo.
- **Dinheiro infinito:** um ano no automático com cada situação sem chefe, com teto de renda por mês.
- **Carreira:** promoção aceita e recusada, efetivação do estágio, advertências, demissão, desemprego por seis meses e troca de emprego.
- **TrampoJá:** candidatura com espera, entrevista, proposta, negociação e recusa. A entrevista continua de onde parou ao recarregar a página.
- **Tutorial:** os 25 passos em 360, 390, 820, 1366 e 1920 px, com o balão sempre fora do destaque. O estado antes e depois do treino é igual, fora o andamento do tutorial. Pular, voltar, continuar depois de recarregar e refazer.
- **Contas:** avisos de amanhã, hoje e atrasada, saldo insuficiente, nenhuma conta, débito automático e atalho até o boleto certo.
- **Convites:** bloqueado, aceito e recusado, com o custo igual ao da prévia. Recusa não cobra.
- **Vida social:** sem ex, ex com nome próprio, parceria, sem romance e nomes diferentes em duas partidas.
- **Gênero:** cada opção mostra o visual correspondente, nenhum visual some e nenhum texto sobra com "(a)" para mulher ou homem.
- **Amizade, ficar e namorar:** funciona com amigos e gente nova, a história cita a pessoa certa e terminar desmarca o que era a dois.
- **Gente nova:** muda entre partidas, não muda dentro da mesma, não aparece antes de ser conhecida e entra no ZapZap depois.
- **Personagem:** oito direções, quadros sem corte, poses, prioridade das expressões, caminhos sem atravessar móveis e ordem de desenho. O resultado vem antes da animação e não se repete. A comemoração do salário não volta ao recarregar.
- **Migração:** 11 partidas criadas pela versão 1, 12 pela versão 2 11 pela versão 3, 8 pela versão 4 e 6 pela versão 5 abrem, mantêm dinheiro, atributos, conquistas, relações e eventos pendentes, e seguem até o fim do mês. A cópia do original fica idêntica.
- **Regras antigas:** prévia igual ao efeito, eventos com saída sem dinheiro, seed reproduzível e saves validados.
- **Desafio:** salário inicial travado, promoção, troca de emprego e partidas antigas com o salário que já tinham.
- **Segurança:** saves importados com tipos errados, textos enormes, referências falsas ou `__proto__` são recusados. Script injetado não roda, e a página não chama outros sites.
- **Telas:** 12 cenários, 10 aplicativos, teclado e larguras de 360, 390, 820 e 1920 px.

## Mudanças nos testes antigos

As situações que usavam profissões foram reescritas para as novas condições. O teste "demissão, vaga nova e promoção" virou vários testes em `tests/trabalho.test.mjs`, porque a vaga deixou de ser imediata.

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

## Balanceamento

Terminar no azul é ter tudo pago e não dever mais do que se tem. O que os números mostram:

- **Aceitar tudo** termina com felicidade 95 e quase sempre no vermelho.
- **Só economizar** termina com mais dinheiro, mas com vida social perto de 20 e, na maioria das vezes, no final "Eremita com saldo".
- **Equilibrar** guarda menos e tira mais notas S.

Partidas de 30 dias: 968 | erros: 0 | tempo: 35 s

Cada coluna de dificuldade mostra quantas partidas terminaram no azul.

| Estratégia | Fácil | Normal | Difícil | Caótico | Saldo final | Felicidade | Vida social | Estresse | Lazer | Convites aceitos | Pontos |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| prudente | 100% | 100% | 95% | 100% | R$ 1.434 | 88 | 39 | 6 | R$ 36 | 9.9 de 17.9 | 832 |
| equilibrado | 100% | 100% | 86% | 91% | R$ 994 | 97 | 93 | 5 | R$ 441 | 12.7 de 17.6 | 832 |
| mao de vaca | 100% | 100% | 95% | 100% | R$ 2.353 | 66 | 23 | 22 | R$ 38 | 1.7 de 18.3 | 842 |
| acumulador | 100% | 100% | 100% | 95% | R$ 2.044 | 36 | 8 | 22 | R$ 35 | 1.6 de 18.1 | 769 |
| aceita tudo | 5% | 0% | 0% | 0% | R$ -1.557 | 96 | 94 | 13 | R$ 1.797 | 15.6 de 18.5 | 537 |
| romantico | 100% | 86% | 50% | 68% | R$ 589 | 99 | 97 | 1 | R$ 753 | 15.2 de 18.4 | 766 |
| previdente | 100% | 100% | 100% | 95% | R$ 2.246 | 78 | 21 | 5 | R$ 27 | 1.6 de 18.1 | 828 |
| vitrine | 5% | 0% | 0% | 5% | R$ -1.129 | 98 | 88 | 8 | R$ 357 | 8.3 de 18.6 | 648 |
| encostado | 100% | 100% | 73% | 50% | R$ 1.012 | 91 | 17 | 3 | R$ 168 | 4.1 de 18.2 | 625 |
| festeiro | 0% | 0% | 0% | 0% | R$ -1.663 | 87 | 87 | 4 | R$ 1.871 | 14.9 de 17.9 | 380 |
| aleatorio | 45% | 32% | 5% | 0% | R$ -1.182 | 96 | 93 | 4 | R$ 954 | 8.5 de 18.3 | 488 |

Por situação profissional, com as estratégias prudente, equilibrado e acumulador:

| Vida profissional | Fácil | Normal | Difícil | Caótico | Renda média | Saldo final | Dívida média | Pontos | Estresse |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desempregado | 100% | 100% | 83% | 100% | R$ 1.141 | R$ 882 | R$ 3 | 772 | 10 |
| Estágio 1.400 | 100% | 100% | 83% | 100% | R$ 2.015 | R$ 1.000 | R$ 56 | 809 | 8 |
| Jovem aprendiz 1.000 | 100% | 100% | 83% | 83% | R$ 1.533 | R$ 687 | R$ 5 | 780 | 5 |
| Freelancer | 100% | 100% | 100% | 100% | R$ 3.763 | R$ 2.309 | R$ 0 | 833 | 12 |
| Autônomo | 100% | 100% | 100% | 100% | R$ 4.218 | R$ 2.280 | R$ 0 | 839 | 9 |
| Empreendedor | 100% | 100% | 100% | 83% | R$ 6.501 | R$ 2.563 | R$ 40 | 843 | 12 |
| CLT 2.000 5x2 | 100% | 100% | 100% | 100% | R$ 2.424 | R$ 1.499 | R$ 0 | 811 | 14 |
| CLT 2.000 6x1 | 100% | 100% | 100% | 100% | R$ 2.388 | R$ 1.387 | R$ 0 | 830 | 20 |
| CLT 2.000 12x36 noturno | 100% | 100% | 100% | 83% | R$ 2.416 | R$ 1.384 | R$ 56 | 785 | 5 |
| CLT 2.000 home office | 100% | 100% | 100% | 100% | R$ 2.446 | R$ 1.330 | R$ 0 | 810 | 16 |
| CLT 2.000 sem benefícios | 100% | 100% | 83% | 100% | R$ 2.585 | R$ 1.078 | R$ 3 | 808 | 10 |

| Estratégia | Notas | Finais mais comuns |
|---|---|---|
| prudente | S 18%, A 52%, B 30%, C 0%, D 0% | equilibrio 39%, eremita 35%, ceo 11%, adulto 9% |
| equilibrado | S 22%, A 50%, B 27%, C 1%, D 0% | equilibrio 85%, endividado 5%, roles 3%, romance 2% |
| mao de vaca | S 16%, A 56%, B 24%, C 5%, D 0% | eremita 66%, equilibrio 15%, ceo 9%, adulto 6% |
| acumulador | S 6%, A 34%, B 55%, C 6%, D 0% | eremita 83%, ceo 6%, firma 5%, adulto 3% |
| aceita tudo | S 0%, A 0%, B 16%, C 68%, D 16% | memorias 51%, mae 47%, consumista 2% |
| romantico | S 9%, A 39%, B 41%, C 11%, D 0% | romance 49%, memorias 23%, equilibrio 16%, roles 10% |
| previdente | S 15%, A 43%, B 42%, C 0%, D 0% | eremita 69%, firma 15%, adulto 8%, ceo 5% |
| vitrine | S 0%, A 11%, B 43%, C 44%, D 1% | mae 50%, memorias 28%, endividado 15%, consumista 6% |
| encostado | S 0%, A 9%, B 41%, C 47%, D 3% | eremita 51%, adulto 17%, endividado 9%, ceo 9% |
| festeiro | S 0%, A 0%, B 0%, C 36%, D 64% | mae 48%, memorias 41%, serasa 8%, consumista 3% |
| aleatorio | S 0%, A 0%, B 14%, C 51%, D 35% | memorias 50%, mae 28%, roles 20%, endividado 1% |

Finais: eremita 268, memorias 172, mae 162, equilibrio 141, romance 45, adulto 39, ceo 37, roles 30, endividado 27, firma 17, consumista 10, serasa 9, sobrevivente 7, paz 3, rico 1
Emoção principal do dia: solitario 18.4%, desesperado 14.9%, fome 12.7%, realizado 9.4%, motivado 6.7%, apaixonado 6.6%, focado 5.7%, pos_role 4.7%, frustrado 3.7%, bateria_social 3.3%, preocupado 3.2%, economizou 3.0%, empolgado 2.2%, na_bad 1.4%, doente 1.1%, arrependido 0.8%, alto_astral 0.6%, estressado 0.6%, ressaca 0.5%, de_boa 0.3%, em_paz 0.1%, tranquilo 0.0%, cansado 0.0%, coracao_partido 0.0%, esgotado 0.0%, confuso 0.0%
Emoções vistas: 27 de 28. Não vistas: sobrecarga | por partida: 13.7
Demissões: 173 | desempregados que conseguiram vaga: 100% | eventos diferentes por partida: 38.5

Conquistas obtidas pelos robôs: 62 de 62. Não vistas: nenhuma

## Limitações conhecidas

- **Dá para ficar ou namorar uma pessoa por vez.**
- **Quem controla bem os gastos quase sempre fecha no azul, mesmo no Difícil.** O que muda é a nota e o final.
- **A pontuação média de quem equilibra e de quem só economiza é parecida**, por volta de 830. A diferença aparece na nota S, no final e nas conquistas.
- Os testes usaram Chromium. As larguras de celular foram emuladas, com toque. Firefox, Safari e aparelhos físicos ainda não foram testados.
- O botão Compartilhar só aparece onde o navegador aceita enviar imagens. O envio para um aplicativo de verdade não foi testado.
- Os robôs da simulação não usam tutorial, dicas nem nomes personalizados, que não mudam os números da economia.
- O som não foi avaliado por ouvido humano.
