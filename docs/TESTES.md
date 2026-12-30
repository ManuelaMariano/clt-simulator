# Relatório de testes

Execução de 30/12/2026, versão 3.0.0, com Node.js 22 e Chromium.

| Suíte | Resultado | Como repetir |
| --- | --- | --- |
| Regras do motor | 157 de 157 | `npm test` |
| Navegador, versão modular | 134 de 134 | `npm start` e, em outro terminal, `python3 tests/navegador.py` |
| Navegador, arquivo único | 134 de 134 | `python3 tests/navegador.py file:///caminho/clt-simulator-jogar.html`, sem servidor |
| Simulação econômica | 968 partidas de 30 dias, 0 erros | `npm run simular -- 2` |

## O que foi verificado

- **Relógio:** hora, data e período iguais no painel e no celular, durante o mês inteiro.
- **Emoções:** cada uma liga e desliga no limite certo, tem ícone, frases e caminho de melhora. O que a janela mostra é o que o motor cobra, uma vez só. "Ver atividades" não muda a partida.
- **Convites novos:** custo da prévia igual ao cobrado, choque com trabalho e prova, versão barata, companhia, furo e convite ignorado.
- **Eventos de gasto:** 42 novos, com 3 a 5 opções e pelo menos uma de graça.
- **Fim da partida:** nada avança depois do dia 30, os 15 finais e as 60 conquistas são alcançáveis, e a imagem é gerada no aparelho.
- **Escalas:** folgas certas em todas as escalas, inclusive na virada do mês, e um mês inteiro em cada combinação de escala, turno e modalidade.
- **Dinheiro:** salário, vales, bônus, férias e décimo terceiro entram uma única vez. O extrato fecha com o saldo.
- **Dinheiro infinito:** um ano no automático com cada situação sem chefe, com teto de renda por mês.
- **Carreira:** promoção aceita e recusada, efetivação do estágio, advertências, demissão, desemprego por seis meses e troca de emprego.
- **TrampoJá:** candidatura com espera, entrevista, proposta, negociação e recusa. A entrevista continua de onde parou ao recarregar a página.
- **Tutorial:** os 25 passos em 360, 390, 820, 1366 e 1920 px, com o balão sempre fora do destaque. O estado antes e depois do treino é igual, fora o andamento do tutorial. Pular, voltar, continuar depois de recarregar e refazer.
- **Contas:** avisos de amanhã, hoje e atrasada, saldo insuficiente, nenhuma conta, débito automático e atalho até o boleto certo.
- **Convites:** bloqueado, aceito e recusado, com o custo igual ao da prévia. Recusa não cobra.
- **Vida social:** sem ex, ex com nome próprio, parceria, sem romance e nomes diferentes em duas partidas.
- **Personagem:** oito direções, quadros sem corte, poses, prioridade das expressões, caminhos sem atravessar móveis e ordem de desenho. O resultado vem antes da animação e não se repete. A comemoração do salário não volta ao recarregar.
- **Migração:** 11 partidas criadas pela versão 1, 12 pela versão 2 e as da versão 3 abrem, mantêm dinheiro, atributos, conquistas, relações e eventos pendentes, e seguem até o fim do mês. A cópia do original fica idêntica.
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
- **Só economizar** termina com mais dinheiro, mas com vida social perto de 17 e, em 80% das vezes, no final "Eremita com saldo".
- **Equilibrar** guarda menos e tira mais notas S.

Partidas de 30 dias: 968 | erros: 0 | tempo: 33 s

Cada coluna de dificuldade mostra quantas partidas terminaram no azul.

| Estratégia | Fácil | Normal | Difícil | Caótico | Saldo final | Felicidade | Vida social | Estresse | Lazer | Convites aceitos | Pontos |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| prudente | 100% | 100% | 91% | 100% | R$ 1.442 | 82 | 25 | 8 | R$ 29 | 9.6 de 17.9 | 812 |
| equilibrado | 95% | 100% | 82% | 95% | R$ 913 | 95 | 91 | 6 | R$ 491 | 13.2 de 18.4 | 825 |
| mao de vaca | 100% | 100% | 95% | 100% | R$ 2.382 | 61 | 17 | 25 | R$ 39 | 1.8 de 18.2 | 837 |
| acumulador | 100% | 100% | 95% | 100% | R$ 2.019 | 29 | 6 | 27 | R$ 23 | 1.5 de 18.0 | 746 |
| aceita tudo | 0% | 0% | 0% | 0% | R$ -1.585 | 95 | 94 | 14 | R$ 1.836 | 16.1 de 19.1 | 543 |
| romantico | 100% | 91% | 82% | 91% | R$ 821 | 99 | 97 | 2 | R$ 551 | 15.6 de 18.8 | 825 |
| previdente | 100% | 100% | 100% | 100% | R$ 2.307 | 76 | 17 | 4 | R$ 36 | 1.7 de 18.4 | 831 |
| vitrine | 5% | 0% | 0% | 0% | R$ -1.147 | 98 | 85 | 10 | R$ 359 | 7.9 de 19.0 | 649 |
| encostado | 100% | 100% | 77% | 77% | R$ 1.028 | 91 | 15 | 3 | R$ 197 | 4.0 de 18.3 | 632 |
| festeiro | 5% | 0% | 0% | 0% | R$ -1.729 | 80 | 84 | 5 | R$ 1.821 | 14.8 de 18.4 | 371 |
| aleatorio | 27% | 27% | 0% | 14% | R$ -1.225 | 95 | 92 | 5 | R$ 970 | 9.2 de 19.1 | 487 |

