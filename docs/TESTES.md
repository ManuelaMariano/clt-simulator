# Relatório de testes

Execução de 30/12/2026, versão 2.1.1, com Node.js 22 e Chromium.

| Suíte | Resultado | Como repetir |
| --- | --- | --- |
| Regras do motor | 129 de 129 | `npm test` |
| Navegador, versão modular | 121 de 121 | `npm start` e, em outro terminal, `python3 tests/navegador.py` |
| Navegador, arquivo único | 121 de 121 | `python3 tests/navegador.py file:///caminho/clt-simulator-jogar.html`, sem servidor e, em verificação à parte, com a rede desligada |
| Simulação econômica | 1.632 partidas de um mês e 34 de treze, 0 erros | `npm run simular -- 4` |

## O que foi verificado

- **Escalas:** folgas certas em todas as escalas, inclusive na virada do mês, e um mês inteiro em cada combinação de escala, turno e modalidade.
- **Dinheiro:** salário, vales, bônus, férias e décimo terceiro entram uma única vez. O extrato fecha com o saldo.
- **Dinheiro infinito:** um ano no automático com cada situação sem chefe, com teto de renda por mês.
- **Carreira:** promoção aceita e recusada, efetivação do estágio, advertências, demissão, desemprego por seis meses e troca de emprego.
- **TrampoJá:** candidatura com espera, entrevista, proposta, negociação e recusa. A entrevista continua de onde parou ao recarregar a página.
- **Tutorial:** os 20 passos em 360, 390, 820, 1366 e 1920 px, com o balão sempre fora do destaque. O estado antes e depois do treino é igual, fora o andamento do tutorial. Pular, voltar, continuar depois de recarregar e refazer.
- **Contas:** avisos de amanhã, hoje e atrasada, saldo insuficiente, nenhuma conta, débito automático e atalho até o boleto certo.
- **Convites:** bloqueado, aceito e recusado, com o custo igual ao da prévia. Recusa não cobra.
- **Vida social:** sem ex, ex com nome próprio, parceria, sem romance e nomes diferentes em duas partidas.
- **Personagem:** oito direções, quadros sem corte, poses, prioridade das expressões, caminhos sem atravessar móveis e ordem de desenho. O resultado vem antes da animação e não se repete. A comemoração do salário não volta ao recarregar.
- **Migração:** 11 partidas criadas pela versão 1 e 12 pela versão 2 abrem, mantêm dinheiro, atributos, conquistas, relações e eventos pendentes, e seguem até o fim do mês. A cópia do original fica idêntica.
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
| Cenário encolhia no celular | Capturas de antes e depois | Em telas densas ele usa a largura toda |
| Avisos da partida anterior cobriam o menu | Captura de tela | O menu limpa os avisos |

## Balanceamento

Vitória é terminar o mês com tudo pago e sem dever mais do que se tem.

Partidas de um mês: 1.632 | erros: 0 | tempo: 112 s

| Estratégia | Fácil | Normal | Difícil | Caótico | Sobra média | Felicidade | Estresse | Pontos |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| prudente | 100% | 100% | 96% | 99% | R$ 2.161 | 86 | 16 | 783 |
| equilibrado | 100% | 100% | 82% | 91% | R$ 1.431 | 91 | 12 | 720 |
| acumulador | 100% | 100% | 97% | 99% | R$ 2.613 | 56 | 20 | 765 |
| encostado | 100% | 100% | 91% | 91% | R$ 2.233 | 94 | 8 | 642 |
| festeiro | 6% | 7% | 3% | 3% | R$ -1.405 | 79 | 4 | 282 |
| aleatorio | 54% | 32% | 9% | 22% | R$ -655 | 94 | 5 | 404 |

Desafio, por situação profissional, com as estratégias prudente, equilibrado e acumulador:

| Vida profissional | Fácil | Normal | Difícil | Caótico | Renda média | Sobra média | Dívida média | Pontos | Estresse |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desempregado | 100% | 100% | 83% | 92% | R$ 1.096 | R$ 855 | R$ 31 | 730 | 9 |
| Estágio 1.400 | 100% | 100% | 83% | 92% | R$ 2.015 | R$ 1.099 | R$ 25 | 823 | 9 |
| Jovem aprendiz 1.000 | 100% | 100% | 75% | 92% | R$ 1.560 | R$ 731 | R$ 0 | 760 | 8 |
| Freelancer | 100% | 100% | 100% | 100% | R$ 3.829 | R$ 2.439 | R$ 0 | 850 | 16 |
| Autônomo | 100% | 100% | 100% | 100% | R$ 4.338 | R$ 2.453 | R$ 0 | 848 | 12 |
| Empreendedor | 100% | 100% | 83% | 100% | R$ 6.578 | R$ 2.606 | R$ 40 | 854 | 10 |
| CLT 2.000 5x2 | 100% | 100% | 92% | 100% | R$ 2.452 | R$ 1.532 | R$ 0 | 837 | 12 |
| CLT 2.000 6x1 | 100% | 100% | 100% | 100% | R$ 2.309 | R$ 1.489 | R$ 0 | 831 | 21 |
| CLT 2.000 12x36 noturno | 100% | 100% | 92% | 100% | R$ 2.565 | R$ 1.631 | R$ 23 | 817 | 3 |
| CLT 2.000 home office | 100% | 100% | 92% | 92% | R$ 2.477 | R$ 1.400 | R$ 0 | 809 | 16 |
| CLT 2.000 sem benefícios | 100% | 100% | 83% | 75% | R$ 2.547 | R$ 1.129 | R$ 17 | 798 | 14 |

