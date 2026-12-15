# MediControl v3.2.0 — arquitetura

Página estática (GitHub Pages) + Supabase, sem build. Scripts clássicos e globais, carregados na ordem numérica do `index.html`.
Nunca repita um nome global entre arquivos. Código que roda ao carregar só usa o que veio antes; a inicialização fica em `99-main.js`.

| Arquivo | Conteúdo |
|---|---|
| `index.html` | Tela de login, menu lateral, views (`#view-*`) e modais |
| `css/app.css` | Estilos próprios sobre a base comum (`../core/`): menu lateral, barra inferior, indicadores, tema escuro |
| `css/tw.css` | Classes do Tailwind usadas pelo app, **geradas** (sem CDN). Depois de usar uma classe nova, gere de novo com `core/tools/tailwind` |
| `js/16-layout.js` | Ícones da base, tema claro/escuro e barra inferior |
| `js/00-config.js` | `APP_VERSION` |
| `js/01-base.js` | `$`, `esc`, datas, toast, confirmação, `state`, chaves locais |
| `js/02-nuvem.js` | Status da nuvem, merge, gravação com checagem de conflito, sessão |
| `js/03-auth.js` | Login, Google, cadastro, recuperação de senha |
| `js/04-dados.js` | localStorage, backup JSON, reset |
| `js/05-medicamentos.js` · `07-rotinas.js` | Cadastros |
| `js/06-doses.js` | Regras de dose por frequência (`dosesDoDia`, `doseTomada`) |
| `js/08-notificacoes.js` | Lembretes |
| `js/09-inicio.js` | Hoje/Amanhã/7 dias e indicadores (`renderKpis`) |
| `js/10-historico.js` | Histórico de tomadas e de medicamentos eventuais |
| `js/11-receita-ia.js` | Motor de leitura por IA (`chamarIA`, `iniciarLeituraIA`) para receita e nota: uma chamada por clique, contagem em segundos, Cancelar, limite de 45 s |
| `js/12-receitas.js` | Módulo Receitas: cadastro, histórico de medicamentos receitados, status do tratamento |
| `js/13-estoque.js` | Estoque e previsão de compra (cálculo puro): `estoqueAgora`, `previsaoMedicamento`, `previsoesCompra`, `grupoCompra` |
| `js/14-compras.js` | Módulo Estoque e compras: previsão, notas/compras, contagem, equivalências nota↔medicamento, farmácias; card da tela inicial |
| `js/15-navegacao.js` | Menu lateral: `MODULOS`, `irParaModulo`, `refreshAll` |
| `js/pwa.js` · `sw.js` | Service worker (lista de arquivos em `APP_SHELL`) |
| `js/99-main.js` | Inicialização (último script) |

## Onde mexer
- **Novo módulo:** view no `index.html`, botão `.nav-item[data-modulo]` no menu, entrada em `MODULOS` (12) e, se criar JS, `<script>` antes de `pwa.js`/`99-main.js` e caminho em `APP_SHELL`.
- **Regra de frequência:** `06-doses.js` (+ opção no select do modal de rotina).
- **Cores/layout do menu:** `css/app.css`.

## Estado e dados
`state = {<LISTAS_ESTADO>, removidos}`; as listas ficam em `LISTAS_ESTADO` (`01-base.js`): medicamentos, rotinas, historico, historicosMedicamentos, receitas, compras, ajustesEstoque, equivalenciasNF, farmacias em `medication_data.data` (JSONB). `receitas[]` = `{id, data, paciente, medico, crm, hospital, tipo, observacoes, itens:[{id, nome, dosagem, quantidade, posologia, dias, medId}]}`; `medId` liga o item a um medicamento do app. Chave nova na v3.1.0; sem mudança de tabela.

v3.2.0: `compras[]` = `{id, data, farmacia, numero, total, obs, itens:[{id, descricaoNF, medId, emb, porEmb, qtd, valor}]}`; `ajustesEstoque[]` = `{id, medId, data, hora, qtd, obs}` (contagem real); `equivalenciasNF[]` = `{id, descricao, chave, farmacia, farmaciaChave, medId}`; `farmacias[]` = `{id, nome, apelido, sigla}`. Campos novos: `rotinas[].qtdPorDose` (padrão 1) e `medicamentos[].diasAntecedencia` (padrão 3).

**Cálculo do estoque:** compras e contagens até hoje, menos as doses previstas pelas rotinas × `qtdPorDose` (a contagem substitui o saldo no horário dela). Previsão: simula dose a dose até faltar estoque; fim = dia da última dose coberta; compra = fim − antecedência. Semana = domingo a sábado. Todo salvamento: `saveCloud()` e depois `renderX()`/`refreshAll()`.

## Versão
Mude em `js/00-config.js`, `<title>` do `index.html` e `CACHE_NAME` do `sw.js`; confira com `python3 scripts/verificar.py .`.

## Histórico
v3.2.0: estoque e compras (cálculo por rotinas, previsão com último valor e farmácia, tela inicial com semana atual e próxima, notas com leitura por IA, equivalências nota↔medicamento, farmácias), `LISTAS_ESTADO` única para merge/carga/backup/reset. v3.1.0: módulo Receitas, leitura de receita por IA com contagem/Cancelar e modo rápido (a v3.0 caía em 100 s), `receitas` no merge e no backup. v3.0.0: menu lateral, código dividido em módulos e CSS, indicadores no Início, `verificar.py`. Removido código morto (token Drive/OneDrive, modal de conflito antigo). v2.5.0: rotinas a cada X horas/dias e data de término.

## Backend
Os scripts SQL e a função de IA ficam no repositório privado `nutri-apps-backend` (pasta `supabase/`). Mudanças no banco: nova migração lá.
