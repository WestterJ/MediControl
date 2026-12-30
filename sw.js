const CACHE_NAME = 'medicontrol-pwa-v3.5.0';
const APP_SHELL = ["./", "./index.html", "./manifest.webmanifest", "./css/app.css", "./css/tw.css", "./js/00-config.js", "./js/01-base.js", "./js/02-nuvem.js", "./js/03-auth.js", "./js/04-dados.js", "./js/05-medicamentos.js", "./js/06-doses.js", "./js/07-rotinas.js", "./js/08-notificacoes.js", "./js/09-inicio.js", "./js/10-historico.js", "./js/11-receita-ia.js", "./js/12-receitas.js", "./js/13-estoque.js", "./js/14-compras.js", "./js/15-navegacao.js", "./js/16-layout.js", "./js/17-versoes.js", "./js/99-main.js", "./js/pwa.js", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png"];
// supabase-config.js é do usuário: cache opcional (se faltar, a instalação não falha).
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL).then(() => cache.add('./supabase-config.js').catch(() => {}))).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('medicontrol-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => { const request=event.request; if(request.method!=='GET')return; const url=new URL(request.url); if(url.origin!==self.location.origin)return; event.respondWith(fetch(request).then(response=>{if(response&&response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));}return response;}).catch(()=>caches.match(request).then(cached=>cached||caches.match('./index.html')))); });

// 3.5.0: alerta enviado pela nuvem (função "lembretes" no Supabase), chega mesmo com o app fechado.
self.addEventListener('push', event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (_) { d = { texto: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.titulo || 'MediControl', {
    body: d.texto || '', tag: d.tag || 'medicontrol', renotify: false, requireInteraction: true,
    icon: './icons/icon-192.png', badge: './icons/icon-192.png', vibrate: [200, 100, 200]
  }));
});

self.addEventListener('notificationclick', event => { event.notification.close(); event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => { for (const c of list) { if ('focus' in c) return c.focus(); } return self.clients.openWindow('./'); })); });
