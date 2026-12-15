'use strict';
// Estoque e previsão de compra: cálculo puro (sem DOM).
// Estoque de um medicamento = compras (state.compras[].itens) e contagens (state.ajustesEstoque) menos as doses previstas
// pelas rotinas (dosesDoDia × qtdPorDose). A contagem manual vale como o estoque real naquele momento.
const COMPRA_ANTECEDENCIA_PADRAO = 3;   // dias de folga antes de o estoque acabar (por medicamento: diasAntecedencia)
const ESTOQUE_HORIZONTE_DIAS = 400;

const listaDe = k => state[k] || (state[k] = []);
const hhmmDe = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
const numOuNull = v => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) ? n : null; };
const qtdPorDose = r => { const q = Number(r.qtdPorDose); return Number.isFinite(q) && q > 0 ? q : 1; };
const antecedenciaMed = m => { const n = Number(m && m.diasAntecedencia); return m && m.diasAntecedencia != null && Number.isFinite(n) && n >= 0 ? n : COMPRA_ANTECEDENCIA_PADRAO; };

// Doses (horário + quantidade de unidades) de todas as rotinas do medicamento em um dia.
function dosesDoMedNoDia(medId, dia) {
  const out = [];
  state.rotinas.forEach(r => {
    if (r.medId !== medId) return;
    const q = qtdPorDose(r);
    dosesDoDia(r, dia).forEach(h => out.push({ h: String(h).slice(0, 5), q }));
  });
  return out.sort((a, b) => a.h.localeCompare(b.h));
}

// Compras e contagens do medicamento até hoje, em ordem (no mesmo dia, a compra vem antes da contagem).
function eventosEstoque(medId, hoje) {
  const ev = [];
  listaDe('compras').forEach(c => (c.itens || []).forEach(it => {
    const q = Number(it.qtd);
    if (it.medId === medId && q > 0 && c.data && c.data <= hoje) ev.push({ data: c.data, tipo: 'compra', qtd: q });
  }));
  listaDe('ajustesEstoque').forEach(a => {
    if (a.medId === medId && a.data && a.data <= hoje && Number.isFinite(Number(a.qtd))) ev.push({ data: a.data, tipo: 'ajuste', qtd: Number(a.qtd), hora: a.hora || '00:00' });
  });
  return ev.sort((x, y) => x.data.localeCompare(y.data) || (x.tipo === y.tipo ? 0 : x.tipo === 'compra' ? -1 : 1));
}

// Quanto há agora: percorre os dias desde o primeiro registro, somando compras e descontando as doses já passadas.
function estoqueAgora(medId, hoje, hhmm) {
  const ev = eventosEstoque(medId, hoje);
  if (!ev.length) return null;
  let saldo = 0, i = 0;
  for (let d = ev[0].data; d <= hoje; d = adicionarDias(d, 1)) {
    let corte = '00:00';
    while (i < ev.length && ev[i].data === d) {
      const e = ev[i++];
      if (e.tipo === 'compra') saldo += e.qtd; else { saldo = e.qtd; corte = e.hora; }
    }
    dosesDoMedNoDia(medId, d).forEach(x => { if (x.h >= corte && (d < hoje || x.h <= hhmm)) saldo -= x.q; });
  }
  return saldo;
}

// Última compra do medicamento (mais recente): data, farmácia, valor do item e quantidade.
function ultimaCompraDe(medId) {
  let melhor = null;
  listaDe('compras').forEach(c => (c.itens || []).forEach(it => {
    if (it.medId !== medId) return;
    const k = String(c.data) + '|' + String(c.updatedAt || '');
    if (!melhor || k > melhor.k) melhor = { k, data: c.data, farmacia: c.farmacia || '', valor: numOuNull(it.valor), qtd: numOuNull(it.qtd), descricaoNF: it.descricaoNF || '' };
  }));
  return melhor;
}

// Previsão de um medicamento. status: ok | acabou | suficiente | sem-uso | sem-estoque.
function previsaoMedicamento(m, agora = new Date()) {
  const hoje = dataLocalStr(agora), hhmm = hhmmDe(agora), ant = antecedenciaMed(m);
  const base = { med: m, antecedencia: ant, ultima: ultimaCompraDe(m.id), estoque: null, status: 'sem-estoque', fimData: null, diasRestantes: null, dataCompra: null, diasParaCompra: null };
  const bruto = estoqueAgora(m.id, hoje, hhmm);
  if (bruto === null) return base;
  let saldo = Math.max(0, bruto), ultimaCoberta = null, consumo = false, esgotou = false;
  const out = { ...base, estoque: saldo, divergencia: bruto < -1e-6 };
  for (let k = 0; k <= ESTOQUE_HORIZONTE_DIAS && !esgotou; k++) {
    const d = adicionarDias(hoje, k);
    for (const x of dosesDoMedNoDia(m.id, d)) {
      if (k === 0 && x.h <= hhmm) continue;            // dose de hoje que já passou
      consumo = true;
      if (saldo + 1e-9 < x.q) { esgotou = true; break; }
      saldo -= x.q; ultimaCoberta = d;
    }
  }
  if (!consumo) return { ...out, status: 'sem-uso' };
  if (!esgotou) return { ...out, status: 'suficiente', fimData: ultimaCoberta, sobra: saldo };
  const fim = ultimaCoberta || hoje, dataCompra = adicionarDias(fim, -ant);
  return { ...out, status: ultimaCoberta ? 'ok' : 'acabou', fimData: fim, diasRestantes: diffDias(hoje, fim), dataCompra, diasParaCompra: diffDias(hoje, dataCompra) };
}

// Medicamentos com rotina ou com estoque registrado, do que precisa ser comprado primeiro ao que não precisa.
function previsoesCompra(agora = new Date()) {
  const hoje = dataLocalStr(agora);
  return state.medicamentos
    .filter(m => state.rotinas.some(r => r.medId === m.id) || eventosEstoque(m.id, hoje).length)
    .map(m => previsaoMedicamento(m, agora))
    .sort((a, b) => String(a.dataCompra || '9999').localeCompare(String(b.dataCompra || '9999')) || a.med.nome.localeCompare(b.med.nome));
}

// Semana de domingo a sábado (a mesma ordem dos dias da rotina semanal).
function limitesSemana(hoje) {
  const fimSemana = adicionarDias(hoje, 6 - diaDaSemana(hoje));
  return { fimSemana, iniProx: adicionarDias(fimSemana, 1), fimProx: adicionarDias(fimSemana, 7) };
}

// atrasada (data de compra já passou) | semana | proxima | depois | nenhum (não precisa comprar / sem dado)
function grupoCompra(p, hoje) {
  if (!p.dataCompra) return 'nenhum';
  const { fimSemana, fimProx } = limitesSemana(hoje);
  if (p.dataCompra < hoje) return 'atrasada';
  if (p.dataCompra <= fimSemana) return 'semana';
  return p.dataCompra <= fimProx ? 'proxima' : 'depois';
}
