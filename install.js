'use strict';

const standalone=matchMedia('(display-mode: standalone)');
const hosted=location.protocol!=='file:' && window.isSecureContext;
let installPrompt, installed=false;

function showInstallInfo() {
  const hide=installed || standalone.matches || navigator.standalone===true;
  $('.install-slot button').hidden=hide || !hosted;
  const panel=$('#install-info');
  if(!panel) return;
  panel.hidden=hide;
  if(hide) return;
  const instructions=!hosted
    ? 'Open Paste Been on its HTTPS site to install it. If you move between sites, export a backup first.'
    : 'In Chrome or Edge, look for Install in the address bar or browser menu. On iPhone or iPad, use Share → Add to Home Screen in Safari.';
  panel.innerHTML='<h3>Install Paste Been</h3>'+(installPrompt
    ? btn('install','download','Install app','','standard',true)
    : '<p>'+instructions+'</p>');
}

async function installApp() {
  const prompt=installPrompt;
  if(!prompt) {
    if(!help.open) $('aside [data-do=help]').click();
    $('#install-info').scrollIntoView({block:'nearest'});
    return;
  }
  installPrompt=null;
  try {
    await prompt.prompt();
    installed=(await prompt.userChoice).outcome==='accepted' || installed;
  } catch {
    notify('Use the install option in your browser menu.');
  }
  showInstallInfo();
}

window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  installPrompt=event;
  showInstallInfo();
});
window.addEventListener('appinstalled',()=>{
  installed=true;
  installPrompt=null;
  showInstallInfo();
  notify('Paste Been installed');
});
standalone.addEventListener('change',showInstallInfo);
showInstallInfo();
if(hosted && 'serviceWorker' in navigator) {
  // Caching the app for offline use can wait until the page itself has loaded.
  const register=()=>navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{
    notify('Offline access is unavailable. Try reloading while online.');
  });
  if(document.readyState==='complete') register();
  else window.addEventListener('load',register,{once:true});
}
loadMarkdown();
