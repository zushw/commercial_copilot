# Decisões do projeto

Cada escolha em um parágrafo, para eu saber explicar. **Revisar antes de considerar minha.**

## Etapa 1: consertar e dizer a verdade

**As respostas trocavam de dono.** A peça que distribui as tarefas cria um canal para cada resposta. O nome do canal era `reply_${randomUUID}`, sem os parênteses: em vez de um identificador novo, entrava o texto da própria função, igual em todas as chamadas. Todos os pedidos escutavam o mesmo canal, e a primeira resposta que chegava atendia todos, inclusive de outro usuário. A correção é chamar a função.

**Por que os oito testes antigos não pegaram.** Eles testam o caso de uso com a peça de distribuição trocada por uma imitação, então o código com o erro nunca rodava. Os testes novos usam a peça verdadeira: um dispara dois pedidos em que o segundo termina primeiro, e outro percorre o fluxo inteiro, imitando só o que está fora do sistema (modelo, banco, cache). Os quatro testes novos falharam no código antigo antes da correção.

**Campos com nomes diferentes.** Um lado enviava `insight` e o outro lia `insights`; o TypeScript não acusou porque o conteúdo das mensagens está declarado como `any`. O nome agora é `insights` em todos os lugares, inclusive na resposta da API. Tipar as mensagens resolveria a causa; a etapa 4 retira essa peça.

**Bibliotecas.** Atualizei só dentro das versões que o projeto já aceitava (`npm audit fix`). Não sobrou alerta nas que vão para o ar. Sobram alertas baixos e moderados nas ferramentas de teste, que só sairiam com troca de versão principal.

**Testes automáticos.** A cada envio para o ramo principal e a cada pedido de mudança, o GitHub instala exatamente o que está travado (`npm ci`), confere os tipos e roda os testes, com no máximo 2 processos.

**README.** Removi o que não existia (rastreamento, RDS, controle de acesso por papéis, pastas) e listei as limitações com a etapa que resolve cada uma. Os desenhos continuam, identificados como o projeto pretendido no começo.

## Ficou para depois

- A ordem das dependências só é respeitada se o modelo listar cada tarefa depois daquela de que ela depende.
- O usuário "administrador" não funciona de fato: a consulta é filtrada como se `ADMIN` fosse um código de gerente (etapa 4).
- A mensagem de erro interna é enviada a quem fez a pergunta (etapa 4).

## Pontos fracos conhecidos

Anotados em 23/12/2026. Um entrevistador pode achar qualquer um deles.

| Ponto fraco | O que dizer hoje | Quando resolve |
|---|---|---|
| As três tarefas com dados dependem uma da outra, então quase nunca rodam ao mesmo tempo | Os passos são chamadas em sequência, porque cada um depende do anterior | Etapa 4: a fila que sugeria paralelismo saiu |
| O modelo só vê o começo do resultado: 3.000 caracteres para as conclusões e 1.500 para a resposta | Com muitas linhas, a resposta ignora o resto sem avisar | Etapa 6, quando a resposta passa a ser medida |
| Quando o Groq falhava, o texto de desculpas era guardado no cache e repetido por uma hora | Erro agora sobe e nada é guardado | Etapa 2 |
| Sem documentos, a resposta a pedido de conselho vem do conhecimento geral do modelo, que sugere descontos que nenhuma política permite | Ainda não há de onde tirar as regras da empresa | Etapas 5 e 6 |
| Login simulado por senhas fixas | Resolvido: login com senha e credencial assinada | Etapa 4 |
| Quando o modelo recusa um pedido, o usuário vê um erro de "violação de segurança" | O usuário agora recebe "este pedido não pode ser respondido" | Etapa 4 |
| A lista de funções permitidas pode recusar uma pergunta legítima | Prefiro recusar a mais; a lista aumenta quando acontecer | Etapa 6, com a medição |

## Etapa 2: rodar com um comando

