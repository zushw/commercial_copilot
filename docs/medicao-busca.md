# Medição da busca

Gerado por `npm run evaluate`. Modelo: `Xenova/multilingual-e5-small` (versão compacta).
Trechos: 63 por seção, 30 por tamanho fixo.

## Comparação (grupo "escolha", 22 perguntas com resposta)

| Forma | Certo entre os 5 | Certo em primeiro | Posição (MRR) |
|---|---|---|---|
| por seção, busca por sentido | 82% | 50% | 0.61 |
| por seção, busca por palavra | 77% | 36% | 0.52 |
| por seção, busca combinada | 86% | 68% | 0.74 |
| por tamanho fixo, busca por sentido | 86% | 55% | 0.65 |
| por tamanho fixo, busca por palavra | 86% | 41% | 0.61 |
| por tamanho fixo, busca combinada | 86% | 68% | 0.74 |

**Em uso:** por seção, busca combinada. É a melhor posição média da tabela. Quando há empate, fica o corte por seção, que é mais simples e permite citar uma seção só.

## Conferência no grupo guardado ("final", 13 perguntas com resposta)

| Forma | Certo entre os 5 | Certo em primeiro | Posição (MRR) |
|---|---|---|---|
| em uso | 92% | 62% | 0.74 |

## Onde a forma em uso falha (grupo "escolha")

Fora dos 5 primeiros:
- 7: O que acontece se o cliente não paga o boleto?

Entre os 5, mas não em primeiro:
- 2: Posso dar um abatimento para um cliente antigo?
- 5: Cliente que acabou de chegar pode pagar depois?
- 9: O cliente recebeu um saco rasgado, o que faz?
- 13: Consigo mandar uma carga hoje ainda?
- 24: Quanto tempo dura a farinha?
- 29: Qual cliente quer pagar em 45 dias?

## Permissão

Nas 40 perguntas, a busca devolveu 0 trechos de cliente de outra carteira.

## Cuidado ao ler

Com tão poucas perguntas, uma única resposta muda o resultado em vários pontos: diferenças pequenas não provam que uma forma é melhor. As perguntas sem resposta não entram nas contas; a busca sempre devolve alguma coisa, e saber dizer "não sei" é da etapa 6.
