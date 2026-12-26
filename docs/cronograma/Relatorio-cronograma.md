# PlanejaMed | Cronograma semanal

## Objetivo e limites

O estudante que planeja o ENEM precisa localizar a disciplina, o dia e a duração. Antes de iniciar, precisa entender que vê uma referência e encontrar o próximo passo. As pautas atravessavam o espaço entre os blocos, os pequenos ícones concentravam quase toda a cor e o aviso largo separava o título da semana.

1. A visualização permanece uma grade de sete dias com larguras iguais.
2. As rotas, os comandos, o histórico e o planejamento continuam sob responsabilidade do código original.
3. A prévia conserva 30 blocos, com 60 min por disciplina, 40 min de revisão e intervalos de 10 min.
4. Mudam a hierarquia, a posição do aviso em telas largas e o uso da cor dentro das células.
5. Saem as pautas, as molduras individuais e a dobra da coluna atual. O cabeçalho preenchido e a palavra Hoje identificam a data.

## Conceito visual

A semana como uma folha de horários. A repetição de uma disciplina forma um padrão de áreas de cor. O domingo usa hachuras discretas e a lua existente para distinguir descanso de um dia sem registro. Tipografia serifada do projeto no título e Inter ou fonte do sistema no corpo. Cantos de 8 e 12 px e números tabulares.

| Papel | Cor de referência |
|---|---|
| Fundo | #F3F6F6 |
| Superfície | #FFFFFF |
| Texto | #182E30 |
| Texto secundário | #526B6E |
| Ação | #087865 |
| Superfície de descanso | #EEF3F2 |
| Sucesso do sistema | #059669 |
| Alerta do sistema | #B45309 |
| Erro do sistema | #DC2626 |

As tintas das disciplinas ficam em weekColors. O fundo de cada bloco mistura a tinta com a superfície em 17% no tema claro e 24% no escuro. A conclusão mantém a tinta e usa o círculo preenchido com marca de confirmação.

## Inventário e decisões

| Elemento | Antes | Alternativa conservadora | Aplicado |
|---|---|---|---|
| Prescrição semanal do Planejativo | Ponto verde e caixa alta | Diminuir o ponto | Texto secundário espaçado sem marcador |
| Cronograma Semanal | Título separado por linha | Aumentar o título | Título serifado de 40 px integrado à área de início |
| Durações e intervalos | Linha pequena | Aumentar contraste | Texto de 14 px com quebra equilibrada |
| Estudo não iniciado | Aviso de ponta a ponta | Reduzir largura | Ao lado do título em telas amplas, empilhado em telas pequenas |
| Calendário e explicação | Ícone verde e texto estreito | Manter moldura | Ícone neutro e texto com largura flexível |
| Começar estudos | Botão compacto | Aumentar altura | Ação de 44 px, largura total no celular, mesmo destino na visão geral |
| Seg, Ter, Qua, Qui, Sex, Sáb, Dom | Sete caixas pautadas | Remover as pautas | Superfície única e cabeçalhos centralizados |
| Nome da disciplina | Ao lado do ícone | Reforçar o peso | Nome em primeiro plano com ícone à direita |
| Duração e relógio | Texto secundário cinza | Ampliar relógio | Duração em tinta da matéria, algarismos tabulares |
| Revisões | Ícone cinza | Ícone maior | Bloco azul-acinzentado com 40 min |
| Redação | Cinco cartões brancos | Agrupar pelo ícone | Cinco células em coral com Bloco 1 até Bloco 5 e 60 min em cada uma |
| Descanso | Lua sobre linhas | Lua maior | Lua centralizada e hachura diagonal |
| Data atual | Dobra e selo | Manter selo | Cabeçalho em contraste com Hoje |
| Pendente e concluída | Círculo e marca verde | Repetir sinais | Círculo aberto ou preenchido com marca de confirmação |
| Pulada e movida | Tom apagado | Variar a opacidade | Contorno tracejado, texto legível e data de destino quando existente |
| Pausa | Texto em caixa | Centralizar | Área neutra com ícone e acesso a Ver aulas e Recolher |
| Antes do início e Sem registro | Área vazia | Aumentar o texto | Espaço central com calendário e o rótulo original |
| Resumo diário | Linha divisória | Afinar a linha | Contagem, pontos e tempo alinhados pelo espaço |
| Total da semana | Nota sob a grade | Manter nota | Texto secundário maior, minutos tabulares |
| Navegação lateral | Faixa de cor no item ativo | Atenuar a faixa | Fundo e peso da seleção sem faixa na semana |
| Semana, Mensal, Lista e seletor de período | Controles existentes | Reorganizar ações | Posições mantidas para preservar a navegação, foco visível e alvos móveis maiores |
| Reorganização e desfazer | Ações condicionais | Mover para a grade | Mantidas na área de comandos para não alterar a sequência da tarefa |