**PostgreSQL com SQL escrito à mão.** A permissão da etapa 3 é feita de regras do próprio banco, escritas em SQL, e a consulta do modelo também é SQL. Uma biblioteca que gera SQL (Prisma, TypeORM) esconderia justamente o que preciso explicar. O custo é escrever e manter o desenho das tabelas à mão.

**De quem é cada cliente.** Cada cliente tem um gerente. Antes a posse era deduzida pelos pedidos, e um cliente sem pedido não era de ninguém.

**Um usuário de banco só de leitura.** A API executa a consulta do modelo com um usuário que não pode gravar e tem tempo máximo de 5 segundos. Também passou a ser recusado mais de um comando por consulta. Ele ainda enxerga os dados de todos os gerentes: isso é a etapa 3.

**Dados gerados por programa.** O gerador usa uma semente fixa, então o resultado é sempre o mesmo e dá para conferir respostas. Os clientes com número menor pedem mais, para "meus melhores clientes" ter uma resposta com sentido. Todos os nomes são inventados.

**Uma operação por fornecedor de modelo.** O fornecedor só recebe mensagens e devolve texto. Os textos enviados ao modelo ficam num só arquivo. As instruções e a pergunta vão em mensagens separadas, o que ajuda o modelo a distinguir ordem de conteúdo, mas não é proteção.

**Três fornecedores.** Groq é o padrão por ser gratuito. Claude está escrito e testado só com respostas simuladas, porque a API é paga; a temperatura não é enviada porque os modelos atuais recusam. O falso devolve respostas fixas e permite rodar e testar sem chave.

**Falha não vira resposta.** Antes, quando o modelo falhava, um texto de desculpas era tratado como resposta e guardado no cache. Agora o erro sobe e nada é guardado. O custo: uma falha só nas conclusões também derruba a pergunta inteira.

**Plano inválido.** Se o modelo pedir um executor que não existe, o pedido ficaria esperando para sempre. O plano é conferido e, se for inválido, usa-se o padrão (consultar e responder).

## Etapa 3: permissão garantida pelo código e pelo banco

**O princípio.** O modelo escreve a consulta e pode ser enganado pela pergunta. Então a permissão não pode depender dele. A instrução de filtrar pelo gerente continua no texto, só para a resposta sair certa.

**Regra por linha no PostgreSQL.** Cada tabela tem uma regra que mostra só as linhas do gerente que está perguntando; pedidos e itens seguem o cliente. Vale para qualquer consulta. Se ninguém for identificado, não aparece nada.

**Como o banco sabe quem pergunta.** A aplicação abre uma transação, informa o gerente com `SET LOCAL`, roda a consulta e desfaz a transação. A informação morre ali, e por isso não passa para o próximo usuário que pegar a mesma conexão. Há um teste com 30 consultas misturadas. O `SET` não aceita parâmetro, então o número do gerente é conferido antes de entrar no texto.

**Duas barreiras.** A regra por linha confia na informação de quem pergunta, e um `SELECT` poderia trocá-la chamando `set_config`. Primeira barreira: a consulta é lida pelo analisador do próprio PostgreSQL e precisa ser um único `SELECT`, só com tabelas e funções da lista. Segunda: o usuário de leitura não tem permissão para chamar `set_config`. Cada uma tem teste sem a outra.

**Administrador.** Uma regra própria deixa ver tudo.

**Dizer de quem são os dados.** No teste com o modelo de verdade, a pergunta "quantos pedidos a empresa inteira fez?" foi respondida com o total do gerente, como se fosse da empresa. Nada vazou, mas a resposta era falsa. O texto que pede a resposta agora diz que os dados são só da carteira de quem pergunta. Lição: permissão certa não garante resposta certa.

**O que os testes não provam.** Que não existe falha. Provam que as tentativas que eu pensei são barradas, e por qual barreira.

## Etapa 4, primeira parte: NestJS e fim da fila

**NestJS só do lado de fora.** Os controladores, a verificação de acesso e a montagem das peças são NestJS. O caso de uso e o assistente não têm nenhum decorador do framework: eu os construo numa fábrica. Trocar de framework não mexeria neles. Como interfaces não existem quando o programa roda, cada porta tem um identificador próprio para o NestJS saber o que entregar.

