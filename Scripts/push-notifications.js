/* Opt-in browser push for incoming direct_messages only. Requires existing Polaris PWA service worker. */
(() => {
  'use strict';
  // Replace with the public VAPID key generated during setup (not a secret).
  const VAPID_PUBLIC_KEY = 'BEtPMirMPawsPzhI9TcM5qWY76Br4ypkd_8HbA6x-Ws6qmN2nLhzz8KeteW0vRjyvItVGJ3l5OcuA_6GW-6aFTA';
  const supabase = window.supabaseClient;
  if (!supabase || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'polaris-push-button';
  button.textContent = 'Enable message alerts';
  button.hidden = true;
  let userId = null;
  const decodeKey = base64 => {
    const padded = base64.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(base64.length/4)*4,'=');
    const raw = atob(padded);
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  };
  async function saveSubscription(subscription, id) {
    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error('Invalid push subscription');
    const {error} = await supabase.from('push_subscriptions').upsert({
      endpoint:json.endpoint,user_id:id,p256dh:json.keys.p256dh,auth_key:json.keys.auth,updated_at:new Date().toISOString()
    },{onConflict:'endpoint'});
    if (error) throw error;
  }
  async function update() {
    const {data:{user}} = await supabase.auth.getUser();
    userId = user?.id || null;
    button.hidden = !userId || Notification.permission === 'denied';
    if (!userId) return;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub && Notification.permission === 'granted') {
      await saveSubscription(sub,userId);
      button.textContent = 'Message alerts enabled';
    } else button.textContent = 'Enable message alerts';
  }
  button.addEventListener('click',async () => {
    if (!userId || !VAPID_PUBLIC_KEY || VAPID_PUBLIC_KEY.startsWith('REPLACE_')) {
      button.textContent = 'Configure VAPID key first'; return;
    }
    button.disabled = true;
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { button.textContent='Notifications not allowed'; return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeKey(VAPID_PUBLIC_KEY)});
      const {data:{user}} = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in first');
      await saveSubscription(sub,user.id);
      button.textContent = 'Message alerts enabled';
    } catch (error) {
      console.error('Push setup failed',error);
      button.textContent = 'Retry message alerts';
    } finally { button.disabled = false; }
  });
  function mount() {
    const host = document.querySelector('.topbar-right') || document.querySelector('#sidebar-footer');
    if (!host) return;
    host.appendChild(button);
    update().catch(console.error);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',mount,{once:true}); else mount();
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      userId = null;
      button.hidden = true;
      // Stop notifications to a device after logout, including on shared devices.
      navigator.serviceWorker.getRegistration().then(reg => reg?.pushManager.getSubscription()).then(sub => sub?.unsubscribe()).catch(console.error);
      return;
    }
    setTimeout(() => update().catch(console.error),0);
  });
  navigator.serviceWorker.addEventListener('message', event => {
    if (event.data?.type === 'POLARIS_OPEN_MESSAGES' && typeof window.navigateTo === 'function') window.navigateTo('messages');
  });
})();
