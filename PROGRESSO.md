# Progresso do Modo Vida

Atualizado em 01/01/2027. Versão 5.1.0, no branch `modo-vida` para a Manuela testar. No site está a 5.0.0.

## Concluído

| Etapa | O que entrou |
| --- | --- |
| 1. Continuar | três opções no fim do mês, virada sem salário em dobro, save na versão 8 com cópia do original |
| 2. Mundo | traços, consequências, vida dos outros, reputação, boatos, datas, antirrepetição |
| 3. Vida adulta | moradia, financiamento, investimento, acordo, cursos, viagens, sonhos, bichos, empresas de tipos diferentes |
| 4. Telas | Minha Vida, Futuro, Espia, lembretes do dia, comparação de meses, resumo do ano, objetos que mudam |
| 5.1 | lugares e ações direto na tela, só a rotina básica, família, ficha das pessoas, mais aparência, celular sem rolagem longa |
| 5. Testes | regras, dez estilos de jogador por até 5 anos, navegador em seis tamanhos |

## Implementado só em parte

- **Decoração:** muda a cor da parede e do piso, e os objetos comprados aparecem no quarto. Não dá para mover os móveis.
- **Mudar de casa:** muda contas, conforto e textos. O quarto e a sala mudam de cor em cada casa, mas os móveis e o formato são os mesmos.
- **Interação com o cenário:** sete objetos mudam de frase e de atalho. Os dos outros lugares ainda não mudam.
- **Negócio próprio:** tem clientela, custo e meses bons e ruins. Não tem funcionários nem estoque.
- **Mensagens no Espia:** abrem a conversa no ZapZap. Não há chat separado.
- **Conversas:** os tons de resposta existem nas novidades e em parte dos eventos, não em toda conversa.

## Pendente

- Teste em aparelhos físicos, no Firefox e no Safari.

## Decisões técnicas

- O Modo Vida só liga depois da primeira virada. Assim o desafio de 30 dias não muda.
- Tudo é local: textos e regras em JSON e JavaScript, sem serviço externo, sem IA e sem compra.
- Cada assunto tem um módulo pequeno. Só `Game` muda a partida.
- Toda lista do save tem limite, e o save é conferido inteiro ao importar.
- O padrão de vida sobe menos que o salário. Antes, nenhuma casa maior cabia em salário nenhum.

## Problemas conhecidos

- **Depois de três ou quatro anos sobra dinheiro** para quem trabalha e não muda de vida. Os gastos grandes são escolha do jogador.
- **O estresse alto volta como o mesmo evento** a cada 45 dias, com cinco aberturas diferentes.
- **Os eventos se repetem ao longo de anos.** A mediana entre duas aparições é de uns seis meses. A exceção são provas e compromissos.
- O save de uma partida de cinco anos tem cerca de 140 KB.
- Os textos foram conferidos por programa e por amostra. Ninguém leu todos em jogo.

## Testes

Resultados em [docs/TESTES.md](docs/TESTES.md).

## Próximos passos

1. Receber o retorno da Manuela e corrigir.
2. Um desenho para cada casa.
3. Mais respostas por tom nas conversas do dia a dia.
