# Sincronização do PlanejaMed

Use um projeto dedicado. Aplique planejamed.sql uma vez e confira a tabela pm_study e o bucket privado pm-faces. Defina a URL do site e os redirecionamentos permitidos no Supabase Auth para o domínio oficial. Habilite o cadastro por e-mail com confirmação. Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY na Vercel antes da compilação. Use apenas a chave publicável do projeto.

Acesse Configurações e entre no aparelho que contém o progresso. Na primeira conexão com uma conta vazia, escolha copiar os estudos locais. O modo local mantém os originais. Se já existir uma cópia na conta, o app carrega essa cópia e mantém o modo local separado. O login seguinte em outro aparelho deve usar a mesma conta. Se o navegador estiver quase sem espaço, a duplicação do cache pode falhar. Não apague o armazenamento local antes de conferir a conta.

O cache da conta usa um prefixo próprio no navegador. Sair da conta mantém esse cache para recuperação de alterações pendentes. Evite aparelhos públicos. A sincronização transmite uma cópia dos registros de estudo por alteração agrupada e imagens novas separadamente. Alterações remotas são verificadas ao retomar o foco ou a cada minuto com a página visível. Reabra a página para aplicá-las. O controle de versão recusa gravações concorrentes e oferece a escolha entre as duas versões. As imagens não são enviadas ao Mentor pela sincronização.

## Verificação

Execute os testes com armazenamento local temporário vazio. Verifique o cadastro de duas contas de teste e o isolamento de leitura e escrita. Salve um cartão de imagem, uma sessão de questões e uma conversa na primeira conta. Confirme a restauração na mesma conta em outro navegador e a ausência desses dados na segunda conta. Verifique a recuperação após perda da conexão e a resolução de alterações concorrentes antes da publicação.
