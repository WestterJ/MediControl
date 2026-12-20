'use strict';
// 17-versoes.js — v3.4.0: versões guardadas na nuvem (backup automático) e restauração pelo próprio app.
// Funções do banco: dados_versoes_listar('medi') e dados_versoes_restaurar('medi', id).
// A versão restaurada recebe a marca restauradoEm: os outros aparelhos substituem os dados locais por ela
// (ver combinarComRemoto em 02-nuvem.js) em vez de mesclar, para os itens removidos não voltarem.

const VERSAO_MOTIVO = {
  atual: 'Versão atual', periodico: 'Cópia automática', inicial: 'Primeira cópia',
  encolheu: 'Antes de uma redução grande', antes_restaurar: 'Antes de uma restauração'
};
const VERSAO_ROTULOS = [['medicamentos', 'medicamentos', 'medicamento'], ['rotinas', 'rotinas', 'rotina'], ['historico', 'registros de doses', 'registro de dose'], ['receitas', 'receitas', 'receita'], ['compras', 'compras', 'compra']];
let versoesLista = [];

function versaoQuando(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
function versaoResumo(r, atual) {
  return VERSAO_ROTULOS.map(([k, pl, sg]) => {
    const n = Number((r || {})[k] || 0), a = atual ? Number(atual[k] || 0) : null;
    const dif = a === null || n === a ? '' : ` <span class="${n < a ? 'text-red-700' : 'text-emerald-700'}">(${n > a ? '+' : ''}${n - a})</span>`;
    return `${n} ${n === 1 ? sg : pl}${dif}`;
  }).join(' · ');
}

async function carregarVersoes() {
  const box = $('#versoes-lista');
  if (!supabaseClient || !supabaseUser) { box.innerHTML = '<p class="text-sm text-slate-600">Entre na sua conta para ver as versões guardadas.</p>'; return; }
  box.innerHTML = '<p class="text-sm text-slate-600">Carregando…</p>';
  const { data, error } = await supabaseClient.rpc('dados_versoes_listar', { p_app: 'medi' });
  if (error) { box.innerHTML = `<p class="text-sm text-red-700">Não foi possível carregar: ${esc(error.message)}</p>`; return; }
  versoesLista = data || [];
  const atual = versoesLista.find(v => v.motivo === 'atual');
  const outras = versoesLista.filter(v => v.motivo !== 'atual');
  if (!outras.length) { box.innerHTML = '<p class="text-sm text-slate-600">Ainda não há versões guardadas. A primeira cópia automática aparece depois de algumas horas de uso.</p>'; return; }
  box.innerHTML = (atual ? `<div class="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-sm"><b class="text-teal-900">${VERSAO_MOTIVO.atual}</b> · ${versaoQuando(atual.guardado_em)}<div class="text-slate-600 text-xs mt-1">${versaoResumo(atual.resumo)}</div></div>` : '') +
    outras.map(v => `<div class="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm">
      <div class="flex-1"><b class="text-slate-800">${versaoQuando(v.guardado_em)}</b> · <span class="text-slate-600">${esc(VERSAO_MOTIVO[v.motivo] || v.motivo)}</span>
        <div class="text-slate-600 text-xs mt-1">${versaoResumo(v.resumo, atual && atual.resumo)}</div></div>
      <button type="button" data-restaurar="${v.id}" class="px-3 py-2 border border-slate-300 rounded-lg text-sm font-semibold">Restaurar</button></div>`).join('');
}

async function restaurarVersao(id) {
  const v = versoesLista.find(x => String(x.id) === String(id)); if (!v) return;
  const ok = await CoreDialog.confirm({
    title: 'Restaurar versão',
    message: `Substituir os dados atuais pela versão de ${versaoQuando(v.guardado_em)}?\n\n${versaoResumo(v.resumo).replace(/<[^>]+>/g, '')}\n\nA versão atual fica guardada nesta lista, e você pode voltar a ela depois. Nos outros aparelhos, a versão restaurada substitui os dados quando o app for aberto de novo.`,
    ok: 'Restaurar', danger: true
  });
  if (!ok) return;
  try {
    // Envia antes o que ainda não subiu, para a cópia "antes da restauração" ficar completa.
    if (supabaseSaveTimer) { clearTimeout(supabaseSaveTimer); supabaseSaveTimer = null; }
    await syncSupabaseNow(false);
    if (supabaseSaveInFlight) { showToast('Ainda sincronizando. Aguarde alguns segundos e tente de novo.'); return; }
    const { data, error } = await supabaseClient.rpc('dados_versoes_restaurar', { p_app: 'medi', p_id: Number(id) });
    if (error) throw error;
    const d = data.data || {};
    // 3.4.3: o banco já grava a marca junto com a versão; se o relógio deste aparelho estiver adiantado, vale a maior.
    const agora = new Date().toISOString(), doBanco = String(d.restauradoEm || '');
    const novo = { removidos: d.removidos || {}, restauradoEm: doBanco > agora ? doBanco : agora };
    LISTAS_ESTADO.forEach(k => { novo[k] = Array.isArray(d[k]) ? d[k] : []; });
    state = novo;
    supabaseLastUpdatedAt = data.updated_at;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    try { refreshAll(); } catch (e) { console.warn('Atualização da tela após restaurar:', e); }
    await syncSupabaseNow(false); // grava a marca de restauração na nuvem
    showToast('Versão restaurada. A anterior ficou guardada na lista.');
    carregarVersoes();
  } catch (err) {
    showToast('Não foi possível restaurar: ' + (err.message || err));
  }
}

$('#btn-versoes').onclick = () => { $('#versoes-box').classList.remove('hidden'); carregarVersoes(); };
$('#versoes-lista').onclick = e => { const b = e.target.closest('[data-restaurar]'); if (b) restaurarVersao(b.dataset.restaurar); };
