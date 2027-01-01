// Evernoon: install button and offline support, used only where the page runs as a web app.
'use strict';
const App = { ask: null, button() { // adds "Install app" to the title screen when the browser offers it
  const b = $('#title .bt'); if (!b || !b.children.length) return; const old = b.querySelector('[data-a=install]'); if (!App.ask) { if (old) old.remove(); return; } if (old) return;
  const n = el('button', 'cta alt', 'Install app'); n.dataset.a = 'install'; n.addEventListener('click', async e => { e.stopPropagation(); const q = App.ask; if (!q) return; App.ask = null; try { await q.prompt(); } catch (err) { } App.button(); }); b.append(n);
} };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); App.ask = e; App.button(); });
addEventListener('appinstalled', () => { App.ask = null; App.button(); });
// phones close apps without warning, so save whenever the game goes out of view
document.addEventListener('visibilitychange', () => { if (document.hidden && Game.playing && !Story.busy) saveGame(); });
try { if (location.protocol.startsWith('http') && window.top === window && navigator.serviceWorker) navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { }
