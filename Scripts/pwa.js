/* Register the app shell and honor Messages deep links from push notifications. */
(() => {
  'use strict';
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js', {scope:'./'}).catch(console.error));
  }
  function openLinkedPage() {
    if (location.hash === '#messages' && typeof window.navigateTo === 'function') window.navigateTo('messages');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',openLinkedPage,{once:true});
  else openLinkedPage();
  window.addEventListener('hashchange',openLinkedPage);
})();