**Versão 11 do NestJS.** A 12 passou a usar o outro formato de módulos do Node, e adotá-la pediria migrar o projeto e a ferramenta de testes junto. A 11 é a linha anterior, ainda publicada.

**Sem a fila.** A fila em memória imitava um sistema distribuído sem ser um: nada rodava em outro lugar e nada sobrevivia a uma queda. Foi nela o vazamento da etapa 1. Agora o caso de uso chama cada passo. Se um dia houver fila de verdade, ela entra com um motivo (volume, repetição em caso de falha).

**O plano do modelo ficou menor.** Antes o modelo devolvia uma lista de tarefas com dependências, que na prática só tinha três formatos. Agora responde duas perguntas de sim ou não: precisa de dados? precisa de análise? Há menos como errar.

**Testes pela porta da frente.** Há testes que sobem a aplicação inteira e fazem pedidos HTTP, trocando só modelo, banco e cache, inclusive dois pedidos simultâneos que terminam fora de ordem.

## Etapa 4, segunda parte: login e papéis

**Senhas com Argon2id.** O banco guarda só o resultado de uma conta lenta de propósito, com um valor aleatório por senha. Quem roubar a tabela precisa testar senha por senha, pagando o custo de cada tentativa. É a primeira recomendação da OWASP, a referência de segurança para aplicações.

**Usuários fora do alcance da IA.** A tabela de usuários só é lida por um terceiro usuário de banco, que a aplicação usa para login. O usuário que roda a consulta do modelo não tem acesso, e a análise da consulta também recusa a tabela.

**Credencial assinada (JWT) de 15 minutos.** Leva o usuário, o papel e a carteira, com uma assinatura que a API confere sem consultar o banco. O conteúdo é legível por qualquer um, mas não pode ser alterado. Só o algoritmo que usamos é aceito. Há testes para assinatura errada, vencida, sem assinatura e conteúdo trocado. **Se for roubada, vale até vencer**: não há como cancelar. Cancelar exigiria consultar uma lista a cada pedido ou ter renovação com revogação.

**Quem é e o que pode são coisas separadas.** Uma verificação diz quem está pedindo (401 se não souber); outra diz se pode (403 se não puder). Só o administrador cria usuários.

**Login não revela quem tem conta.** E-mail desconhecido e senha errada dão a mesma resposta e gastam o mesmo tempo.

**Limites.** 5 tentativas de login por minuto por endereço e 10 perguntas por minuto por usuário; pergunta de até 500 caracteres. A contagem fica na memória: com várias cópias da aplicação, cada uma contaria a sua.

**Erros sem detalhe.** Quem pergunta recebe uma frase genérica; o detalhe fica no registro do servidor.

**Contas de exemplo com senha pública.** Existem só no banco local, para quem clonar conseguir testar. O segredo que assina as credenciais também tem um valor público no `docker compose`, pelo mesmo motivo. Os dois precisam ser trocados fora da máquina local.

## Etapa 5, primeira parte: documentos e perguntas

**Documentos inventados, mas coerentes com o banco.** Políticas, fichas de produto e anotações de visita, com os mesmos clientes e preços dos dados. As anotações falam de clientes de duas carteiras, para a permissão ter o que proteger. Há assuntos parecidos de propósito (várias reclamações, vários descontos), para a busca não acertar de graça.

**O gabarito aponta a seção, não o trecho.** Assim a mesma pergunta serve para comparar formas diferentes de cortar os documentos.

**Perguntas sem resposta.** Algumas tratam de assunto que não existe, outras de cliente de outra carteira. Medem se a busca evita mostrar o que não deve.

**Dois grupos.** Um para escolher a forma de buscar e de cortar, outro guardado para conferir no fim, para não me enganar com um número ajustado às próprias perguntas.

## Etapa 5, segunda parte: a busca

**O modelo.** `multilingual-e5-small`, na versão compacta, rodando no próprio programa. Ele pede um prefixo diferente para pergunta e para trecho. Não comparei com outro modelo: é o próximo experimento possível.

