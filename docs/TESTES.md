# Relatório de testes

Execução de 31/12/2026, versão 3.1.0, com Node.js 22 e Chromium.

| Suíte | Resultado | Como repetir |
| --- | --- | --- |
| Regras do motor | 168 de 168 | `npm test` |
| Navegador, versão modular | 148 de 148 | `npm start` e, em outro terminal, `python3 tests/navegador.py` |
| Navegador, arquivo único | 148 de 148 | `python3 tests/navegador.py file:///caminho/clt-simulator-jogar.html`, sem servidor |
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
- **Gente nova:** muda entre partidas, não muda dentro da mesma, não aparece antes de ser conhecida e entra no ZapZap depois.
- **Personagem:** oito direções, quadros sem corte, poses, prioridade das expressões, caminhos sem atravessar móveis e ordem de desenho. O resultado vem antes da animação e não se repete. A comemoração do salário não volta ao recarregar.
- **Migração:** 11 partidas criadas pela versão 1, 12 pela versão 2 11 pela versão 3 e 8 pela versão 4 abrem, mantêm dinheiro, atributos, conquistas, relações e eventos pendentes, e seguem até o fim do mês. A cópia do original fica idêntica.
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

Partidas de 30 dias: 968 | erros: 0 | tempo: 31 s

Cada coluna de dificuldade mostra quantas partidas terminaram no azul.

| Estratégia | Fácil | Normal | Difícil | Caótico | Saldo final | Felicidade | Vida social | Estresse | Lazer | Convites aceitos | Pontos |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| prudente | 100% | 100% | 100% | 100% | R$ 1.430 | 87 | 38 | 6 | R$ 32 | 9.9 de 18.0 | 829 |
| equilibrado | 100% | 100% | 95% | 100% | R$ 954 | 96 | 93 | 5 | R$ 454 | 13.1 de 18.2 | 832 |
| mao de vaca | 100% | 100% | 95% | 100% | R$ 2.333 | 65 | 23 | 23 | R$ 35 | 1.7 de 18.1 | 835 |
| acumulador | 100% | 100% | 100% | 95% | R$ 2.006 | 36 | 8 | 23 | R$ 29 | 1.5 de 17.9 | 765 |
| aceita tudo | 5% | 0% | 0% | 0% | R$ -1.548 | 96 | 94 | 13 | R$ 1.841 | 16.1 de 18.9 | 544 |
| romantico | 100% | 95% | 77% | 86% | R$ 785 | 99 | 97 | 2 | R$ 539 | 15.6 de 18.6 | 817 |
| previdente | 100% | 100% | 100% | 95% | R$ 2.222 | 77 | 21 | 4 | R$ 29 | 1.7 de 18.2 | 834 |
| vitrine | 9% | 0% | 0% | 0% | R$ -1.123 | 97 | 89 | 10 | R$ 367 | 8.5 de 18.8 | 652 |
| encostado | 100% | 100% | 73% | 68% | R$ 1.059 | 91 | 19 | 4 | R$ 176 | 4.1 de 18.3 | 631 |
| festeiro | 0% | 0% | 0% | 0% | R$ -1.698 | 86 | 86 | 5 | R$ 1.859 | 15.1 de 18.5 | 374 |
| aleatorio | 36% | 23% | 5% | 14% | R$ -1.232 | 95 | 94 | 4 | R$ 975 | 9.5 de 19.5 | 492 |

Por situação profissional, com as estratégias prudente, equilibrado e acumulador:

| Vida profissional | Fácil | Normal | Difícil | Caótico | Renda média | Saldo final | Dívida média | Pontos | Estresse |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desempregado | 100% | 100% | 100% | 100% | R$ 1.129 | R$ 868 | R$ 3 | 761 | 14 |
| Estágio 1.400 | 100% | 100% | 83% | 100% | R$ 2.067 | R$ 1.038 | R$ 56 | 806 | 7 |
| Jovem aprendiz 1.000 | 100% | 100% | 100% | 100% | R$ 1.525 | R$ 657 | R$ 3 | 776 | 7 |
| Freelancer | 100% | 100% | 100% | 100% | R$ 3.730 | R$ 2.315 | R$ 0 | 824 | 12 |
| Autônomo | 100% | 100% | 100% | 100% | R$ 4.217 | R$ 2.278 | R$ 0 | 834 | 8 |
| Empreendedor | 100% | 100% | 100% | 100% | R$ 6.263 | R$ 2.306 | R$ 18 | 829 | 11 |
| CLT 2.000 5x2 | 100% | 100% | 100% | 100% | R$ 2.430 | R$ 1.460 | R$ 0 | 816 | 13 |
| CLT 2.000 6x1 | 100% | 100% | 100% | 100% | R$ 2.398 | R$ 1.399 | R$ 0 | 831 | 21 |
| CLT 2.000 12x36 noturno | 100% | 100% | 100% | 83% | R$ 2.447 | R$ 1.410 | R$ 56 | 808 | 5 |
| CLT 2.000 home office | 100% | 100% | 100% | 100% | R$ 2.459 | R$ 1.308 | R$ 0 | 807 | 14 |
| CLT 2.000 sem benefícios | 100% | 100% | 100% | 100% | R$ 2.580 | R$ 1.059 | R$ 0 | 802 | 12 |

