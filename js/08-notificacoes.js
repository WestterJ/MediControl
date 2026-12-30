'use strict';
// Lembretes por notificação

// --- Lembretes locais por notificação do navegador ---
const NOTIF_ENABLED_KEY = 'med_notifications_enabled_v1';
const NOTIF_SENT_KEY = 'med_notifications_sent_v1';
let notificationTimer = null;
// 3.5.0: alertas com o app fechado. A chave pública identifica o MediControl para o serviço de push do navegador;
// a chave privada correspondente fica só na função "lembretes" do Supabase.
const VAPID_PUBLICA = 'BCxPBksgrf2OB8UlUA6McQwvq3VGOsuAiLTRDNsfLbmtbwtvGYUpsLM9MWddwW2v7BA_zDzUgbUYe2zvC2Cga-U';
const PUSH_OK_KEY = 'med_push_inscrito_v1';

function localDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function updateNotificationStatus() {
  const status = $('#notification-status');
  const enableButton = $('#btn-enable-notifications');
  const supported = 'Notification' in window;
  if (!supported) {
    status.textContent = 'Este navegador não oferece suporte a notificações. Abra o app no Chrome atualizado.';
    enableButton.disabled = true;
    enableButton.classList.add('opacity-50', 'cursor-not-allowed');
    return;
  }
  if (Notification.permission === 'denied') {
    status.textContent = 'Notificações bloqueadas. Altere a permissão do site nas configurações do navegador/celular.';
  } else if (Notification.permission === 'granted' && localStorage.getItem(NOTIF_ENABLED_KEY) === 'true') {
    status.textContent = '✅ Notificações ativadas neste dispositivo.';
  } else if (Notification.permission === 'granted') {
    status.textContent = 'Permissão concedida. Toque em “Ativar notificações” para habilitar os lembretes.';
  } else {
    status.textContent = 'Notificações ainda não autorizadas.';
  }
}

async function enableMedicationNotifications() {
  if (!('Notification' in window)) {
    showToast('Este navegador não suporta notificações.');
    updateNotificationStatus();
    return;
  }
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.protocol !== 'file:') {
    showToast('Abra o aplicativo em uma página HTTPS para ativar notificações.');
    return;
  }
  try {
    const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    if (permission !== 'granted') {
      showToast('Permissão de notificação não concedida. Confira as configurações do navegador.');
      updateNotificationStatus();
      return;
    }
    localStorage.setItem(NOTIF_ENABLED_KEY, 'true');
    updateNotificationStatus();
    checkMedicationNotifications();
    const nuvem = await inscreverAlertasNaNuvem();
    showToast(nuvem ? 'Lembretes ativados neste dispositivo, inclusive com o app fechado.' : 'Lembretes ativados neste dispositivo (só com o app aberto).');
  } catch (err) {
    showToast('Não foi possível ativar notificações: ' + (err.message || 'erro do navegador'));
  }
}

function sendMedicationNotification(title, body, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opcoes = { body, tag, icon: './icons/icon-192.png', badge: './icons/icon-192.png', vibrate: [200, 100, 200], renotify: false, requireInteraction: true };
  // No Android o Chrome só aceita notificações pelo service worker (new Notification() costuma falhar).
  const viaPagina = () => { try { const n = new Notification(title, opcoes); n.onclick = () => { window.focus(); n.close(); }; } catch (err) { console.warn('Falha ao exibir notificação:', err); } };
  if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(reg => reg.showNotification(title, opcoes)).catch(viaPagina); else viaPagina();
}

function checkMedicationNotifications() {
  if (localStorage.getItem(NOTIF_ENABLED_KEY) !== 'true' || !('Notification' in window) || Notification.permission !== 'granted') return;
  const now = new Date();
  const today = localDateString(now);
  let sent = {};
  try { sent = JSON.parse(localStorage.getItem(NOTIF_SENT_KEY) || '{}'); } catch (_) { sent = {}; }

  state.rotinas.forEach(rotina => {
    dosesDoDia(rotina, today).forEach(slot => {
      if (doseTomada(rotina, today, slot)) return;
      const [hour, minute] = String(slot || '').split(':').map(Number);
      if (!Number.isFinite(hour) || !Number.isFinite(minute)) return;
      const due = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
      const diffMs = now.getTime() - due.getTime();
      // Janela de 5 minutos evita avisos antigos ao reabrir o app horas depois.
      if (diffMs < 0 || diffMs > 5 * 60 * 1000) return;
      const sentKey = rotina.frequencia === 'horas' ? `${today}_${rotina.id}_${slot}` : `${today}_${rotina.id}`;
      if (sent[sentKey]) return;
      const med = state.medicamentos.find(m => m.id === rotina.medId);
      if (!med) return;
      sendMedicationNotification('Hora do medicamento 💊', `${med.nome} — ${med.dosagem}. Horário programado: ${slot}.`, sentKey);
      sent[sentKey] = new Date().toISOString();
      localStorage.setItem(NOTIF_SENT_KEY, JSON.stringify(sent));
    });
  });

  // Mantém somente registros recentes para evitar crescimento indefinido.
  const keys = Object.keys(sent);
  if (keys.length > 300) {
    const keep = {};
    keys.slice(-200).forEach(k => keep[k] = sent[k]);
    localStorage.setItem(NOTIF_SENT_KEY, JSON.stringify(keep));
  }
}

