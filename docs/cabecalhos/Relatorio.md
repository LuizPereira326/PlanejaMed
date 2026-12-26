# Cabeçalhos do PlanejaMed

O estudante deve reconhecer a seção, o assunto da página e a ação disponível. Os cabeçalhos variavam na fonte, na posição dos comandos e no espaçamento entre o nome e a explicação. O cronograma foi a referência. A saudação, o relógio, o chat e as configurações conservaram suas composições próprias.

## Escopo

1. As sete páginas preservam suas visualizações e o conteúdo abaixo da abertura.
2. Ações, estados e destinos permanecem os mesmos.
3. Contagens, intervalos, descrições e títulos continuam usando os valores originais.
4. O componente compartilhado apresenta o grupo do menu, o título e a descrição. Em telas estreitas as ações ocupam a linha seguinte.
5. Saíram regras locais de estilo que duplicavam o tratamento dos títulos. Nenhum campo saiu.

## Desenho

Abertura editorial com a mesma família serifada do cronograma. A seção vem do menu e aparece em 12 px, o título em 40 px ou 36 px no celular e a descrição em 14 px. Corpo em Inter ou fonte do sistema. Cantos de 8 e 12 px. Fundo #F3F6F6, superfície #FFFFFF, texto #182E30, apoio #526B6E, ação #087865, sucesso #059669, atenção #B45309 e atraso #DC2626. Os estados das revisões combinam sua tinta com o texto para reforçar o contraste.

| Painel e campos | Antes | Opção simples | Implementado |
|---|---|---|---|
| Biblioteca de Assuntos | Título sem serifa, totais e origem | Ampliar fonte | Conteúdo sobre o título e totais na descrição |
| Redação | Texto contínuo com proposta, treino e notas | Ampliar título | Nome curto em destaque, descrição com quebra natural |
| Flashcards | Título e cadastro livre | Ajustar espaçamento | Ação de estudo junto ao cabeçalho quando há cartões devidos |
| Flashcards — estudo | Contagem e saída | Manter visual isolado | Mesmo cabeçalho e saída com alvo maior |
| Caderno de Anotações | Serifa em escala própria | Aproximar tamanho | Mesma escala, seção e ritmo da Biblioteca |
| Questões e Desempenho | Ações em linha | Aumentar botões | Fazer questões e Registrar com Mentor IA à direita ou empilhados no celular |
| Revisões Espaçadas | Contagens em etiquetas e ação na sequência | Reordenar etiquetas | Hoje, atrasadas, agendadas e concluídas com o comando do Mentor numa área comum |
| Relatórios | Minutos em selo pequeno | Ampliar selo | Tempo estudado em superfície independente, com o mesmo relógio |

## Prova final

1. Formato e funções preservados nas sete páginas. Nove suítes passaram. No Chromium foi testado o acesso ao Mentor por teclado, além de entrar e sair do estudo de flashcards. O endereço de Fazer questões foi conferido.
2. Comparação automática dos títulos, descrições, contagens e controles nos dois estados do código, em 320, 390, 768, 1280, 1440 e 1920 px. Sem diferenças nos textos comparados nem transbordamento horizontal detectado nos novos cabeçalhos.
3. Contraste calculado do título e do apoio contra o fundo de página, respectivamente 13,12 e 5,24 para 1 no claro e 15,21 e 9,64 para 1 no escuro. Não houve auditoria de todos os estados.
4. A linha superior reproduz o grupo de navegação existente. Nenhuma métrica ou função nova.
5. A comparação visual mostra mudança na escala, hierarquia e disposição das ações.
6. Biblioteca, Revisões e Questões seguem o mesmo alinhamento de leitura.
7. A ação principal continua identificada por texto. Não houve teste cronometrado com estudantes.

Capturas pareadas em Chromium, 26/12/2026 às 10h41min40s de Manaus, com os mesmos dados em cada par. Arquivos de 1440 px em tema claro e 390 px em tema escuro. Não foram testadas todas as combinações de dados pessoais, leitores de tela, Safari, Firefox ou uma reorganização real pela IA. O espaço vazio preexistente abaixo do aviso de Revisões permanece fora do escopo dos cabeçalhos.
