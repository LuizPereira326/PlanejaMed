# PlanejaMed com o chat original

O planejador usa o HTML, os estilos, o cronograma e os controles de foco do arquivo planejamed-fonte.tar.gz. A entrada Mentor IA do menu abre o chat completo do commit e1dcc420cc4e7093cc0aaeda64178fd2683704a0. O botão de retorno leva à visão geral. A página separada de exercícios usa o fluxo de prática original no lugar do aviso de indisponibilidade da versão estática.

## Executar

Use Node 24 e pnpm na pasta onde está package.json.

    pnpm install --frozen-lockfile
    pnpm dev

Abra http://localhost:3000/. Em produção, execute pnpm build e depois pnpm start. Na Vercel, selecione Next.js e a pasta que contém package.json como raiz. O antigo server.mjs foi substituído pelo servidor Next.js.

Configure o Vercel AI Gateway no servidor. Para autenticar com chave, defina AI_GATEWAY_API_KEY em .env.local ou nas variáveis da hospedagem e reinicie o servidor. Não exponha essa chave ao navegador. Restrinja o acesso à implantação antes de habilitar recursos pagos. A geração de imagens fica desativada por padrão em produção na Vercel.

## Dados locais

Exporte seu progresso antes de mudar a implantação. Os dados permanecem no navegador, no mesmo perfil e endereço. Na primeira abertura, o Mentor importa os textos de até 30 conversas da tela grande e o histórico do balão, mantendo até 60 mensagens por conversa. As chaves antigas permanecem intactas. Excluir uma conversa importada no novo chat não remove o registro de origem. Dados de outro domínio ou navegador não são acessados. Esta edição não inclui login ou sincronização em nuvem.

## Validação

Compilação de produção e TypeScript com Node 24 e pnpm 11.25.0. Nove scripts de teste passaram com bancos de teste separados. As telas do planejador e a navegação para o chat e seu histórico foram verificadas em Chromium nas larguras de 390 e 1360 pixels. As gerações do provedor não foram testadas com uma credencial real.
