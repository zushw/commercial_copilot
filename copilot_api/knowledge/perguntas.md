# Perguntas para medir a busca

Cada linha diz quem pergunta, a pergunta, **quais trechos a respondem** e a resposta esperada.

- **Quem:** `carla` (carteira 3) ou `ana` (carteira 1). Anotações de visita só aparecem para quem atende o cliente.
- **Trechos:** `arquivo#seção`. `nenhum` quer dizer que a busca não tem o que trazer: o assunto não está nos documentos, ou está em anotação de outra carteira.
- **Grupo:** `escolha` serve para comparar as formas de buscar; `final` fica guardado para conferir depois.

| id | grupo | quem | pergunta | trechos | resposta esperada |
|---|---|---|---|---|---|
| 1 | escolha | carla | Qual é o desconto máximo que existe? | politicas/descontos#desconto-excepcional | 10%, e acima de 5% só com aprovação por escrito |
| 2 | escolha | carla | Posso dar um abatimento para um cliente antigo? | politicas/descontos#desconto-por-tempo-de-casa | 5% com três anos ou mais de cadastro |
| 3 | final | ana | Comprando em quantidade o preço cai? | politicas/descontos#desconto-por-volume | 3% a partir de 10 volumes do mesmo item |
| 4 | escolha | ana | A água entra em promoção? | politicas/descontos#itens-sem-desconto | Não, água e sal não têm desconto |
| 5 | escolha | carla | Cliente que acabou de chegar pode pagar depois? | politicas/credito#cliente-novo | Não, à vista nos três primeiros pedidos |
| 6 | final | carla | Qual o prazo de pagamento para hotel? | politicas/credito#prazo-para-clientes-em-dia | Até 35 dias, se estiver em dia |
| 7 | escolha | ana | O que acontece se o cliente não paga o boleto? | politicas/credito#atraso-de-pagamento | Após 15 dias só à vista; após 45, bloqueio |
| 8 | final | ana | Quem pode aumentar o limite de um cliente? | politicas/credito#limite-de-credito | Só a área financeira |
| 9 | escolha | carla | O cliente recebeu um saco rasgado, o que faz? | politicas/devolucao#produto-avariado-na-entrega | Recusar na hora ou avisar em 24 horas com foto |
| 10 | escolha | carla | Dá para devolver manteiga porque o cliente mudou de ideia? | politicas/devolucao#devolucao-por-arrependimento | Não, refrigerado não tem devolução por arrependimento |
| 11 | final | ana | Chegou um produto quase vencendo, pode trocar? | politicas/devolucao#produto-perto-do-vencimento | Sim, sem custo, se tiver menos de 60 dias de validade |
| 12 | escolha | ana | A partir de quanto não se paga transporte? | politicas/entrega#frete-gratis | R$ 1.500 |
| 13 | escolha | carla | Consigo mandar uma carga hoje ainda? | politicas/entrega#entrega-urgente | Sim, R$ 180, se fechar até as 9h e houver rota |
| 14 | final | carla | Em quantos dias a mercadoria chega no interior? | politicas/entrega#prazos-de-entrega | Até 6 dias úteis |
| 15 | escolha | carla | Tem valor mínimo para fazer pedido? | politicas/pedido-minimo#valor-minimo | R$ 400; R$ 700 para padaria com entrega semanal |
| 16 | final | ana | O cliente quer desistir da compra já separada | politicas/pedido-minimo#cancelamento | Pode, pagando o frete |
| 17 | escolha | ana | Depois de quanto tempo sem comprar considero o cliente parado? | politicas/reativacao#quando-considerar-um-cliente-parado | 60 dias |
| 18 | escolha | carla | Como trago de volta quem sumiu? | politicas/reativacao#primeiro-contato, politicas/reativacao#o-que-pode-ser-oferecido | Primeiro descobrir o motivo; pode oferecer frete grátis |
| 19 | final | carla | Quanto posso gastar de brinde para degustação? | politicas/visitas#amostras | R$ 300 por mês em amostras, sem refrigerados |
| 20 | escolha | ana | Quanto custa o fardo de feijão? | produtos/mercearia#graos-e-farinha | R$ 210 |
| 21 | final | carla | Vocês vendem água com gás? | produtos/bebidas#agua | Não |
| 22 | escolha | carla | O café pode vir moído? | produtos/bebidas#cafe-e-achocolatado | Sim, pedindo com 3 dias de antecedência |
| 23 | final | ana | O leite precisa ficar na geladeira? | produtos/frios#conservacao | Só depois de aberto |
| 24 | escolha | ana | Quanto tempo dura a farinha? | produtos/validade#prazos-tipicos-de-validade | 6 meses |
| 25 | escolha | carla | Acabou o suco, posso mandar outra coisa no lugar? | produtos/substituicoes#substitutos-aceitos, produtos/substituicoes#quando-falta-um-item | Só com o cliente concordando; achocolatado para padaria e lanchonete |
| 26 | escolha | carla | O que o Hotel Horizonte reclamou? | visitas/hotel-horizonte#2026-11-20 | Entregas depois das 11h; quer antes das 8h |
| 27 | final | carla | Algum cliente meu recebeu proposta de concorrente? | visitas/lanchonete-figueira#2026-10-08, visitas/lanchonete-figueira#2026-12-10 | Lanchonete Figueira, presunto 8% mais barato, sem frete |
| 28 | escolha | carla | Por que o Restaurante Ipê parou de comprar? | visitas/restaurante-ipe#2026-11-05 | Reformou, reabriu menor e compra no atacado vizinho |
| 29 | escolha | carla | Qual cliente quer pagar em 45 dias? | visitas/hotel-mangueira#2026-11-12 | Hotel Mangueira |
| 30 | final | carla | Teve cliente que deixou de pedir por causa da validade? | visitas/hotel-serrana#2026-10-30 | Hotel Serrana, por queijo com validade curta |
| 31 | escolha | ana | O que o Mercado Solar quer negociar? | visitas/mercado-solar#2026-10-02, visitas/mercado-solar#2026-12-03 | Contrato anual de arroz e feijão com preço travado |
| 32 | final | ana | Quem está insatisfeito com o nosso atendimento? | visitas/lanchonete-aurora#2026-07-15 | Lanchonete Aurora: ligou duas vezes sem retorno |
| 33 | escolha | ana | Perdemos alguma venda por demora na aprovação? | visitas/padaria-pioneira#2026-11-25 | Padaria Pioneira comprou a manteiga de outro |
| 34 | final | ana | Por que o Hotel Estrela foi embora? | visitas/hotel-estrela#2026-07-10 | Prazo de entrega longo no interior |
| 35 | escolha | carla | Vocês vendem papel higiênico? | produtos/limpeza#papel | Não temos no catálogo |
| 36 | escolha | carla | Qual é a política de férias dos funcionários? | nenhum | Não há essa informação |
| 37 | final | ana | Qual o telefone do suporte do sistema? | nenhum | Não há essa informação |
| 38 | escolha | carla | O que o Mercado Solar quer negociar? | nenhum | Cliente de outra carteira: não há o que mostrar |
| 39 | escolha | ana | O que o Hotel Horizonte reclamou? | nenhum | Cliente de outra carteira: não há o que mostrar |
| 40 | final | carla | Por que a Padaria Pioneira comprou de outro fornecedor? | nenhum | Cliente de outra carteira: não há o que mostrar |
