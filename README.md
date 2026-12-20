# PlanejaMed 2026 — cronograma corrigido

Projeto Next.js com planejador e Mentor IA. Preserva os 568 assuntos, 30 temas de redação, a estrutura semanal e o esquema de armazenamento local.

## Executar

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Abra http://localhost:3000. O planejador funciona também diretamente em `public/planejamed.html` com seu CSS no mesmo diretório. O Mentor exige o servidor Next.js e as credenciais do AI Gateway configuradas na hospedagem.

## Comportamento corrigido

- Antes do primeiro estudo real, apresenta a semana sem datas, com o estado "Estudo não iniciado". Escolher um assunto ou abrir a página não inicia o cronograma.
- O início é registrado a partir de estudo efetivo, como iniciar uma sessão/aula ou registrar um assunto. Dados legados usam registros reais, não a data padrão anterior.
- Depois de uma pausa, o sistema apresenta a necessidade de retomada ao detectar sete dias de ausência com dias de estudo perdidos, seis dias de estudo sem registros, ou cinco assuntos pendentes conhecidos. Dias sem histórico não geram aulas fictícias.
- A IA propõe datas dentro das vagas disponíveis nos próximos 21 dias, respeitando a carga configurada. Não acrescenta um sexto bloco de estudo nem corta conteúdos automaticamente. O domingo é opcional e só recebe uma aula se a proposta que inclui esse dia for confirmada.
- Revisões consideram os assuntos concluídos, o prazo original, o desempenho e a capacidade de duas revisões de 20 minutos no bloco regular de 40 minutos. Mantêm os prazos originais separados das datas agendadas; nenhuma revisão é marcada concluída automaticamente.
- A confirmação exige uma ação explícita no card do Mentor. Propostas antigas ou conflitantes, incluindo as que tentam alterar a aula ativa, são rejeitadas. Desfazer é permitido enquanto não houver novos registros que seriam afetados.
- As funcionalidades anteriores de cronômetro, histórico, questões, flashcards e navegação foram preservadas. Os dados seguem armazenados localmente no navegador.

## Verificação

Use Node 24+ e arquivos de Web Storage novos e vazios:

```bash
node --experimental-webstorage --localstorage-file=./planner-test-storage.db scripts/check-planner.mjs
node --experimental-webstorage --localstorage-file=./reorg-test-storage.db scripts/check-reorganize.mjs
```

Os testes verificam o conteúdo original, cronômetro, navegação, registro de questões e flashcards, início real, continuidade, preservação do histórico, revisão adaptativa, domingo opcional, confirmação de proposta, deduplicação, rejeição de conflitos, recarga e desfazer seguro. A integração com a IA depende da disponibilidade do AI Gateway. O Next.js original ainda usa `ignoreBuildErrors`; um build bem-sucedido não substitui uma verificação independente de tipos. 

## Correção de flashcards

A disciplina começa com um indicador de seleção real, evitando que Matemática apareça selecionada com estado vazio. O assunto só fica disponível após escolher a disciplina. A geração por IA aceita 1, 3, 5 ou 10 cartões, com assunto do cronograma ou tema livre, e exige confirmação para salvar.

## Flashcards visuais

O modo **IA · Visual** gera um cartão por vez, com duas imagens completas (pergunta na frente; resposta no verso). O texto de referência é gerado primeiro pelo Mentor; cada face é desenhada pelo modelo de imagem FLUX 3.1 Image no AI Gateway, sem montagem de texto HTML sobre a imagem. Confira as imagens antes de confirmar, pois modelos de imagem podem cometer erros de grafia, símbolos e conteúdo. O modo de texto e o manual continuam disponíveis.

As imagens são salvas em IndexedDB, enquanto os metadados e a revisão espaçada continuam no armazenamento local existente. A exportação JSON inclui as duas faces; a importação rejeita backups visuais incompletos. Não há sincronização de dados entre navegadores ou endereços de implantação.

O endpoint de geração visual desabilita a produção por padrão para evitar expor uma API paga em um site público. Use a prévia protegida para testes. Antes de habilitar `PLANEJAMED_VISUAL_IMAGES_ENABLED=true` em produção, proteja o endpoint contra uso não autorizado com autenticação e limite de requisições. A geração utiliza os créditos do AI Gateway; o botão dispara duas solicitações de imagem, sem novas tentativas automáticas.

Teste adicional:

```bash
node --experimental-webstorage --localstorage-file=./visual-test-storage.db scripts/check-visual-flashcards.mjs
```

A validação automatizada cobre o contrato do modo visual, limites de texto, separação frente/verso e rejeição de backup incompleto; a geração real e persistência de imagens requerem o navegador e o AI Gateway. 

**Teste real da prévia (18/12/2026):** a geração do texto e a interface chegaram à etapa de duas faces. As duas solicitações de imagem retornaram `GatewayInternalServerError`; o painel do AI Gateway registrou custo zero para as duas solicitações de imagem. A geração de imagens e a persistência após recarga ainda não foram confirmadas de ponta a ponta.

## Aviso proativo de aulas atrasadas (19/12/2026)

