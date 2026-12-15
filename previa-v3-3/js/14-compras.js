'use strict';
// Módulo Estoque e compras: previsão de compra, notas/compras, contagem de estoque e cadastros (equivalências nota↔medicamento, farmácias).
// Cálculos em 13-estoque.js. Leitura de nota por IA reutiliza o motor de 11-receita-ia.js.
const modalCompra = $('#modal-compra'), modalAjuste = $('#modal-ajuste');
let subtabCompras = 'previsao';

const brl = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtQtd = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const dm = d => formatDataBR(d).slice(0, 5);
function parseNum(s) {
  s = String(s == null ? '' : s).replace(/[^\d.,-]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
// "DIPIRONA 500MG 30CP" / "C/30" -> 30 comprimidos por embalagem (sugestão; o usuário confere).
function inferirPorEmb(desc) {
  const m = String(desc || '').match(/(\d{1,4})\s*(?:cp|cpr|cprs|comp|comps|caps|cap|drg|tb|tbs)\b/i) || String(desc || '').match(/\bc\/\s*(\d{1,4})\b/i);
  return m ? Number(m[1]) : null;
}

// ---- Farmácias e equivalências (nome na nota -> medicamento do app)
const farmaciaInfo = nome => listaDe('farmacias').find(f => normTexto(f.nome) === normTexto(nome));
const nomeFarmacia = nome => ((farmaciaInfo(nome) || {}).apelido) || nome || '';
const nomeCurtoFarmacia = nome => { const f = farmaciaInfo(nome) || {}; return f.sigla || f.apelido || nome || ''; };
function garantirFarmacia(nome) {
  if (!nome || farmaciaInfo(nome)) return;
  listaDe('farmacias').push({ id: novoId('f'), nome, apelido: '', sigla: '', updatedAt: new Date().toISOString() });
}
function achaEquivalencia(desc, farmacia) {
  const d = normTexto(desc), f = normTexto(farmacia);
  if (!d) return null;
  const lista = listaDe('equivalenciasNF').filter(e => e.chave === d && state.medicamentos.some(m => m.id === e.medId));
  return lista.find(e => e.farmaciaChave === f) || lista.find(e => !e.farmaciaChave) || lista[0] || null;
}
function registrarEquivalencia(desc, farmacia, medId) {
  const chave = normTexto(desc), farmaciaChave = normTexto(farmacia);
  if (!chave || !medId) return;
  const lista = listaDe('equivalenciasNF'), antiga = lista.find(e => e.chave === chave && e.farmaciaChave === farmaciaChave);
  const reg = { ...(antiga || { id: novoId('eq') }), descricao: desc, chave, farmacia: farmacia || '', farmaciaChave, medId, updatedAt: new Date().toISOString() };
  if (antiga) lista[lista.indexOf(antiga)] = reg; else lista.push(reg);
}
const totalCompra = c => { const t = numOuNull(c.total); return t != null ? t : (c.itens || []).reduce((s, i) => s + (numOuNull(i.valor) || 0), 0); };
function aposMudarCompras() { saveCloud(); renderCompras(); renderComprasInicio(); }

// ---- Previsão
function selosPrevisao(p, hoje) {
  const g = grupoCompra(p, hoje);
  if (p.status === 'sem-estoque') return ['Sem estoque informado', 'bg-slate-100 text-slate-600'];
  if (p.status === 'sem-uso') return ['Sem uso previsto', 'bg-slate-100 text-slate-600'];
  if (p.status === 'suficiente') return ['Estoque cobre o tratamento', 'bg-emerald-100 text-emerald-800'];
  if (g === 'atrasada') return [p.status === 'acabou' ? 'Acabou: comprar já' : 'Comprar já', 'bg-red-100 text-red-800'];
  const quando = p.dataCompra === hoje ? 'hoje' : dm(p.dataCompra);
  return ['Comprar até ' + quando, g === 'semana' ? 'bg-amber-100 text-amber-800' : g === 'proxima' ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-700'];
}
function textoUltima(u, longo) {
  if (!u) return 'Sem compra registrada';
  const partes = [];
  if (u.valor != null) partes.push(brl(u.valor) + (longo && u.qtd > 0 ? ` (${brl(u.valor / u.qtd)}/un.)` : ''));
  if (u.farmacia) partes.push(longo ? nomeFarmacia(u.farmacia) : nomeCurtoFarmacia(u.farmacia));
  partes.push(dm(u.data));
  return 'Último: ' + partes.join(' · ');
}
function linhaEstoque(p) {
  const dias = n => n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `${n} dias`;
  if (p.status === 'sem-estoque') return 'Informe quanto você tem agora ou registre uma compra para calcular.';
  if (p.status === 'sem-uso') return `Estoque: ${fmtQtd(p.estoque)} un. · nenhuma rotina ativa consome este medicamento.`;
  if (p.status === 'suficiente') return `Estoque: ${fmtQtd(p.estoque)} un. · sobram ${fmtQtd(p.sobra)} un. quando o tratamento terminar (${dm(p.fimData)}).`;
  if (p.status === 'acabou') return 'Estoque zerado: não cobre a próxima dose.';
  return `Estoque: ${fmtQtd(p.estoque)} un. · acaba em ${dm(p.fimData)} (${dias(p.diasRestantes)}) · compra ${p.antecedencia} dia(s) antes.`;
}
function cartaoPrevisao(p, hoje) {
  const [txt, cls] = selosPrevisao(p, hoje), m = p.med;
  return `<article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-1.5">
    <div class="flex flex-wrap items-start justify-between gap-2"><div><strong class="text-slate-800">${esc(m.nome)}</strong> <span class="text-xs text-slate-500">${esc(m.dosagem)}</span></div><span class="text-[11px] font-semibold px-2 py-0.5 rounded-full ${cls}">${esc(txt)}</span></div>
    <p class="text-sm text-slate-600">${esc(linhaEstoque(p))}</p>
    ${p.divergencia ? '<p class="text-xs text-amber-700">⚠️ As rotinas já consumiram mais do que as compras registradas. Faça uma contagem para corrigir.</p>' : ''}
    <p class="text-xs text-slate-500">${esc(textoUltima(p.ultima, true))}</p>
    <div class="flex flex-wrap gap-2 pt-1"><button type="button" onclick="window.novaCompraPara('${esc(m.id)}')" class="px-3 py-1.5 bg-teal-700 text-white rounded-lg text-xs font-semibold">Registrar compra</button><button type="button" onclick="window.contarEstoque('${esc(m.id)}')" class="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold">Contar estoque</button></div></article>`;
}
function renderPrevisao() {
  const hoje = getHojeStr(), filtro = $('#prev-filtro').value, todas = previsoesCompra();
  const ok = { todos: () => true, semana: p => ['atrasada', 'semana'].includes(grupoCompra(p, hoje)), proxima: p => grupoCompra(p, hoje) === 'proxima', sem: p => p.status === 'sem-estoque' };
  const rows = todas.filter(ok[filtro] || ok.todos);
  $('#compras-previsao').innerHTML = rows.length ? rows.map(p => cartaoPrevisao(p, hoje)).join('') : '<p class="text-sm text-slate-500">Nada por aqui. Cadastre rotinas e registre compras ou contagens para ver a previsão.</p>';
}

// ---- Tela inicial: comprar nesta semana e na próxima
function renderComprasInicio() {
  const el = $('#inicio-compras'); if (!el) return;
  const hoje = getHojeStr(), lim = limitesSemana(hoje), todas = previsoesCompra();
  const por = g => todas.filter(p => grupoCompra(p, hoje) === g);
  const semana = por('atrasada').concat(por('semana')), prox = por('proxima');
  const sem = todas.filter(p => p.status === 'sem-estoque' && state.rotinas.some(r => r.medId === p.med.id)).length;
  if (!semana.length && !prox.length && !sem) { el.classList.add('hidden'); return; }
  const linha = p => { const [txt, cls] = selosPrevisao(p, hoje); return `<li class="py-2 border-t border-slate-100 first:border-0"><div class="flex flex-wrap items-center justify-between gap-2"><span><strong class="text-slate-800">${esc(p.med.nome)}</strong> <span class="text-xs text-slate-500">${esc(p.med.dosagem)}</span></span><span class="text-[11px] font-semibold px-2 py-0.5 rounded-full ${cls}">${esc(txt)}</span></div><p class="text-xs text-slate-500">Acaba ${p.fimData ? dm(p.fimData) : '—'}${p.diasRestantes != null ? ` (${p.diasRestantes} dia(s))` : ''} · ${esc(textoUltima(p.ultima, false))}</p></li>`; };
  const bloco = (tit, rows) => `<div><h3 class="text-sm font-bold text-slate-700">${tit}</h3>${rows.length ? `<ul>${rows.map(linha).join('')}</ul>` : '<p class="text-xs text-slate-400">Nada previsto.</p>'}</div>`;
  el.classList.remove('hidden');
  el.innerHTML = `<div class="flex items-center justify-between gap-2"><h2 class="text-lg font-bold text-slate-800">🛒 Medicamentos a comprar</h2><button type="button" onclick="window.abrirModulo('compras')" class="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold">Detalhes</button></div>` +
    bloco(`Esta semana (até ${dm(lim.fimSemana)})`, semana) + bloco(`Próxima semana (${dm(lim.iniProx)} a ${dm(lim.fimProx)})`, prox) +
    (sem ? `<p class="text-xs text-slate-500">${sem} medicamento(s) com rotina e sem estoque informado. <button type="button" onclick="window.abrirModulo('compras')" class="underline text-teal-700">Informar</button></p>` : '');
}

// ---- Notas / compras
function comprasFiltradas() {
  const q = normTexto($('#nf-busca').value), de = $('#nf-de').value, ate = $('#nf-ate').value;
  return listaDe('compras').filter(c => {
    const tudo = normTexto([c.farmacia, nomeFarmacia(c.farmacia), c.numero, c.obs].concat((c.itens || []).map(i => i.descricaoNF + ' ' + ((state.medicamentos.find(m => m.id === i.medId) || {}).nome || ''))).join(' '));
    return (!q || tudo.includes(q)) && (!de || c.data >= de) && (!ate || c.data <= ate);
  }).sort((a, b) => String(b.data).localeCompare(String(a.data)));
}
function cartaoCompra(c) {
  const itens = (c.itens || []).map(i => { const m = state.medicamentos.find(x => x.id === i.medId); return `<li class="py-1.5 border-t border-slate-100 first:border-0 text-sm"><span class="text-slate-800">${esc(i.descricaoNF || (m && m.nome) || 'Item')}</span> <span class="text-slate-500">→</span> ${m ? `<strong class="text-teal-800">${esc(m.nome)}</strong>` : '<span class="text-amber-700 font-semibold">sem vínculo</span>'}<span class="text-slate-500"> · ${fmtQtd(i.qtd || 0)} un.${i.valor != null ? ' · ' + brl(i.valor) : ''}</span></li>`; }).join('');
  const tot = totalCompra(c);
  return `<article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div class="flex flex-wrap justify-between gap-2"><div><h3 class="font-bold text-slate-800">${formatDataBR(c.data)} · ${esc(nomeFarmacia(c.farmacia) || 'Farmácia não informada')}</h3><p class="text-xs text-slate-500">${[c.numero ? 'NF ' + c.numero : '', tot ? 'Total ' + brl(tot) : ''].filter(Boolean).map(esc).join(' · ')}</p></div><div class="flex gap-2"><button type="button" onclick="window.editarCompra('${esc(c.id)}')" class="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold">Editar</button><button type="button" onclick="window.excluirCompra('${esc(c.id)}')" class="px-3 py-1.5 border border-red-300 text-red-700 rounded-lg text-xs font-semibold">Excluir</button></div></div><ul class="mt-2">${itens}</ul>${c.obs ? `<p class="mt-2 text-xs text-slate-500">📝 ${esc(c.obs)}</p>` : ''}</article>`;
}
function renderNotas() {
  const rows = comprasFiltradas();
  $('#nf-resultados').textContent = `${rows.length} compra(s)`;
  $('#compras-lista').innerHTML = rows.length ? rows.map(cartaoCompra).join('') : '<p class="text-sm text-slate-500">Nenhuma compra registrada.</p>';
  const aj = listaDe('ajustesEstoque').slice().sort((a, b) => (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || ''))).slice(0, 10);
  $('#ajustes-lista').innerHTML = aj.length ? aj.map(a => `<li class="flex justify-between gap-2 py-1.5 border-t border-slate-100 first:border-0 text-sm"><span>${formatDataBR(a.data)} ${esc(a.hora || '')} · <strong>${esc((state.medicamentos.find(m => m.id === a.medId) || { nome: 'Medicamento excluído' }).nome)}</strong> · ${fmtQtd(a.qtd)} un.${a.obs ? ' · ' + esc(a.obs) : ''}</span><button type="button" onclick="window.excluirAjuste('${esc(a.id)}')" class="text-xs text-red-600 font-semibold">Excluir</button></li>`).join('') : '<li class="text-sm text-slate-500">Nenhuma contagem registrada.</li>';
}

// ---- Cadastros
const opcoesMedCompra = sel => '<option value="">— sem vínculo —</option>' + state.medicamentos.slice().sort((a, b) => a.nome.localeCompare(b.nome)).map(m => `<option value="${esc(m.id)}"${m.id === sel ? ' selected' : ''}>${esc(m.nome)}</option>`).join('');
function renderCadastros() {
  const farms = [...new Set(listaDe('farmacias').map(f => f.nome).concat(listaDe('compras').map(c => c.farmacia)).filter(Boolean))];
  $('#cp-farmacias-lista').innerHTML = farms.map(f => `<option value="${esc(f)}">`).join('');
  $('#eq-med').innerHTML = opcoesMedCompra('');
  const eqs = listaDe('equivalenciasNF').slice().sort((a, b) => a.descricao.localeCompare(b.descricao));
  $('#tabela-eq-body').innerHTML = eqs.length ? eqs.map(e => `<tr class="border-t border-slate-100"><td class="py-2 pr-3">${esc(e.descricao)}</td><td class="py-2 pr-3 text-slate-500">${esc(nomeFarmacia(e.farmacia) || 'Qualquer')}</td><td class="py-2 pr-3"><select onchange="window.mudarEquivalencia('${esc(e.id)}', this.value)" class="px-2 py-1 border border-slate-300 rounded-lg text-sm">${opcoesMedCompra(e.medId)}</select></td><td class="py-2"><button type="button" onclick="window.excluirEquivalencia('${esc(e.id)}')" class="text-xs text-red-600 font-semibold">Excluir</button></td></tr>`).join('') : '<tr><td colspan="4" class="py-3 text-slate-500">Nenhuma equivalência. Elas são criadas ao salvar uma compra com a descrição da nota.</td></tr>';
  const fs = listaDe('farmacias').slice().sort((a, b) => a.nome.localeCompare(b.nome));
  const campo = (f, k, ph) => `<input value="${esc(f[k] || '')}" placeholder="${ph}" onchange="window.salvarFarmacia('${esc(f.id)}', '${k}', this.value)" class="w-full px-2 py-1 border border-slate-300 rounded-lg text-sm">`;
  $('#tabela-fm-body').innerHTML = fs.length ? fs.map(f => `<tr class="border-t border-slate-100"><td class="py-2 pr-3">${esc(f.nome)}</td><td class="py-2 pr-3">${campo(f, 'apelido', 'Nome amigável')}</td><td class="py-2 pr-3 w-24">${campo(f, 'sigla', 'Sigla')}</td><td class="py-2"><button type="button" onclick="window.excluirFarmacia('${esc(f.id)}')" class="text-xs text-red-600 font-semibold">Excluir</button></td></tr>`).join('') : '<tr><td colspan="4" class="py-3 text-slate-500">Nenhuma farmácia cadastrada ainda.</td></tr>';
}

function mostrarSubtab(nome) {
  subtabCompras = nome;
  ['previsao', 'notas', 'cadastros'].forEach(t => $('#ctab-' + t).classList.toggle('hidden', t !== nome));
  document.querySelectorAll('[data-ctab]').forEach(b => b.classList.toggle('active', b.dataset.ctab === nome));
}
function renderCompras() {
  if (!$('#compras-previsao')) return;
  renderPrevisao(); renderNotas(); renderCadastros(); mostrarSubtab(subtabCompras);
}
document.querySelectorAll('[data-ctab]').forEach(b => { b.onclick = () => mostrarSubtab(b.dataset.ctab); });
['prev-filtro'].forEach(id => $('#' + id).addEventListener('change', renderPrevisao));
['nf-busca', 'nf-de', 'nf-ate'].forEach(id => $('#' + id).addEventListener('input', renderNotas));
$('#btn-nf-limpar').onclick = () => { ['nf-busca', 'nf-de', 'nf-ate'].forEach(id => { $('#' + id).value = ''; }); renderNotas(); };

// ---- Modal de compra / nota
function itemCompraHtml(it = {}) {
  const n = (rot, f, v, ph, extra = '', tipo = 'number') => `<label class="text-xs font-semibold text-slate-600 ${extra}">${rot}<input data-f="${f}" type="${tipo}" ${tipo === 'number' ? 'min="0" step="any" inputmode="decimal"' : ''} value="${esc(v == null ? '' : v)}" placeholder="${ph}" class="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm font-normal"></label>`;
  return `<div data-citem="${esc(it.id || '')}" class="rounded-xl border border-teal-200 bg-teal-50/40 p-3 space-y-2">
    <div class="flex justify-between items-center"><span class="text-xs font-bold text-teal-900">Item da nota</span><button type="button" onclick="this.closest('[data-citem]').remove()" class="text-xs text-red-600 font-semibold">Remover</button></div>
    <div class="grid grid-cols-2 gap-2">
      ${n('Descrição na nota', 'desc', it.descricaoNF, 'Como está impresso na nota', 'col-span-2', 'text')}
      <label class="text-xs font-semibold text-slate-600 col-span-2">Medicamento do app<select data-f="medId" class="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm font-normal">${opcoesMedCompra(it.medId)}</select></label>
      ${n('Embalagens', 'emb', it.emb, 'Ex.: 2')}${n('Comprimidos por embalagem', 'porEmb', it.porEmb, 'Ex.: 30')}
      ${n('Total de comprimidos/unidades', 'qtd', it.qtd, 'Ex.: 60')}${n('Valor do item (R$)', 'valor', it.valor, 'Ex.: 25,90')}
    </div></div>`;
}
function recalcQtd(linha) {
  const g = f => Number(linha.querySelector(`[data-f="${f}"]`).value);
  if (g('emb') > 0 && g('porEmb') > 0) linha.querySelector('[data-f="qtd"]').value = g('emb') * g('porEmb');
}
function lerItensCompra() {
  return [...document.querySelectorAll('#cp-itens [data-citem]')].map(el => {
    const g = f => el.querySelector(`[data-f="${f}"]`).value.trim();
    return { id: el.dataset.citem || novoId('ci'), descricaoNF: g('desc'), medId: g('medId') || null, emb: numOuNull(g('emb')), porEmb: numOuNull(g('porEmb')), qtd: numOuNull(g('qtd')), valor: numOuNull(g('valor')) };
  }).filter(i => i.descricaoNF || i.medId || i.qtd);
}
function abrirCompra(c, medIdPre) {
  const novo = !c;
  c = c || { data: getHojeStr(), itens: [{ medId: medIdPre || '' }] };
  $('#modal-compra-title').textContent = novo ? 'Nova compra / nota' : 'Editar compra / nota';
  $('#cp-id').value = c.id || '';
  [['cp-data', 'data'], ['cp-farmacia', 'farmacia'], ['cp-numero', 'numero'], ['cp-total', 'total'], ['cp-obs', 'obs']].forEach(([id, k]) => { $('#' + id).value = c[k] == null ? '' : c[k]; });
  $('#cp-itens').innerHTML = (c.itens && c.itens.length ? c.itens : [{}]).map(itemCompraHtml).join('');
  $('#cp-arquivo').value = '';
  $('#cp-ia-status').textContent = 'A IA preenche a nota a partir da foto; confira os itens e o vínculo com os medicamentos.';
  modalCompra.showModal();
}
$('#cp-itens').addEventListener('change', e => {
  const linha = e.target.closest('[data-citem]');
  if (!linha || e.target.dataset.f !== 'desc') return;
  const eq = achaEquivalencia(e.target.value, $('#cp-farmacia').value), sel = linha.querySelector('[data-f="medId"]'), por = linha.querySelector('[data-f="porEmb"]');
  if (eq && !sel.value) sel.value = eq.medId;
  const pe = inferirPorEmb(e.target.value);
  if (pe && !por.value) { por.value = pe; recalcQtd(linha); }
});
$('#cp-itens').addEventListener('input', e => { if (['emb', 'porEmb'].includes(e.target.dataset.f)) recalcQtd(e.target.closest('[data-citem]')); });
$('#btn-nova-compra').onclick = () => abrirCompra();
$('#btn-cp-add-item').onclick = () => $('#cp-itens').insertAdjacentHTML('beforeend', itemCompraHtml({}));
$('#modal-compra-close').onclick = $('#modal-compra-cancel').onclick = () => modalCompra.close();
$('#form-compra').onsubmit = e => {
  e.preventDefault();
  const itens = lerItensCompra();
  if (!itens.length) { showToast('Inclua ao menos um item na compra.'); return; }
  if (itens.some(i => !(i.qtd > 0))) { showToast('Informe o total de comprimidos/unidades de cada item.'); return; }
  const id = $('#cp-id').value || novoId('cp'), farmacia = $('#cp-farmacia').value.trim();
  const rec = { id, data: $('#cp-data').value, farmacia, numero: $('#cp-numero').value.trim(), total: numOuNull($('#cp-total').value), obs: $('#cp-obs').value.trim(), itens, updatedAt: new Date().toISOString() };
  const i = listaDe('compras').findIndex(c => c.id === id);
  if (i >= 0) state.compras[i] = rec; else state.compras.push(rec);
  garantirFarmacia(farmacia);
  itens.forEach(it => { if (it.descricaoNF && it.medId) registrarEquivalencia(it.descricaoNF, farmacia, it.medId); });
  aposMudarCompras(); modalCompra.close(); showToast('Compra salva.');
};

// Leitura da nota por IA (mesmo motor da receita: contagem, Cancelar, 45 s)
const NOTA_PROMPT = 'Você transcreve notas fiscais e cupons de farmácia (a foto pode estar girada). Responda em português do Brasil, somente JSON no esquema. Extraia o nome do estabelecimento (farmacia), a data da compra em AAAA-MM-DD (data), o número da nota (numero), o valor total pago (total, número com ponto decimal) e TODOS os produtos como itens: descricao exatamente como impressa, quantidade vendida (número) e valor (valor total da linha em reais, número com ponto decimal). Não trate descontos, taxas ou totais como itens. Campo ausente ou ilegível = string vazia. Não invente.';
const NOTA_SCHEMA = (() => {
  const S = { type: 'STRING' };
  const item = { type: 'OBJECT', properties: { descricao: S, quantidade: S, valor: S }, required: ['descricao', 'quantidade', 'valor'] };
  return { type: 'OBJECT', properties: { itens: { type: 'ARRAY', items: item }, data: S, farmacia: S, numero: S, total: S }, required: ['itens', 'data', 'farmacia', 'numero', 'total'] };
})();
function normalizarNota(x) {
  const t = k => String(x[k] || '').trim();
  const itens = (Array.isArray(x.itens) ? x.itens : []).filter(i => i && String(i.descricao || '').trim()).map(i => ({ descricao: String(i.descricao).trim(), quantidade: parseNum(i.quantidade), valor: parseNum(i.valor) }));
  if (!itens.length) throw new Error('Não identifiquei itens na nota. Confira se a foto está nítida e legível.');
  return { itens, data: /^\d{4}-\d{2}-\d{2}$/.test(t('data')) ? t('data') : '', farmacia: t('farmacia'), numero: t('numero'), total: parseNum(x.total) };
}
const chamarIANota = (arquivo, signal) => chamarIA(arquivo, signal, { prompt: NOTA_PROMPT, schema: NOTA_SCHEMA, pedido: 'Leia a nota fiscal e extraia a farmácia, a data e todos os itens.', normalizar: normalizarNota });
$('#btn-cp-ler-ia').onclick = () => iniciarLeituraIA({
  arquivo: $('#cp-arquivo').files[0], botao: $('#btn-cp-ler-ia'), cancelar: $('#btn-cp-cancelar-ia'), status: $('#cp-ia-status'), leitor: chamarIANota, rotulo: 'nota',
  aoConcluir: x => {
    [['cp-data', 'data'], ['cp-farmacia', 'farmacia'], ['cp-numero', 'numero']].forEach(([id, k]) => { if (x[k]) $('#' + id).value = x[k]; });
    if (x.total != null) $('#cp-total').value = x.total;
    $('#cp-itens').innerHTML = x.itens.map(i => {
      const eq = achaEquivalencia(i.descricao, x.farmacia || $('#cp-farmacia').value), por = inferirPorEmb(i.descricao), emb = i.quantidade || 1;
      return itemCompraHtml({ descricaoNF: i.descricao, medId: eq ? eq.medId : '', emb, porEmb: por, qtd: por ? emb * por : '', valor: i.valor });
    }).join('');
  }
});

// ---- Contagem de estoque
function abrirAjuste(medId) {
  $('#aj-med').innerHTML = opcoesMedCompra(medId).replace('<option value="">— sem vínculo —</option>', '');
  $('#aj-med').value = medId || (state.medicamentos[0] || {}).id || '';
  $('#aj-data').value = getHojeStr(); $('#aj-hora').value = hhmmDe(new Date()); $('#aj-qtd').value = ''; $('#aj-obs').value = '';
  modalAjuste.showModal();
}
$('#modal-ajuste-close').onclick = $('#modal-ajuste-cancel').onclick = () => modalAjuste.close();
$('#form-ajuste').onsubmit = e => {
  e.preventDefault();
  const qtd = numOuNull($('#aj-qtd').value);
  if (qtd == null || qtd < 0 || !$('#aj-med').value) { showToast('Informe o medicamento e a quantidade contada.'); return; }
  listaDe('ajustesEstoque').push({ id: novoId('aj'), medId: $('#aj-med').value, data: $('#aj-data').value, hora: $('#aj-hora').value || '00:00', qtd, obs: $('#aj-obs').value.trim(), updatedAt: new Date().toISOString() });
  aposMudarCompras(); modalAjuste.close(); showToast('Contagem registrada.');
};

// ---- Cadastros: adicionar
$('#btn-eq-add').onclick = () => {
  const d = $('#eq-desc').value.trim(), med = $('#eq-med').value;
  if (!d || !med) { showToast('Informe a descrição da nota e o medicamento.'); return; }
  registrarEquivalencia(d, $('#eq-farm').value.trim(), med);
  $('#eq-desc').value = ''; aposMudarCompras();
};
$('#btn-fm-add').onclick = () => {
  const n = $('#fm-nome').value.trim();
  if (!n) { showToast('Informe o nome da farmácia como aparece na nota.'); return; }
  if (farmaciaInfo(n)) { showToast('Esta farmácia já está cadastrada.'); return; }
  listaDe('farmacias').push({ id: novoId('f'), nome: n, apelido: $('#fm-apelido').value.trim(), sigla: $('#fm-sigla').value.trim(), updatedAt: new Date().toISOString() });
  ['fm-nome', 'fm-apelido', 'fm-sigla'].forEach(id => { $('#' + id).value = ''; }); aposMudarCompras();
};

// ---- Ações da tela
window.abrirModulo = nome => irParaModulo(nome);
window.novaCompraPara = medId => abrirCompra(null, medId);
window.contarEstoque = medId => abrirAjuste(medId);
window.editarCompra = id => { const c = listaDe('compras').find(x => x.id === id); if (c) abrirCompra(c); };
window.excluirCompra = id => customConfirm('Excluir compra', 'Excluir esta compra? O estoque dos medicamentos será recalculado sem ela.', () => { marcarRemovido(id); state.compras = listaDe('compras').filter(c => c.id !== id); aposMudarCompras(); });
window.excluirAjuste = id => customConfirm('Excluir contagem', 'Excluir esta contagem de estoque?', () => { marcarRemovido(id); state.ajustesEstoque = listaDe('ajustesEstoque').filter(a => a.id !== id); aposMudarCompras(); });
window.mudarEquivalencia = (id, medId) => { const e = listaDe('equivalenciasNF').find(x => x.id === id); if (e && medId) { e.medId = medId; e.updatedAt = new Date().toISOString(); aposMudarCompras(); } };
window.excluirEquivalencia = id => { marcarRemovido(id); state.equivalenciasNF = listaDe('equivalenciasNF').filter(e => e.id !== id); aposMudarCompras(); };
window.salvarFarmacia = (id, campo, valor) => { const f = listaDe('farmacias').find(x => x.id === id); if (f) { f[campo] = String(valor).trim(); f.updatedAt = new Date().toISOString(); aposMudarCompras(); } };
window.excluirFarmacia = id => customConfirm('Excluir farmácia', 'Excluir esta farmácia do cadastro? As compras já registradas continuam com o nome impresso na nota.', () => { marcarRemovido(id); state.farmacias = listaDe('farmacias').filter(f => f.id !== id); aposMudarCompras(); });
