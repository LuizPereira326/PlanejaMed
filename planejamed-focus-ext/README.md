# PlanejaMed — Acompanhamento de foco (extensão do Firefox)

Extensão que acompanha **apenas durante aulas autorizadas** quais abas você
usa, para que o Mentor IA do PlanejaMed entenda seu contexto de estudo e
possa ajudar com foco — sem pausar o cronômetro quando você estuda em
outras abas.

## O que ela faz

- Classifica o endereço e o título na própria extensão durante a aula, apenas na janela de estudo. O site recebe categorias, confiança, horários e mudanças de aba. Nenhum endereço ou título é enviado.
- Uma pesquisa ou um vídeo de assunto incerto não gera acusação de distração. A análise depende de palavras e sinais da página e pode errar.
- A permissão de IA é separada. Somente a categoria e os minutos aproximados são enviados ao modelo para redigir uma pergunta. Isso usa créditos.
- O selo ON indica acompanhamento. O botão no popup interrompe o acompanhamento sem encerrar a aula.

## O que ela NÃO faz

- Não faz controle remoto do navegador.
- Nenhuma coleta fora das sessões autorizadas; sem histórico de navegação
  armazenado (eventos existem só em memória e são apagados no fim da aula).
- Sem captura de credenciais, leitura de mensagens privadas, teclado ou tela.

## Instalação (temporária, para testes)

1. Abra o Firefox e acesse `about:debugging#/runtime/this-firefox`.
2. Clique em **"Load Temporary Add-on…"** ("Carregar extensão temporária").
3. Selecione o arquivo `manifest.json` desta pasta.
4. Abra o PlanejaMed e comece uma aula pelo Mentor IA.

> Extensões temporárias são removidas quando o Firefox fecha. Para uso
> permanente, assine a extensão em addons.mozilla.org (AMO) ou use o
> [web-ext](https://github.com/mozilla/web-ext):

```bash
npx web-ext run                # testa com recarga automática
npx web-ext build              # gera o .zip assinável para o AMO
npx web-ext sign --api-key=... --api-secret=... --channel=listed
```

## Configurar o endereço do seu PlanejaMed

A ponte de comunicação é injetada apenas nos endereços que você autorizar:

1. Clique no ícone da extensão → **Opções e privacidade** (ou
   `about:addons` → PlanejaMed → Preferências).
2. Adicione o endereço onde você usa o PlanejaMed, um por linha, por
   exemplo: `https://seu-planejamed.vercel.app/*` ou
   `http://localhost:3000/*`.
3. Clique em **Salvar endereços** e recarregue a aba do PlanejaMed.

Por padrão, apenas o domínio exato `https://planejamed-github.vercel.app` é autorizado. Outras instalações exigem aprovação do endereço no Firefox. Use somente instalações de confiança e recarregue a página após salvar. Não use curingas no domínio.

## Permissões

| Permissão | Motivo |
| --- | --- |
| `tabs` | Ler endereço e título da aba ativa durante a sessão autorizada |
| `idle` | Perceber longos períodos sem interação (ex.: oferecer pausar) |
| `storage` | Guardar apenas a lista de endereços autorizados |

## Uso junto ao PlanejaMed

1. No Firefox, abra o ícone da extensão e selecione **Ativar durante as aulas**. Para desligar, use o mesmo menu. Recarregue o PlanejaMed após instalar.
2. Inicie uma aula pelo Mentor IA. O indicador aparece no topo do aplicativo.
3. Estude normalmente — em outras abas, PDFs, videoaulas, calculadoras. O
   cronômetro continua rodando enquanto o acompanhamento estiver ativo.
4. Se o Mentor perceber uma possível mudança de atividade, aparece um card
   com opções ("Estou estudando", "É uma pesquisa complementar", "Quero
   fazer uma pausa", "Voltar à aula"). A correção vale para a última aba externa até mudar o endereço, pausar ou terminar a aula.
5. Os relatórios ficam em **Questões e Desempenho** e **Relatórios**.
