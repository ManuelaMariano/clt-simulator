# Relatório de testes

Execução de 29/12/2026, versão 2.0.0, com Node.js 22 e Chromium.

| Suíte | Resultado | Como repetir |
| --- | --- | --- |
| Regras do motor | 80 de 80 | `npm test` |
| Navegador, versão modular | 74 de 74 | `npm start` e, em outro terminal, `python3 tests/navegador.py` |
| Navegador, arquivo único | 74 de 74 | `python3 tests/navegador.py http://127.0.0.1:8000/clt-simulator-jogar.html` |
| Simulação econômica | 1.440 partidas de um mês e 30 de treze, 0 erros | `npm run simular -- 4` |

## O que foi verificado

- **Escalas:** folgas certas em todas as escalas, inclusive na virada do mês, e um mês inteiro em cada combinação de escala, turno e modalidade.
- **Dinheiro:** salário, vales, bônus, férias e décimo terceiro entram uma única vez. O extrato fecha com o saldo.
- **Dinheiro infinito:** um ano no automático com cada situação sem chefe, com teto de renda por mês.
- **Carreira:** promoção aceita e recusada, efetivação do estágio, advertências, demissão, desemprego por seis meses e troca de emprego.
- **TrampoJá:** candidatura com espera, entrevista, proposta, negociação e recusa. A entrevista continua de onde parou ao recarregar a página.
- **Migração:** 11 partidas criadas pela versão 1 abrem, mantêm dinheiro, atributos, conquistas, relações e eventos pendentes, e seguem até o fim do mês. A cópia do original fica idêntica.
- **Regras antigas:** prévia igual ao efeito, eventos com saída sem dinheiro, seed reproduzível e saves validados.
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
| Avisos da partida anterior cobriam o menu | Captura de tela | O menu limpa os avisos |

## Balanceamento

Vitória é terminar o mês com tudo pago e sem dever mais do que se tem.

Partidas de um mês: 1440 | erros: 0 | tempo: 80 s

| Estratégia | Fácil | Normal | Difícil | Caótico | Sobra média | Felicidade | Estresse | Pontos |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| prudente | 100% | 98% | 97% | 100% | R$ 2.341 | 86 | 15 | 840 |
| equilibrado | 100% | 98% | 87% | 90% | R$ 1.598 | 90 | 13 | 795 |
| acumulador | 100% | 100% | 100% | 98% | R$ 2.821 | 58 | 20 | 820 |
| encostado | 100% | 100% | 90% | 93% | R$ 2.416 | 94 | 9 | 696 |
| festeiro | 8% | 5% | 3% | 2% | R$ -1.461 | 80 | 4 | 333 |
| aleatorio | 60% | 37% | 17% | 22% | R$ -611 | 95 | 4 | 448 |

Por vida profissional, com as estratégias prudente, equilibrado e acumulador:

