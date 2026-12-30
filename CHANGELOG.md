# MediControl — histórico de versões

## v3.5.0 — 30/12/2026
- Alertas com o app fechado: com a conta conectada e as notificações ativadas, o aparelho se inscreve na nuvem e a função "lembretes" do Supabase envia o alerta no horário de cada dose (verifica a cada minuto), mesmo com o app fechado ou a tela apagada. Doses já marcadas como tomadas não são avisadas; cada dose é avisada uma vez.
- Novo botão "Testar alerta com o app fechado" em Configurações > Lembretes.
- Os avisos com o app aberto continuam; quando os dois chegam, o celular mostra um só (mesma identificação).

## v3.4.4 — 30/12/2026
- Celular: os botões Rotinas, Remédios e Estoque da barra inferior paravam de responder depois de qualquer aviso (por exemplo, "Sincronizando…"). O aviso sumia da vista mas continuava invisível por cima da barra, captando os toques. Agora o aviso nunca capta toques e aparece acima da barra.

## v3.4.3 — 20/12/2026
- Restaurar uma versão ficou mais seguro: a marca de restauração passa a ser gravada pelo banco no mesmo passo da restauração (antes havia um intervalo de cerca de 1 segundo em que outro aparelho podia somar os dados dele à versão restaurada).

## v3.4.2 — 20/12/2026
- Senha nova com no mínimo 8 caracteres (cadastro e troca de senha). Quem já tem senha de 6 continua entrando normalmente.

## v3.4.1 — 19/12/2026
- Acessibilidade: selo da nuvem em laranja mais escuro (texto branco com 5:1 de contraste), títulos do menu lateral mais legíveis, texto secundário com contraste AA, "Livre" legível no tema escuro.

## v3.4.0 — 19/12/2026
- Configurações > Backup e dados: "Versões guardadas na nuvem", com as cópias do backup automático (medicamentos, rotinas, doses, receitas e compras), a diferença para a versão atual e um botão Restaurar.
- A versão restaurada leva a marca restauradoEm. Nos outros aparelhos ela substitui os dados locais (em vez de ser mesclada), para os itens removidos pela restauração não voltarem.
- Restaurar guarda antes a versão atual ("Antes de uma restauração"), então pode ser desfeito.

## v3.3.1 — 17/12/2026
- "Sair" desconecta só este navegador (scope local). Antes, sair derrubava a sessão em todos os aparelhos.
- Trocar a senha continua desconectando todos os aparelhos, por segurança.
- O uso da IA passa a ser registrado pela função no servidor (tabela ai_eventos).

Reúne os antigos arquivos LEIA-ME (mais recente primeiro). Novas versões: acrescentar no topo.

## v3.3.0 — base comum (15/12/2026)
- Visual da família de apps (westterj.github.io/core): menu lateral marinho, destaque verde-azulado, fonte Inter, ícones desenhados no lugar dos emojis do menu.
- Tema escuro (automático pelo celular ou pelo botão no menu).
- Login no modelo comum.
- Celular: barra inferior (Início, Rotinas, Remédios, Estoque, Mais).
- Tailwind sem CDN: as classes usadas estão em css/tw.css, gerado uma vez (abre mais rápido e funciona offline).
- Nenhuma regra de dados mudou.

## LEIA-ME-MIGRACAO-IA

