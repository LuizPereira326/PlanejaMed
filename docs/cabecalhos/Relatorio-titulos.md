# Títulos dos painéis do PlanejaMed

O pedido anterior trocou os subtítulos e deixou os títulos como estavam. Esta entrega redesenha os títulos e faz a abertura de página ser a mesma em todos os painéis, inclusive na Visão geral.

## Âncora

1. Formato preservado em cada painel: cronograma (grade, calendário, lista), biblioteca (lista), revisões (tabela do protocolo), questões (faixas e gráficos), cronômetro (relógio), fichas de configuração, formulários de anotações e flashcards, relatórios (gráficos).
2. Funções iguais: navegação, filtros, ações do cabeçalho, tema, atalhos e o envio ao Mentor.
3. Textos iguais, palavra por palavra: títulos, descrições, contagens, rótulos, botões e a saudação com a data.
4. Mudou só a abertura: a seção corre sobre uma linha de pauta que vai até a margem direita, o título serifado cresce e fecha com um ponto na cor da marca, e as ações ficam alinhadas à base do bloco de texto (ou na linha seguinte, em telas estreitas).

## Desenho

Conceito: abertura de caderno. A linha de pauta que acompanha o nome da seção é a mesma que já separa as seções internas ("01 PERFIL E METAS", "RITMO DE ESTUDO") e a mesma do cronograma, então cabeçalho e página passam a falar a mesma língua.

- Papéis de cor: fundo #f3f6f6, superfície #fff, texto #182e30, apoio #526b6e, marca #087865 / #055d4e. No escuro: fundo #111b20, superfície #18252a, texto #e8f1f0, apoio #b1c4c6, marca #63d6b7 / #9ae5ce.
- Fontes: Iowan Old Style com Palatino e Georgia na reserva para os títulos; Inter para o corpo.
- Escala: rótulo 11,5 px, descrição 15 px (14 px no celular), título de 34 px a 52 px conforme a largura da janela. O título é o protagonista, com quase quatro vezes o corpo.
- Formas: raio de 8 e 12 px, uma elevação. Sem gradiente, sombra, brilho nem ícone decorativo no cabeçalho.
- Assinatura: o ponto final na cor da marca depois do título e a linha de pauta da seção. O ponto entra por CSS (`content: "." / ""`), então não muda o texto nem é lido por leitores de tela.

| Elemento | Antes | Novo |
|---|---|---|
| Quadrado verde da seção | Marcador com halo à esquerda do rótulo | Removido; o rótulo abre a linha de pauta que segue até a margem |
| Rótulo da seção | 11 px, verde, sobre o título | 11,5 px, verde, na primeira linha do cabeçalho |
| Título | Serifa 40 px fixos, sem sinal no fim | Serifa 34–52 px, entrelinha 1,02, ponto final na cor da marca |
| Descrição | 15 px, largura 68 caracteres | 15 px, entrelinha 1,6, largura 66 caracteres |
| Ações do cabeçalho | Centralizadas ao lado do texto | Alinhadas à base do bloco de texto; linha inteira quando não cabem |
| Saudação da Visão geral | Faixa verde-escura com gradiente, linhas do céu, sol ou lua e texto branco | Mesmo cabeçalho dos demais painéis; a faixa e os enfeites saíram, a saudação e a data ficaram |
| Título do Mentor IA | Inter 34 px, peso 720 | Serifa 30–44 px, peso 640, entrelinha 1,06 |
| Título da página de questões | Inter 29 px, peso 750 | Serifa 30–38 px, peso 640, entrelinha 1,06 |

## O que saiu e o que assumiu o lugar

- Saíram a faixa em gradiente da Visão geral, as linhas do céu, o círculo do sol ou da lua e o quadrado verde da seção. O que eles informavam continua no texto: o período do dia está na saudação e na data da linha de seção; a seção continua nomeada.
- As ações dos painéis agora vivem num contêiner próprio dentro do cabeçalho. Nenhum botão, contagem ou destino mudou.

## Elementos novos

- Linha de pauta da seção: dá forma ao nome da seção que já existia.
- Ponto final na cor da marca: sinal gráfico do título, sem dado novo.
- Nenhuma contagem, legenda, selo, filtro ou comportamento novo.

## Verificação

- Oito verificações do projeto passaram (`check-planner`, `check-history`, `check-onboarding`, `check-practice`, `check-reorganize`, `check-overdue-reminders`, `check-study-resources`, `check-visual-flashcards`) e o teste `focus-classifier.test.cjs`.
- Capturas em Chromium a 1440, 1280, 989, 390 e 320 px, temas claro e escuro. Sem rolagem horizontal em 320 px; o título mede 30 px nessa largura e o bloco do cabeçalho tem 292 px de 320 px úteis.
- Contraste calculado: título #182e30 sobre #f3f6f6 = 13,12:1; descrição #526b6e = 5,24:1; rótulo #055d4e = 7,20:1. No escuro, sobre #111b20: título #e8f1f0 = 15,21:1; descrição #b1c4c6 = 9,64:1; rótulo #9ae5ce = 12,05:1. Linha de pauta e ponto são desenho, não texto.
- Não verificado: leitores de tela, Safari e Firefox; estados com muitos cartões de flashcards devidos e o estudo de flashcards aberto (o cabeçalho é o mesmo componente dos outros painéis).

Capturas pareadas em `docs/cabecalhos/titulos/`: 989 px antes e depois de seis painéis, mais a Visão geral a 1440, 390 e no tema escuro.