Vida Adulta, primeiro mês, com as estratégias prudente, equilibrado e acumulador:

| Vida profissional | Fácil | Normal | Difícil | Caótico | Renda média | Sobra média | Dívida média | Pontos | Estresse |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| CLT 1.600 6x1 | 100% | 100% | 100% | 100% | R$ 1.984 | R$ 1.260 | R$ 0 | 657 | 16 |
| CLT 2.500 folga alternada | 100% | 100% | 100% | 100% | R$ 3.022 | R$ 1.968 | R$ 0 | 670 | 10 |
| CLT 2.500 vespertino | 100% | 100% | 83% | 100% | R$ 3.086 | R$ 2.042 | R$ 28 | 667 | 19 |
| CLT 4.000 híbrido | 100% | 100% | 92% | 100% | R$ 4.558 | R$ 3.056 | R$ 44 | 650 | 20 |
| CLT 5.000 flexível | 100% | 100% | 100% | 92% | R$ 5.615 | R$ 3.760 | R$ 51 | 659 | 8 |
| CLT 7.000 6x1 | 100% | 100% | 100% | 100% | R$ 7.944 | R$ 5.709 | R$ 0 | 592 | 68 |

Notas do Desafio (planejando, com as três estratégias acima): S 24%, A 38%, B 34%, C 3%, D 0%
Notas do Desafio (sem planejar: encostado, festeiro e aleatório): S 1%, A 5%, B 19%, C 29%, D 46%
Finais: adulto 408, equilibrio 335, mae 211, ceo 201, endividado 200, roles 90, rico 86, serasa 77, sobrevivente 24
Demissões: 612 (encostado 203, festeiro 186) | desempregados que conseguiram vaga: 100%
Maior sobra em um mês: R$ 10.382 | eventos por partida: 36.6

Vida Adulta: 34 partidas de 13 meses. Terminaram no azul: 100%. Promoções por partida: 2.2.

| Vida inicial | Patrimônio após 13 meses (equilibrado / acumulador) | Promoções |
|---|---:|---:|
| Desempregado | R$ 20.699 / R$ 33.145 | 5 / 3 |
| Estágio 1.400 | R$ 49.211 / R$ 61.805 | 2 / 3 |
| Jovem aprendiz 1.000 | R$ 24.685 / R$ 59.827 | 3 / 3 |
| Freelancer | R$ 23.116 / R$ 43.253 | 0 / 0 |
| Autônomo | R$ 26.821 / R$ 47.853 | 0 / 0 |
| Empreendedor | R$ 54.093 / R$ 70.028 | 0 / 0 |
| CLT 2.000 5x2 | R$ 21.419 / R$ 48.799 | 4 / 2 |
| CLT 2.000 6x1 | R$ 45.239 / R$ 110.018 | 1 / 3 |
| CLT 2.000 12x36 noturno | R$ 21.393 / R$ 90.837 | 3 / 4 |
| CLT 2.000 home office | R$ 16.424 / R$ 65.708 | 4 / 2 |
| CLT 2.000 sem benefícios | R$ 51.244 / R$ 91.932 | 2 / 2 |
| CLT 1.600 6x1 | R$ 15.799 / R$ 73.520 | 3 / 3 |
| CLT 2.500 folga alternada | R$ 22.594 / R$ 56.534 | 3 / 4 |
| CLT 2.500 vespertino | R$ 26.901 / R$ 105.675 | 4 / 2 |
| CLT 4.000 híbrido | R$ 59.736 / R$ 93.665 | 1 / 1 |
| CLT 5.000 flexível | R$ 62.268 / R$ 101.039 | 2 / 1 |
| CLT 7.000 6x1 | R$ 89.127 / R$ 129.980 | 3 / 2 |

Conquistas obtidas pelos robôs: 46 de 51. Não vistas: reserva, influencer, casa_nova, parcelou, sonho

## Limitações conhecidas

- **Quem controla bem os gastos vence quase sempre, mesmo no Difícil.** A nota do Desafio separa melhor os resultados do que a vitória.
- **Quem faz só o mínimo no trabalho também fecha o mês no azul.** Tira notas piores e é mais demitido, mas a punição financeira demora mais de um mês.
- Cinco conquistas dependem de ações que os robôs não fazem. Elas foram testadas só pela regra.
- Os testes usaram Chromium. As larguras de celular foram emuladas, com toque. Firefox, Safari e aparelhos físicos ainda não foram testados.
- Os robôs da simulação não usam tutorial, dicas nem nomes personalizados, que não mudam os números da economia.
- O som não foi avaliado por ouvido humano.