$('#btn-enable-notifications').onclick = enableMedicationNotifications;
$('#btn-test-push').onclick = testarAlertaNaNuvem;
$('#btn-test-notification').onclick = () => {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    showToast('Primeiro toque em “Ativar notificações” e permita o acesso.');
    return;
  }
  sendMedicationNotification('MediControl — teste', 'As notificações estão funcionando neste dispositivo.', 'medicontrol-test');
  showToast('Notificação de teste enviada.');
};

// Inscreve este aparelho para receber alertas da nuvem com o app fechado. Precisa: permissão concedida,
// suporte a push e estar conectado à conta (o alerta usa os dados da nuvem). Retorna true se ficou inscrito.
function base64ParaBytes(b64) {
  const s = (b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
function tipoAparelho() {
  const ua = navigator.userAgent || '';
  return /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iPhone/iPad' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : 'Outro';
}
async function inscreverAlertasNaNuvem() {
  const st = $('#push-status');
  const msg = t => { if (st) st.textContent = t; };
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) { msg('Alertas com o app fechado: este navegador não oferece suporte. No iPhone, instale o app na tela inicial.'); return false; }
  if (!('Notification' in window) || Notification.permission !== 'granted' || localStorage.getItem(NOTIF_ENABLED_KEY) !== 'true') { msg('Alertas com o app fechado: ative as notificações acima.'); return false; }
  if (!supabaseClient || !supabaseUser) { msg('Alertas com o app fechado: entre na sua conta para ativar.'); return false; }
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ParaBytes(VAPID_PUBLICA) });
    const j = sub.toJSON();
    const { error } = await supabaseClient.rpc('push_registrar', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_aparelho: tipoAparelho(), p_app: 'medi' });
    if (error) throw error;
    localStorage.setItem(PUSH_OK_KEY, new Date().toISOString());
    msg('✅ Alertas com o app fechado ativos neste aparelho (enviados pela nuvem no horário de cada dose).');
    return true;
  } catch (err) {
    console.warn('Inscrição de push falhou:', err);
    msg('Alertas com o app fechado: não foi possível ativar (' + (err.message || 'erro do navegador') + '). Os avisos com o app aberto continuam.');
    return false;
  }
}
// Chamada ao entrar na conta e na abertura do app: renova a inscrição (o navegador pode trocá-la).
function sincronizarAlertasNaNuvem() { if (localStorage.getItem(NOTIF_ENABLED_KEY) === 'true') inscreverAlertasNaNuvem(); }

async function testarAlertaNaNuvem() {
  if (!supabaseClient || !supabaseUser) { showToast('Entre na sua conta para testar o alerta pela nuvem.'); return; }
  if (!(await inscreverAlertasNaNuvem())) { showToast('Ative as notificações neste aparelho primeiro.'); return; }
  try {
    const { data, error } = await supabaseClient.functions.invoke('lembretes', { body: { acao: 'teste' } });
    if (error) throw error;
    showToast(data && data.ok ? 'Alerta enviado pela nuvem. Se quiser, feche o app: ele chega em instantes.' : 'Não foi possível enviar: ' + ((data && data.erro) || 'erro'));
  } catch (err) { showToast('Não foi possível enviar o teste: ' + (err.message || 'erro')); }
}

function startMedicationNotificationChecks() {
  updateNotificationStatus();
  if (!supabaseUser) inscreverAlertasNaNuvem(); // mostra o estado; ao entrar na conta, sincronizarAlertasNaNuvem() renova
  if (notificationTimer) clearInterval(notificationTimer);
  checkMedicationNotifications();
  notificationTimer = setInterval(checkMedicationNotifications, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkMedicationNotifications();
  });
  window.addEventListener('focus', checkMedicationNotifications);
}