**Três buscas.** Por sentido (distância entre os vetores, no pgvector), por palavra (busca textual do PostgreSQL em português, aceitando qualquer palavra da pergunta) e a combinada, que junta as duas listas pela posição de cada trecho nelas (*reciprocal rank fusion*), sem precisar comparar notas de escalas diferentes.

**O resultado.** A combinada colocou o trecho certo em primeiro bem mais vezes que as outras no grupo de escolha (68%, contra 50% só por sentido no corte por seção). Os dois cortes empataram na combinada; fiquei com o corte por seção, por ser mais simples e citar uma seção só. São 22 perguntas: cada uma vale quase 5 pontos.

**Por que a busca por palavra é fraca aqui.** Hipótese, não testada: a nota do PostgreSQL não dá mais peso a palavra rara, e "cliente" aparece em quase todo documento. Um algoritmo que pesa a raridade (BM25) ou ignorar essa palavra são os candidatos a experimentar.

**Permissão.** A tabela de trechos tem a mesma regra por linha: anotação de visita segue o cliente. O teste confere pelos dados de exemplo, e não pelo que o próprio banco diz.

**Teste que segura a qualidade.** Roda a cada mudança no GitHub, sem modelo pago, e reprova se cair abaixo de um piso pouco menor que o medido.

**O que ainda não está ligado.** A API não usa a busca, e subir o projeto não prepara os documentos. Isso entra na etapa 6. Por enquanto o modelo é uma dependência só de desenvolvimento; quando a API precisar dele, a imagem Docker terá de mudar de base, porque a atual (Alpine) não roda essa biblioteca.

## Etapa 5: tentativas de melhorar que não entraram

**Palavra rara com mais peso.** Cada palavra da pergunta passou a valer conforme aparece em menos trechos. Sozinha, a busca por palavra melhorou (certo em primeiro em 12 de 22, contra 8, no corte por seção). Combinada com a busca por sentido, quase não mudou nada. Não entrou.

**Modelo maior (`multilingual-e5-base`, 279 MB contra 118).** Com corte por tamanho fixo, no grupo de escolha: certo entre os 5 em 21 de 22 (antes 19) e em primeiro em 16 (antes 15). No grupo guardado: 11 de 13 entre os 5 (antes 12) e 8 em primeiro (igual). Somando as 35, uma pergunta a mais em cada medida. O ganho do grupo de escolha não se repetiu, então não vale o dobro de tamanho.

**O que isso ensina.** Entre várias combinações, alguma parece melhor por acaso nas perguntas usadas para escolher. Por isso o grupo guardado. Ele já foi consultado duas vezes e perde força a cada consulta: a próxima comparação precisa de perguntas novas.

**Um detalhe a observar.** Os trechos de tamanho fixo têm em média o dobro de texto dos trechos por seção (321 contra 157 caracteres). Cinco deles levam mais texto ao modelo, o que favorece esse corte na conta "entre os 5".

## Etapa 6, primeira parte: responder com fonte

**Duas fontes.** O modelo decide se a pergunta precisa do banco, dos documentos ou dos dois. Quando são os dois, são consultados ao mesmo tempo, porque um não depende do outro. O ganho de tempo ainda não foi medido.

**Só com base no que recebeu.** O modelo é instruído a responder apenas com os dados e os trechos e, se não bastarem, dizer que não sabe. Antes ele dava conselho geral com o que sabia; isso deixou de acontecer. A instrução não é garantia: a medição vem na segunda parte.

**Sem corte de nota, por enquanto.** Não há um valor recomendado que sirva para qualquer caso: a documentação do modelo diz que as notas ficam entre 0,7 e 1 e que o que importa é a ordem. Cada fonte já vem com a nota. Depois de analisar muitos casos, escolhemos um mínimo abaixo do qual o modelo nem é chamado. Isso poupa a chamada da resposta; a chamada que decide as fontes continua.