```text
MediControl v2.3.0 — leitura de receitas via dynamic-service

O QUE MUDA
- A leitura de receita deixa de chamar a função inexistente/antiga parse-prescription.
- Passa a chamar dynamic-service com o mesmo formato usado pelo Nutri-Bio: systemInstruction, contents e generationConfig.responseSchema.
- Mantém a autenticação atual do MediControl e a tabela medication_data.
- Limita a imagem a 6 MB para ficar dentro do limite de Base64 aceito pela função enviada.

IMPORTANTE SOBRE PROJETOS SUPABASE
A dynamic-service valida a sessão contra o projeto onde está implantada. Portanto, para um MediControl com projeto Supabase dedicado, implante a MESMA função neste projeto dedicado também. Não basta chamar a função do projeto Nutri-Bio com uma sessão do projeto MediControl.

PASSOS
1. Faça backup dos arquivos publicados atuais.
2. Publique o HTML v2.3.0 no mesmo repositório/pasta do MediControl. Mantenha o arquivo supabase-config.js ao lado do HTML.
3. Confira que supabase-config.js define window.MEDICONTROL_SUPABASE_CONFIG com a URL e a chave pública do projeto dedicado do MediControl. Não use a service_role.
4. No projeto Supabase dedicado do MediControl, implante supabase/functions/dynamic-service/index.ts (Supabase CLI ou fluxo de deploy usado no seu projeto).
5. Em Edge Function Secrets desse projeto MediControl, configure GEMINI_API_KEY com a chave do Gemini. Não é necessário me enviar a chave.
6. Verifique que a função implantada usa os segredos padrão SUPABASE_URL e SUPABASE_ANON_KEY do próprio projeto.
7. Teste a leitura com uma imagem pequena, depois revise os campos extraídos antes de salvar.

A FUNÇÃO dynamic-service usa a tabela ai_usage apenas para limite de uso; se a tabela não existir, ela registra um aviso e continua sem contador. Se desejar limite diário efetivo, aplique a migração ai_usage.sql correspondente ao repositório backend.

SEGURANÇA
- Não exponha GEMINI_API_KEY ou service_role no HTML nem em supabase-config.js.
- Revise sempre a transcrição da receita; a IA pode cometer erros.
```

## LEIA-ME

