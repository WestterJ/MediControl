'use strict';
// Carga do localStorage, backup JSON e reset

function loadLocalData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      LISTAS_ESTADO.forEach(k => { state[k] = parsed[k] || []; });
      state.removidos = parsed.removidos || {};
      if (parsed.restauradoEm) state.restauradoEm = parsed.restauradoEm; // v3.4.0: marca da última restauração
    }
  } catch(e) {}
  updateCloudStatusPill();
}

$('#btn-exportar-json').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); 
  a.download = `medicamentos_backup_${getHojeStr()}.json`;
  a.click();
  showToast("Backup exportado.");
};

$('#btn-importar-json').onclick = () => { $('#file-input-json').click(); };
$('#file-input-json').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = evt => {
    try {
      const parsed = JSON.parse(evt.target.result);
      if (parsed.medicamentos || parsed.rotinas) {
        LISTAS_ESTADO.forEach(k => { state[k] = parsed[k] || []; });
        saveCloud(); refreshAll(); showToast("Backup importado!");
      }
    } catch(err) { showToast("Arquivo inválido."); }
    e.target.value = '';
  };
  reader.readAsText(f);
};

$('#btn-resetar').onclick = () => {
  customConfirm('Apagar Dados', 'Apagar todos os medicamentos e rotinas? Esta ação não tem volta.', () => {
    state = Object.fromEntries(LISTAS_ESTADO.map(k => [k, []]));
    saveCloud(); refreshAll(); showToast("Todos os dados apagados.");
  });
};