Por situação profissional, com as estratégias prudente, equilibrado e acumulador:

| Vida profissional | Fácil | Normal | Difícil | Caótico | Renda média | Saldo final | Dívida média | Pontos | Estresse |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desempregado | 100% | 100% | 67% | 100% | R$ 1.128 | R$ 874 | R$ 13 | 756 | 11 |
| Estágio 1.400 | 83% | 100% | 83% | 100% | R$ 1.982 | R$ 927 | R$ 59 | 803 | 6 |
| Jovem aprendiz 1.000 | 100% | 100% | 83% | 83% | R$ 1.595 | R$ 702 | R$ 15 | 791 | 6 |
| Freelancer | 100% | 100% | 100% | 100% | R$ 3.715 | R$ 2.321 | R$ 8 | 821 | 17 |
| Autônomo | 100% | 100% | 100% | 100% | R$ 4.158 | R$ 2.193 | R$ 0 | 804 | 12 |
| Empreendedor | 100% | 100% | 83% | 100% | R$ 6.237 | R$ 2.290 | R$ 43 | 797 | 16 |
| CLT 2.000 5x2 | 100% | 100% | 100% | 100% | R$ 2.450 | R$ 1.494 | R$ 0 | 798 | 18 |
| CLT 2.000 6x1 | 100% | 100% | 100% | 100% | R$ 2.419 | R$ 1.392 | R$ 0 | 796 | 28 |
| CLT 2.000 12x36 noturno | 100% | 100% | 100% | 100% | R$ 2.606 | R$ 1.564 | R$ 0 | 791 | 6 |
| CLT 2.000 home office | 100% | 100% | 100% | 100% | R$ 2.447 | R$ 1.325 | R$ 0 | 793 | 18 |
| CLT 2.000 sem benefícios | 100% | 100% | 67% | 100% | R$ 2.491 | R$ 955 | R$ 80 | 786 | 13 |

| Estratégia | Notas | Finais mais comuns |
|---|---|---|
| prudente | S 8%, A 55%, B 35%, C 2%, D 0% | eremita 55%, equilibrio 25%, ceo 11%, adulto 3% |
| equilibrado | S 18%, A 55%, B 26%, C 1%, D 0% | equilibrio 82%, roles 6%, endividado 3%, ceo 2% |
| mao de vaca | S 11%, A 59%, B 25%, C 5%, D 0% | eremita 80%, equilibrio 9%, adulto 6%, ceo 3% |
| acumulador | S 1%, A 32%, B 58%, C 9%, D 0% | eremita 85%, ceo 5%, firma 3%, adulto 2% |
| aceita tudo | S 0%, A 0%, B 16%, C 75%, D 9% | memorias 50%, mae 49%, serasa 1% |
| romantico | S 22%, A 52%, B 26%, C 0%, D 0% | equilibrio 70%, roles 14%, memorias 6%, sobrevivente 5% |
| previdente | S 15%, A 45%, B 38%, C 2%, D 0% | eremita 68%, adulto 10%, firma 8%, equilibrio 7% |
| vitrine | S 0%, A 10%, B 51%, C 39%, D 0% | mae 50%, memorias 22%, endividado 19%, consumista 8% |
| encostado | S 0%, A 10%, B 44%, C 41%, D 5% | eremita 56%, adulto 16%, mae 8%, paz 8% |
| festeiro | S 0%, A 0%, B 1%, C 35%, D 64% | mae 53%, memorias 34%, consumista 6%, serasa 6% |
| aleatorio | S 0%, A 0%, B 13%, C 55%, D 33% | memorias 53%, mae 30%, roles 16%, consumista 1% |

Finais: eremita 302, equilibrio 171, mae 170, memorias 147, roles 34, adulto 33, endividado 28, ceo 28, sobrevivente 15, consumista 13, firma 10, paz 8, serasa 7, romance 2
Emoção principal do dia: solitario 21.5%, desesperado 14.5%, fome 12.3%, realizado 8.6%, apaixonado 7.0%, motivado 6.3%, focado 5.2%, pos_role 4.4%, frustrado 3.3%, preocupado 3.0%, economizou 2.9%, bateria_social 2.9%, empolgado 1.9%, na_bad 1.7%, doente 1.1%, arrependido 0.7%, estressado 0.7%, alto_astral 0.6%, ressaca 0.5%, de_boa 0.3%, em_paz 0.1%, tranquilo 0.1%, coracao_partido 0.1%, cansado 0.0%, esgotado 0.0%
Emoções vistas: 28 de 28. Não vistas: nenhuma | por partida: 13.8
Demissões: 169 | desempregados que conseguiram vaga: 100% | eventos diferentes por partida: 38.3

Conquistas obtidas pelos robôs: 60 de 60. Não vistas: nenhuma

## Limitações conhecidas

- **Quem controla bem os gastos quase sempre fecha no azul, mesmo no Difícil.** O que muda é a nota e o final.
- **A pontuação média de quem equilibra e de quem só economiza é parecida**, por volta de 830. A diferença aparece na nota S, no final e nas conquistas.
- Os testes usaram Chromium. As larguras de celular foram emuladas, com toque. Firefox, Safari e aparelhos físicos ainda não foram testados.
- O botão Compartilhar só aparece onde o navegador aceita enviar imagens. O envio para um aplicativo de verdade não foi testado.
- Os robôs da simulação não usam tutorial, dicas nem nomes personalizados, que não mudam os números da economia.
- O som não foi avaliado por ouvido humano.
