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
| As três tarefas com dados dependem uma da outra, então quase nunca rodam ao mesmo tempo | O desenho permite paralelismo; o fluxo atual é uma fila. Não prometer ganho de velocidade | Sem etapa definida |
| O modelo só vê o começo do resultado: 3.000 caracteres para as conclusões e 1.500 para a resposta | Com muitas linhas, a resposta ignora o resto sem avisar | Etapa 6, quando a resposta passa a ser medida |
| Quando o Groq falhava, o texto de desculpas era guardado no cache e repetido por uma hora | Erro agora sobe e nada é guardado | Etapa 2 |
| Login e permissão são simulados | A regra "só os seus dados" é um pedido ao modelo, não uma garantia | Etapas 3 e 4 |