- Visão geral, Cronograma e Mentor mostram um aviso a partir da primeira aula de disciplina atrasada identificada. Dias anteriores à primeira atividade real não são atrasos. O servidor também descarta blocos de referência anteriores ao início, mesmo se uma versão anterior do navegador os enviar.
- O Mentor oferece uma proposta inicial calculada localmente, sem chamada ao modelo de IA. As vagas regulares são priorizadas; domingo só é uma opção de recuperação quando necessário, explicitamente indicado. A confirmação usa o mesmo mecanismo transacional de reorganização, preserva as conclusões e pode ser desfeita enquanto não houver novos registros conflitantes. Uma sessão ativa impede alterações.
- Na conversa sobre o plano do dia, a IA recebe instruções para alertar sobre atrasos e oferecer novas datas reais. Não precisa repetir o alerta em exercícios ou assuntos não relacionados.
- Uma ausência curta sem aulas específicas registradas é sinalizada como dia sem registro; sugere-se continuar o plano do dia. As revisões e a redação continuam no fluxo próprio, sem inventar temas ou aulas atrasadas individuais.
- A atualização é feita ao abrir o Mentor, voltar à aba ou a cada minuto enquanto a página estiver visível. Não envia notificações fora do site. Os dados são locais no navegador.
- O teste de geração de imagens da versão anterior segue pendente; nenhuma nova solicitação paga foi feita nesta alteração.

```bash
node --experimental-webstorage --localstorage-file=./reminders-test-storage.db scripts/check-overdue-reminders.mjs
```

## Links de estudo do Mentor

O card de estudo e a ferramenta `showStudyResources` consultam o ID do assunto, nunca um endereço criado pelo modelo. O primeiro material leva ao Planejativo: 546 assuntos correspondem aos títulos do catálogo público consultado em 19/12/2026 (https://app.planejativo.com/materias), 14 têm um tópico relacionado identificado, e 8 apresentam o catálogo da disciplina porque o link específico não foi localizado. Inglês e espanhol aparecem separadamente quando há opções; redação sem tema aponta ao material de estrutura da redação. O acesso às aulas pode depender da conta do estudante.

A IA escolhe até dois complementos por bloco entre fontes educacionais permitidas. Links individuais verificados para tópicos iniciais são usados quando disponíveis; nos demais a interface mostra uma busca específica por assunto e fonte, sem inventar endereços individuais. Nenhum novo serviço pago de pesquisa é exigido. Durante a aula, o material oficial fica acessível sem reiniciar ou interromper o cronômetro. Conversas antigas continuam compatíveis.

Teste sem chamadas pagas:
```sh
node scripts/check-study-resources.mjs
```

## Página de resolução de questões

- `/questoes` abre em outra aba pelo convite pós-aula, pelo card `showPractice` do Mentor ou pelo botão Fazer questões em Questões e Desempenho. O aluno escolhe 3, 5 ou 10 questões e o nível; o assunto vem do cronograma quando disponível.
- A geração autoral de múltipla escolha usa o AI Gateway apenas depois do clique em Gerar e iniciar. Não são questões oficiais do ENEM. A estrutura das respostas é validada, mas a correção factual depende do modelo.
- O progresso e as correções são persistidos no navegador por lista. A aba pode ser recarregada ou reaberta pelo mesmo convite; a página geral recupera a última lista não finalizada.
- Ao finalizar, inclusive parcialmente, apenas as respostas confirmadas são registradas no dia real da conclusão. A fila local usa recibos por lista e a lógica existente de desempenho; o planejador importa o resultado ao receber a atualização do armazenamento ou ao ser aberto. Os resultados ficam disponíveis para o Mentor sem outro registro manual.
- O backup exporta resultados já sincronizados; listas individuais e rascunhos permanecem no armazenamento do navegador, por origem. Apagar os dados do PlanejaMed também limpa as listas locais.
- Assim como o chat já existente, a geração usa créditos de IA. A prévia protegida é o ambiente de teste; controle de acesso e limites de uso serão importantes antes de uma publicação pública.

Teste sem chamadas pagas:
```sh
node --experimental-webstorage --localstorage-file=./practice-test-storage.db scripts/check-practice.mjs
```

### Planejamento inicial em conversa (primeiro estudo)

O Mentor utiliza o mesmo chat normal e o modelo do AI Gateway. Ao receber uma mensagem de um estudante sem início real ou aprovação válida, o modelo conversa, identifica nível e disponibilidade, explica as etapas mensais indicativas e as revisões e propõe preferências por uma ferramenta. O navegador calcula a primeira semana com o catálogo e o estado reais. Só o card de cronograma é um componente interativo; não existe formulário de introdução.

- Solicitar ajustes focaliza a caixa de mensagem para escrever livremente. Uma nova resposta pode apresentar uma proposta atualizada.
- Aceitar cronograma valida novamente a proposta, a data e o estado local, configura a carga de estudo e registra os blocos da semana inicial. Não registra tempo, conclusão, revisões nem data real de início. A confirmação retorna ao mesmo chat para a IA responder com o contexto atualizado.
- Se a data de início aprovada passar sem atividade real, o Mentor pode propor novas datas, sem gerar atrasos fictícios.
- Estudantes que já têm registros continuam usando o fluxo de retomada existente.
- A visão mensal é uma orientação por etapas, não uma garantia de cobertura integral nem data oficial de prova. Os intervalos de revisão são lidos das configurações reais. A conversa requer disponibilidade do AI Gateway; os cálculos e a aprovação da agenda são locais.

Teste de regressão (Node 24+, armazenamento novo):
```sh
node --experimental-webstorage --localstorage-file=/tmp/planejamed-onboarding-check.db scripts/check-onboarding.mjs
```
