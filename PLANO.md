# Plano de evolução do Commercial Copilot

Situação: **aprovado em 23/12/2026.** Etapa 1 feita ([PR 1](https://github.com/zushw/commercial_copilot/pull/1)); etapa 2 feita ([PR 2](https://github.com/zushw/commercial_copilot/pull/2)); etapa 3 feita ([PR 3](https://github.com/zushw/commercial_copilot/pull/3)); etapa 4 feita em duas partes (NestJS; login e papéis); etapa 5 feita ([medição](docs/medicao-busca.md)).

## O que o projeto passa a ser

Um assistente para o gerente comercial de uma distribuidora fictícia. Ele responde perguntas sobre clientes e pedidos (no banco) e sobre políticas, produtos e anotações de visita (em documentos), cita de onde tirou a resposta e nunca mostra o que é de outro gerente. A qualidade é medida por um conjunto fixo de perguntas.

O projeto começou como um teste técnico e evoluiu a partir dele. O README pode dizer isso.

## Decisões

| Assunto | Decisão | Motivo |
|---|---|---|
| Repositório | Evoluir este | Mostra o antes e o depois, e mantém o endereço fixado no perfil |
| Dados | Distribuidora fictícia, com 20 a 30 documentos curtos em português | Mesmo tema de hoje, sem dado real |
| Banco | PostgreSQL com pgvector | O banco garante a permissão e também guarda os documentos para busca |
| Modelo de IA | Trocável por configuração: Groq, Claude Haiku e um modelo falso para testes | Não depender de um fornecedor |
| Custo | Zero. Localmente e nos testes automáticos, só o que é gratuito | Decisão do Murilo |
| Preparar documentos para busca | Modelo pequeno multilíngue rodando na própria máquina | Grátis, sem limite diário |
| Hospedagem | Nenhuma. Nada na AWS sem ver o custo e aprovar | |
| Tela | Fora do plano. Se houver, em Angular | |

### Como fica o modelo trocável

O resto do sistema conhece uma única operação: "mande estas mensagens e devolva o texto". Os textos enviados ao modelo ficam num só lugar. Cada fornecedor é um arquivo pequeno, escolhido por uma variável de ambiente.

- **Groq** (`openai/gpt-oss-120b`): padrão para rodar na máquina. O modelo atual, `llama-3.3-70b-versatile`, foi desligado em 16/08/2026.
- **Claude Haiku**: o arquivo existe, mas só é testado com respostas simuladas. A API não tem plano gratuito, então ele não será chamado de verdade enquanto não houver crédito. O README deve dizer isso.
- **Falso**: respostas fixas, para os testes automáticos.
- O Gemini sai.

**Limite do Groq a respeitar:** a tabela publicada mostra 10 pedidos por minuto, 100 por dia e 200 mil unidades de texto por dia para esse modelo. Não confirmei se é a coluna do plano gratuito; conferir na sua conta. Por isso a medição espaça as chamadas e reaproveita respostas já obtidas.

## Regras de trabalho

- Antes de cada etapa, eu explico as escolhas e você aprova. Ao fim, cada escolha vira um parágrafo em `docs/decisoes.md`, que você revisa e precisa saber defender.
- Testes com no máximo 2 processos.
- Commits sem linha de atribuição a ferramenta de IA.
- Nada de enviar ao GitHub sem o seu sim.
- O README só descreve o que existe.

## Etapas

### 1. Consertar o que está errado e dizer a verdade

- Corrigir a troca de respostas entre usuários (`InMemoryMessageBroker.ts`, linha 40), com um teste que falha antes da correção.
- Corrigir as conclusões que se perdem (`insight` contra `insights`) no caminho normal e no que vem do cache, e a mensagem de erro que se perde (`InMemoryMessageBroker.ts`, linha 50).
- Atualizar as bibliotecas com falhas conhecidas.
- Testes e checagem de tipos rodando sozinhos no GitHub a cada envio.
- Reescrever os dois READMEs só com o que existe.

**Para mostrar:** o selo verde no README e o teste que reproduz o vazamento.
**O que prova:** que você acha falha em código que já "funcionava".
**Você precisa explicar:** por que duas chamadas usavam o mesmo canal de resposta; por que os oito testes antigos não pegaram (eles trocavam essa peça por uma imitação).

### 2. Rodar com um comando

- PostgreSQL no Docker, com o desenho das tabelas e dados fictícios (inclusive itens e valores dos pedidos, que hoje não existem).
- Modelo trocável, como descrito acima.
- Node na versão de suporte longo.

**Para mostrar:** clonar, rodar `docker compose up` e fazer uma pergunta.
**O que prova:** banco relacional, contêiner e separação entre regra e fornecedor.
**Você precisa explicar:** a arquitetura de portas e adaptadores (o centro não conhece banco nem fornecedor) e o que mudaria para trocar um dos dois.

### 3. Permissão garantida pelo código e pelo banco

- O banco filtra as linhas por gerente (segurança por linha do PostgreSQL).
- A aplicação consulta com um usuário que só lê.
- A consulta escrita pela IA é analisada antes de rodar: um único comando de leitura, só tabelas e funções permitidas, com tempo máximo.
- A consulta não pode trocar quem está perguntando. Isso tem teste próprio.
- Testes de ataque contra um PostgreSQL de verdade, no GitHub.

**Para mostrar:** uma tabela de tentativas maliciosas e o que barrou cada uma.
**O que prova:** segurança em aplicação com IA, que é pergunta comum de entrevista.
**Você precisa explicar:** por que instrução escrita ao modelo não é permissão; o que cada camada barra e o que passaria sem ela.

### 4. NestJS, login e papéis

- Trocar Express por NestJS.
- Login com senha guardada de forma irreversível e credencial assinada com validade (JWT).
- Dois papéis, gerente e administrador, com o que cada um pode fazer escrito e testado.
- Retirar a fila em memória, que imitava um sistema distribuído sem ser um.

**Para mostrar:** login, pergunta, e a recusa de quem não tem acesso.
**O que prova:** NestJS e autenticação real.
**Você precisa explicar:** como a credencial é validada, o que acontece se for roubada, a diferença entre saber quem é e saber o que pode, e por que a fila saiu.

### 5. Busca em documentos, medida desde o começo

- Primeiro, o conjunto de perguntas: cerca de 40, cada uma com o documento certo e a resposta esperada. Inclui perguntas sem resposta nos documentos e perguntas sobre dados de outro gerente.
- Depois, dividir os documentos em trechos, preparar e guardar no PostgreSQL, respeitando a permissão da etapa 3.
- Medir se o trecho certo aparece entre os primeiros resultados. Não usa modelo de IA pago nem limitado, então roda a cada mudança no GitHub e reprova se piorar.

**Para mostrar:** uma tabela comparando formas de dividir e de buscar, com números.
**O que prova:** busca com qualidade medida, a maior lacuna apontada.
**Você precisa explicar:** o que é a representação numérica de um texto, por que o tamanho do trecho importa, o que a medida escolhida conta e quando a busca por sentido perde para a busca por palavra.

### 6. Respostas com fonte

- O assistente escolhe entre banco, documentos ou os dois, responde citando o documento e o trecho, e diz "não sei" quando não há base.
- Medir: resposta correta, citação correta, recusa quando devia recusar, e zero vazamento entre gerentes.
- Roda na sua máquina com o Groq; o resultado fica registrado no repositório.

**Para mostrar:** pergunta, resposta com fonte e o relatório de acertos.
**O que prova:** que você sabe avaliar um sistema com IA, e não só montar.
**Você precisa explicar:** como cada resposta é julgada, onde o julgamento pode errar e o que você fez com as perguntas que falharam.

### 7. Servidor MCP

- As consultas viram ferramentas que um agente pode chamar, com a mesma permissão da etapa 3.
- Ferramentas com perguntas prontas e parâmetros, em vez de texto livre para o banco.

**Para mostrar:** um agente respondendo com os dados através das ferramentas.
**O que prova:** MCP e desenho de ferramentas para agentes.
**Você precisa explicar:** como o servidor sabe quem está pedindo e o que um agente não consegue fazer.

## Injeção: o que a etapa 3 cobre e o que fica para depois

A regra de trabalho: partir do princípio de que o modelo pode ser enganado e garantir a permissão fora dele.

| Risco | Situação | Onde tratar |
|---|---|---|
| Pergunta com ordem escondida ("ignore as regras") faz o modelo escrever uma consulta indevida | Não dá para impedir; a consulta só alcança o que o gerente pode ver | Etapa 3 |
| A consulta tenta gravar, trocar de gerente ou ler tabelas internas | Barrada pela análise da consulta e pelo banco | Etapa 3 |
| O modelo é convencido a responder bobagem, sair do assunto ou inventar desconto | Aberto | Etapas 5 e 6: responder só com base em documento, recusar sem base e medir isso |
| Um documento ou anotação traz uma ordem escondida | Ainda não existe (não há documentos) | Etapa 5: documento malicioso no conjunto de teste |
| Alguém usa a senha fixa do código público e se passa pelo gerente | Feito | Etapa 4: login real |
| Mensagem de erro interna enviada a quem perguntou revela detalhes | Feito | Etapa 4 |
| Pergunta enorme ou muitas perguntas esgotam o limite do modelo | Feito | Etapa 4: tamanho máximo da pergunta e limite de pedidos por usuário |
| Ordem escondida faz a resposta trazer um endereço que envia dados para fora, quando houver tela | Ainda não há tela | Quando houver tela: não renderizar imagem nem link vindo do modelo |

## Paralelismo: onde vale a pena

Intenção do projeto: responder mais rápido fazendo ao mesmo tempo o que não depende um do outro. A fila em memória saiu na etapa 4 porque as três tarefas de então dependiam uma da outra. Paralelismo não precisa de fila: basta disparar as chamadas juntas e esperar todas.

| Onde | O que roda junto | Etapa |
|---|---|---|
| Pergunta que precisa de dados e de documentos ("esse cliente comprou menos; o que a política permite oferecer?") | Consultar o banco e buscar nos documentos | 6 |
| Conclusões e resposta, se a resposta deixar de usar as conclusões | Gerar as duas a partir dos dados. Muda o que a resposta diz, então só com a medição para comparar | 6, a avaliar |
| Preparar vários documentos para a busca | Lotes em paralelo, com limite | 5 |

Para mostrar: tempo de resposta antes e depois, medido. Cuidado: o plano gratuito do Groq limita pedidos por minuto.

## Fora do plano

Hospedagem, tela, fila de mensagens real e rastreamento distribuído. Podem entrar depois, um de cada vez.