**Citação conferida pelo programa.** O modelo cita por número, e o programa traduz para documento e seção. Um número que não foi entregue é apagado. Isso impede fonte inventada, mas não impede que o modelo cite um trecho que não sustenta a frase.

**Indexação separada.** Um serviço próprio prepara os documentos e termina antes de a API subir. Só ele pode gravar na tabela de trechos; a API continua só lendo.

**Imagem maior.** A biblioteca do modelo não roda em Alpine, então a imagem passou para Debian e ficou com cerca de 1,6 GB, a maior parte em bibliotecas. Reduzir isso é uma tarefa em aberto.

**Dez trechos, não cinco.** Com 5, o trecho certo chegava ao modelo em 31 das 35 perguntas; com 8 ou 10, em 33; com 15, em 34, quase dobrando o texto em relação a 8. O mercado varia: a Amazon manda 5 por padrão, a OpenAI devolve 10, e a Anthropic mediu 20 como o melhor em bases maiores que esta. Fiquei com 10, cerca de 1.600 caracteres por pergunta, o dobro de antes. A pergunta do abatimento para cliente antigo passou a ser respondida.

**Aviso de carteira escrito pelo programa.** Quando um gerente pergunta pela empresa ou por outro gerente, a instrução ao modelo para avisar que só vê a própria carteira falhou no teste (ele disse que "a empresa recebeu 191 pedidos"). Agora o modelo só classifica a pergunta, e o programa escreve o aviso. No teste, o aviso apareceu em 3 das 4 perguntas de fora da carteira que foram respondidas, e em nenhuma das 3 normais. Faltou em "clientes do gerente 3"; ajustei a instrução para citar gerente por nome ou número, e essa passou a ser classificada certo. O limite diário do Groq acabou antes de eu testar se o ajuste criou avisos indevidos.

**Visto no teste e ainda sem solução.** A consulta escrita pelo modelo muda de uma vez para outra: a contagem de pedidos da mesma carteira veio 191 e depois 201, e uma consulta falhou por usar uma coluna que não existe. A medição das respostas precisa cobrir isso.

O limite gratuito do Groq para este modelo é de 100 pedidos por dia, confirmado pela própria mensagem de erro. Cada pergunta usa de 2 a 4.

**Marca de alcance, no sentido inverso.** Em vez de tentar reconhecer a pergunta geral (e esquecer o aviso quando o modelo errava), toda resposta de gerente que use pedidos ou anotações de visita termina com "Alcance: apenas a sua carteira.", a não ser que a pergunta fale claramente do trabalho da própria pessoa ("meus clientes"). Se o modelo errar agora, o erro é uma marca a mais, e não uma a menos. Não testado com modelo de verdade.

**Modelos de reserva.** O programa tenta o `gpt-oss-120b`, depois o `qwen3.8-27b` e depois o `gpt-oss-20b`, cada um com sua cota diária. Só troca quando o modelo está indisponível (limite, erro do servidor ou falta de conexão), nunca pelo que respondeu. A resposta registra quais modelos a escreveram. Para medir, define-se um só em `GROQ_MODEL`. Os dois de reserva foram pouco testados: só na classificação da pergunta.

**Reordenador: medido e descartado.** Um segundo modelo (`cross-encoder/mmarco-mMiniLMv2-L12-H384-v1`, 119 MB) reordenava os 20 primeiros trechos, para mandar só 5. Nas 35 perguntas: certo entre os 5 em 32 (sem ele, 31; mandando 10, 33) e em primeiro em 20 (sem ele, 23). Custou mais 0,46 s por pergunta na mediana (0,95 s no pior caso em 20) e cerca de 250 MB de memória. Mandar 10 trechos é melhor e não custa tempo na busca. Os tempos foram medidos num computador com outros trabalhos rodando.

**Teste com o sistema rodando.** Com a cota do modelo principal esgotada, o programa passou para o `qwen` e, quando este atingiu o limite por minuto, para o `gpt-oss-20b`. A marca de alcance apareceu onde devia e não apareceu onde não devia, em 6 perguntas. As consultas ao banco escritas pelos dois modelos de reserva funcionaram (3 de cada).