| Vida profissional | Fácil | Normal | Difícil | Caótico | Renda média | Sobra média | Pontos | Estresse |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Desempregado | 100% | 83% | 75% | 92% | R$ 1.117 | R$ 846 | 735 | 9 |
| Estágio | 100% | 100% | 83% | 92% | R$ 1.999 | R$ 1.073 | 824 | 8 |
| Jovem aprendiz | 100% | 100% | 75% | 75% | R$ 1.520 | R$ 710 | 769 | 8 |
| Freelancer | 100% | 100% | 100% | 100% | R$ 3.832 | R$ 2.460 | 853 | 17 |
| Autônomo | 100% | 100% | 100% | 100% | R$ 4.353 | R$ 2.487 | 861 | 12 |
| Empreendedor | 100% | 100% | 92% | 100% | R$ 6.606 | R$ 2.645 | 848 | 10 |
| CLT 1.600 6x1 | 100% | 100% | 100% | 100% | R$ 2.007 | R$ 1.277 | 813 | 21 |
| CLT 2.000 5x2 | 100% | 100% | 100% | 100% | R$ 2.483 | R$ 1.563 | 845 | 12 |
| CLT 2.500 folga alternada | 100% | 100% | 100% | 100% | R$ 3.004 | R$ 1.966 | 854 | 7 |
| CLT 2.500 12x36 noturno | 100% | 100% | 100% | 92% | R$ 3.008 | R$ 1.903 | 816 | 5 |
| CLT 2.500 vespertino | 100% | 100% | 92% | 100% | R$ 3.110 | R$ 2.046 | 809 | 17 |
| CLT 3.000 home office | 100% | 100% | 100% | 100% | R$ 3.589 | R$ 2.113 | 836 | 19 |
| CLT 4.000 híbrido | 100% | 100% | 100% | 100% | R$ 4.612 | R$ 3.143 | 833 | 19 |
| CLT 5.000 flexível | 100% | 100% | 100% | 92% | R$ 5.604 | R$ 3.790 | 847 | 9 |
| CLT 7.000 6x1 | 100% | 100% | 100% | 100% | R$ 7.966 | R$ 5.784 | 728 | 70 |

Notas: S 13%, A 23%, B 26%, C 17%, D 21%
Finais: adulto 358, equilibrio 289, mae 198, ceo 197, endividado 173, roles 87, rico 68, serasa 46, sobrevivente 24
Demissões: 529 (encostado 177, festeiro 161) | desempregados que conseguiram vaga: 100%
Maior sobra em um mês: R$ 10.228 | eventos por partida: 36.7

Vida Adulta: 30 partidas de 13 meses. Terminaram no azul: 100%. Promoções por partida: 2.0.

| Vida inicial | Patrimônio após 13 meses (equilibrado / acumulador) | Promoções |
|---|---:|---:|
| Desempregado | R$ 41.184 / R$ 81.305 | 3 / 3 |
| Estágio | R$ 36.547 / R$ 89.086 | 3 / 3 |
| Jovem aprendiz | R$ 11.560 / R$ 69.511 | 5 / 4 |
| Freelancer | R$ 24.032 / R$ 45.061 | 0 / 0 |
| Autônomo | R$ 27.339 / R$ 49.021 | 0 / 0 |
| Empreendedor | R$ 51.443 / R$ 65.992 | 0 / 0 |
| CLT 1.600 6x1 | R$ 15.699 / R$ 63.883 | 2 / 3 |
| CLT 2.000 5x2 | R$ 18.746 / R$ 63.867 | 4 / 3 |
| CLT 2.500 folga alternada | R$ 34.973 / R$ 92.548 | 3 / 3 |
| CLT 2.500 12x36 noturno | R$ 47.760 / R$ 74.930 | 2 / 0 |
| CLT 2.500 vespertino | R$ 67.375 / R$ 85.324 | 1 / 2 |
| CLT 3.000 home office | R$ 58.286 / R$ 103.145 | 2 / 4 |
| CLT 4.000 híbrido | R$ 50.409 / R$ 93.648 | 1 / 3 |
| CLT 5.000 flexível | R$ 38.929 / R$ 83.774 | 1 / 1 |
| CLT 7.000 6x1 | R$ 71.203 / R$ 129.122 | 1 / 2 |

Conquistas obtidas pelos robôs: 46 de 51. Não vistas: reserva, influencer, casa_nova, parcelou, sonho

## Limitações conhecidas

- **Quem controla bem os gastos vence quase sempre, mesmo no Difícil.** A nota do Desafio separa melhor os resultados do que a vitória.
- **Quem faz só o mínimo no trabalho também fecha o mês no azul.** Tira notas piores e é mais demitido, mas a punição financeira demora mais de um mês.
- Cinco conquistas dependem de ações que os robôs não fazem. Elas foram testadas só pela regra.
- Os testes usaram Chromium. Firefox, Safari e aparelhos físicos ainda não foram testados.
- O som não foi avaliado por ouvido humano.