Os arquivos de captura registram os textos integrais do aviso, botões e blocos. A tabela de dados abaixo segue a ordem vertical de cada dia.

| Dia | Sequência |
|---|---|
| Seg | Matemática, Química, Revisões, História, Biologia |
| Ter | Física, Português, Revisões, Matemática, Filosofia |
| Qua | Geografia, Matemática, Revisões, Biologia, História |
| Qui | Química, Português, Revisões, Física, Sociologia |
| Sex | Matemática, Geografia, Revisões, História, Biologia |
| Sáb | Redação, blocos 1 a 5 |
| Dom | Descanso |

## Sete verificações

1. **Formato e funções.** Mesma quantidade de colunas em cada largura. Nove suítes passaram. No Chromium foram acionados início pelo teclado, acesso ao Mentor, anterior, próxima, hoje, mês, lista, semana, concluir, desfazer, pular, reverter, expandir e recolher pausa e abrir reorganização.
2. **Conteúdo.** O texto da prévia e os textos dos 30 blocos foram comparados em sequência. Nenhuma divergência. Não houve transbordamento horizontal detectado nas larguras testadas, inclusive com Física e Artes e Educação Física.
3. **Cor.** Cores fixas por categoria. Menor contraste calculado em texto da prévia sobre fundos sólidos de 5,08 para 1 no claro e 7,23 para 1 no escuro. A medida usa a base da área hachurada. Não certifica todos os pixels, ícones ou estados interativos.
4. **Novidades.** Nenhum indicador, dado, painel ou ação adicional. O fundo representa a disciplina e a textura identifica o descanso que já existia.
5. **Olhar.** Na comparação visual, a prévia passou de colunas com pautas para uma grade de superfícies coloridas. Avaliação qualitativa.
6. **Varredura.** Foram conferidos Matemática na segunda, Física na terça e Redação no sábado. Os nomes ocupam a primeira linha. Sem medição com usuários.
7. **Uso.** Título, estado e ação estão juntos no topo. O tempo de compreensão de um segundo não foi medido.

## Correções e limites

A primeira revisão corrigiu a altura excessiva no celular, a faixa lateral de seleção e a opacidade das aulas puladas. A segunda descartou um alinhamento por subgrade que causava transbordamento nos dias pausados. Em planos personalizados, títulos com mais linhas podem deslocar a linha seguinte na própria coluna.

A prévia foi conferida em 320, 390, 1024, 1366, 1828 e 1920 px de largura. Capturas pareadas de 26/12/2026 às 10h33min30s, horário de Manaus, com armazenamento isolado. No celular, cada imagem mostra o primeiro trecho visível. A altura do conteúdo passou de 1627 para 1551 px em 390 px de largura e de 655 para 603 px em 1828 px.

Não foram validados nesta rodada Firefox, Safari, uso em aparelhos físicos, todas as falhas e estados assíncronos do provedor, aprovação real por IA ou a combinação completa de estados de um plano personalizado. A versão não acrescenta filtros, legendas ou marcadores. O acesso ao Mentor permanece no menu. Começar estudos continua abrindo a visão geral.