```text
MEDICONTROL v3.2.0 - Controle de medicamentos (PWA)

ARQUIVOS
- index.html, css/app.css e js/*.js (módulos numerados): aplicativo. Mapa completo em ARQUITETURA.md.
- sw.js e manifest.webmanifest: PWA. supabase-config.js: URL e chave PÚBLICA do Supabase (é seu; não vem neste pacote).
- Supabase_MediControl_v2_setup.sql: cria a tabela medication_data com RLS.
- scripts/verificar.py: verificação rápida antes de publicar (python3 scripts/verificar.py .).

MUDANÇAS DA v3.2.0
- Novo módulo "Estoque e compras" (menu lateral), com três abas:
  1) Previsão de compra: por medicamento, estoque atual, data em que acaba, dias restantes, data limite de compra (3 dias antes, ajustável no cadastro do medicamento), último valor pago e farmácia.
  2) Notas e compras: cadastro da compra/nota (data, farmácia, nº, itens com descrição da nota, embalagens x comprimidos, valor), leitura da nota por IA e contagens de estoque.
  3) Cadastros: tabela de equivalência "nome na nota -> medicamento" (por farmácia ou geral, aprendida ao salvar) e farmácias (nome na nota, nome amigável, sigla).
- Tela inicial: "Medicamentos a comprar" nesta semana (inclui atrasados) e na próxima, com botão Detalhes. Semana = domingo a sábado.
- Rotina ganhou "Quantidade por dose" (ex.: 0,5 comprimido) e o medicamento ganhou "Comprar com quantos dias de antecedência".
- Como o estoque é calculado: compras e contagens menos as doses previstas nas rotinas. Para medicamentos que você já usa, faça uma "Contar estoque" uma vez para começar.
- Interpretação do pedido: "3x antes do término" foi tratado como 3 dias de antecedência.
- Sem alteração de tabela no Supabase (tudo dentro do JSON de medication_data). Apague do repositório o arquivo antigo js/13-navegacao.js (agora é js/15-navegacao.js).

MUDANÇAS DA v3.1.0
- Novo módulo "Receitas" (menu lateral): cadastro de receita com médico, CRM, clínica, tipo e vários medicamentos (dose, quantidade, posologia, dias), vínculo com os medicamentos do app, status do tratamento (em andamento / concluído), filtros e histórico de medicamentos receitados.
- Leitura por IA: uma chamada por clique, contagem em segundos, botão Cancelar e limite de 45 s (no cadastro de receitas e no formulário antigo de histórico).
- Causa da lentidão: o app chamava a função dynamic-service sem "modo", e nesse caminho ela espera até 100 s, sem modelo reserva e com raciocínio ligado. Agora usa o modo rápido (raciocínio desligado + modelo reserva). Para ficar ideal, acrescente UMA linha em MODOS no index.ts da função e troque RECEITA_IA_MODO para 'receita' em js/11-receita-ia.js:
    receita: { texto: 4000, tokens: 2500, temp: 0.1, imagem: true, rapido: true }, // Receitas do MediControl
- "receitas" entra na sincronização, no backup e no apagar tudo; "removidos" agora também é restaurado ao abrir o app.
- scripts/receita-amanda-2026-10-24.json: receita já gravada no banco (para reimportar, se precisar).

MUDANÇAS DA v3.0.0
- Menu lateral (gaveta no celular, fixo/recolhível no computador) no lugar dos botões do topo e do menu "Menu".
- Código dividido em módulos e CSS próprio; regras e dados não mudaram (sem alteração no banco).
- Início com indicadores: tomadas, pendentes, atrasadas e próxima dose.
- Backup, importação e apagar dados ficaram em "Nuvem e configurações". "Sincronizar agora" e "Sair da conta" ficam no rodapé do menu (antes não havia botão de sair visível).
- Removido código morto de Drive/OneDrive e o modal de conflito antigo.

SUPABASE
- Os dados ficam na tabela medication_data do projeto Supabase compartilhado com os outros apps (o antigo projeto "medicamentos" foi aposentado). Rode o SQL acima uma vez, se a tabela não existir.
- Leitura de receita por IA: Edge Function dynamic-service (a chave do Gemini é segredo do servidor; o app não guarda chave de IA). A imagem é enviada ao Gemini somente quando você pede a leitura, e o resultado precisa ser revisado antes de salvar.
- Autenticação: e-mail e senha (com recuperação) e Google OAuth. Cadastre o endereço publicado em Authentication > URL Configuration.
- Projetos gratuitos do Supabase são pausados após 7 dias sem uso: abra o app com frequência e faça backups JSON periódicos.

SINCRONIZAÇÃO (v2.4)
- Cada gravação só é aceita se a nuvem não mudou; se outro aparelho gravou antes, o app mescla os dois (vence o item editado por último) e tenta de novo.
- Itens excluídos têm uma marca de remoção e não voltam ao sincronizar. Alterações feitas durante um envio entram na fila e não se perdem.

LEMBRETES
- Funcionam enquanto o app estiver aberto ou em segundo plano. O navegador pode atrasar ou impedir avisos com o app fechado; para doses importantes use também um alarme do celular.
- No Android as notificações agora passam pelo service worker.

MUDANÇAS DA v2.4.0
- Datas sempre no horário local (antes, após as 21h no Brasil o "hoje" virava o dia seguinte).
- Fila de salvamento, checagem de conflito e marcas de remoção.
- Notificações pelo service worker, ícone local e aviso de limitações.
- IDs únicos entre aparelhos. Token manual de Google Drive/OneDrive removido. Tailwind e Supabase com versão fixa.


MUDANÇAS DA v2.5.0
- Rotinas "A cada X horas": as doses seguem contínuas a partir da 1ª dose (inclusive de madrugada) e cada dose é marcada e notificada separadamente.
- Rotinas "A cada X dias" (intervalo livre).
- Data de término opcional no cadastro da rotina; em branco = uso contínuo. Após o término a rotina deixa de aparecer, de notificar e é marcada como encerrada na lista.
- Não há mudança no banco: as novas informações ficam no mesmo JSON (medication_data). Doses por horário gravam "horaPrevista" no histórico.
```

