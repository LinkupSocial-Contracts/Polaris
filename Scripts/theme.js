/* Polaris theme preference. Isolated from auth and chat state. */
(() => {
  'use strict';
  const KEY = 'polaris-theme';
  const root = document.documentElement;
  const preference = window.matchMedia('(prefers-color-scheme: dark)');
  function read() { try { const v=localStorage.getItem(KEY); return ['light','dark'].includes(v)?v:null; } catch {return null;} }
  let saved=read();
  function apply(value) {
    root.dataset.theme=value;
    root.style.colorScheme=value;
    document.querySelectorAll('.polaris-theme-toggle').forEach(button => {
      const label = value==='dark' ? 'Switch to light mode' : 'Switch to dark mode';
      button.setAttribute('aria-label',label);
      button.setAttribute('title',label);
      button.setAttribute('aria-pressed',String(value==='dark'));
      button.querySelector('.theme-symbol').textContent=value==='dark'?'☀':'☾';
      button.querySelector('.theme-label').textContent=value==='dark'?'Light mode':'Dark mode';
    });
    document.querySelectorAll('meta[name="theme-color"]').forEach(meta => meta.content=value==='dark'?'#24232a':'#f0edf3');
  }
  apply(saved || (preference.matches?'dark':'light'));
  function mount() {
    const host=document.querySelector('.topbar-right') || document.querySelector('.brand');
    if (!host || host.querySelector('.polaris-theme-toggle')) return;
    const button=document.createElement('button');
    button.type='button';
    button.className='polaris-theme-toggle';
    button.innerHTML='<span class="theme-symbol" aria-hidden="true"></span><span class="theme-label"></span>';
    button.addEventListener('click',()=>{
      saved=root.dataset.theme==='dark'?'light':'dark';
      try {localStorage.setItem(KEY,saved);} catch {}
      apply(saved);
    });
    host.appendChild(button);
    apply(root.dataset.theme);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',mount,{once:true}); else mount();
  preference.addEventListener?.('change',()=>{if(!saved)apply(preference.matches?'dark':'light');});
})();