| Estratégia | Notas | Finais mais comuns |
|---|---|---|
| prudente | S 19%, A 48%, B 31%, C 2%, D 0% | equilibrio 41%, eremita 36%, adulto 11%, ceo 9% |
| equilibrado | S 24%, A 48%, B 27%, C 1%, D 0% | equilibrio 92%, roles 5%, sobrevivente 2%, mae 1% |
| mao de vaca | S 16%, A 55%, B 25%, C 5%, D 0% | eremita 66%, equilibrio 18%, adulto 7%, ceo 5% |
| acumulador | S 2%, A 35%, B 56%, C 7%, D 0% | eremita 80%, ceo 8%, firma 6%, adulto 2% |
| aceita tudo | S 0%, A 0%, B 18%, C 66%, D 16% | memorias 53%, mae 45%, consumista 1% |
| romantico | S 15%, A 57%, B 27%, C 1%, D 0% | equilibrio 68%, roles 16%, endividado 5%, ceo 3% |
| previdente | S 15%, A 45%, B 40%, C 0%, D 0% | eremita 66%, firma 14%, adulto 10%, ceo 6% |
| vitrine | S 0%, A 11%, B 48%, C 41%, D 0% | mae 50%, memorias 31%, endividado 14%, consumista 5% |
| encostado | S 1%, A 11%, B 44%, C 39%, D 5% | eremita 53%, adulto 16%, ceo 8%, mae 6% |
| festeiro | S 0%, A 0%, B 0%, C 33%, D 67% | mae 49%, memorias 40%, serasa 9%, consumista 2% |
| aleatorio | S 0%, A 0%, B 17%, C 50%, D 33% | memorias 48%, mae 31%, roles 19%, endividado 2% |

Finais: eremita 265, equilibrio 198, mae 165, memorias 155, adulto 41, roles 36, ceo 34, endividado 23, firma 17, sobrevivente 12, serasa 9, consumista 8, paz 5
Emoção principal do dia: solitario 18.5%, desesperado 14.8%, fome 12.5%, realizado 9.5%, apaixonado 7.3%, motivado 6.5%, focado 5.9%, pos_role 4.6%, frustrado 3.7%, economizou 3.1%, preocupado 3.1%, bateria_social 2.8%, empolgado 2.3%, na_bad 1.4%, doente 1.1%, arrependido 0.8%, alto_astral 0.6%, ressaca 0.5%, estressado 0.5%, de_boa 0.3%, em_paz 0.1%, tranquilo 0.0%, coracao_partido 0.0%, cansado 0.0%, esgotado 0.0%, confuso 0.0%, sobrecarga 0.0%
Emoções vistas: 28 de 28. Não vistas: nenhuma | por partida: 13.8
Demissões: 167 | desempregados que conseguiram vaga: 100% | eventos diferentes por partida: 38.6

Conquistas obtidas pelos robôs: 62 de 62. Não vistas: nenhuma

## Limitações conhecidas

- **Quem você conhece nos lugares vira amizade.** O romance continua com a mesma personagem da Praça.
- **Quem controla bem os gastos quase sempre fecha no azul, mesmo no Difícil.** O que muda é a nota e o final.
- **A pontuação média de quem equilibra e de quem só economiza é parecida**, por volta de 830. A diferença aparece na nota S, no final e nas conquistas.
- Os testes usaram Chromium. As larguras de celular foram emuladas, com toque. Firefox, Safari e aparelhos físicos ainda não foram testados.
- O botão Compartilhar só aparece onde o navegador aceita enviar imagens. O envio para um aplicativo de verdade não foi testado.
- Os robôs da simulação não usam tutorial, dicas nem nomes personalizados, que não mudam os números da economia.
- O som não foi avaliado por ouvido humano.
