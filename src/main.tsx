import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

// iOS: al cerrar el teclado la página queda corrida más allá del final (sin barra
// de arriba y un hueco abajo) hasta que uno hace scroll. La devolvemos a su sitio.
const vv = window.visualViewport;
if (vv) {
  let alto = vv.height;
  const reacomodar = () => {
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const y = Math.min(window.scrollY, max);
    window.scrollTo(0, y + 1);
    requestAnimationFrame(() => window.scrollTo(0, y));
  };
  vv.addEventListener('resize', () => {
    if (vv.height > alto + 120) setTimeout(reacomodar, 60);
    alto = vv.height;
  });
  document.addEventListener('focusout', e => {
    if (!(e.target as HTMLElement).matches?.('input, textarea, select')) return;
    setTimeout(() => {
      if (!(document.activeElement as HTMLElement)?.matches?.('input, textarea, select')) reacomodar();
    }, 250);
  });
}

// abre sin red (sw.js): solo en producción, para que vite dev no sirva copias viejas
if ('serviceWorker' in navigator && location.hostname !== 'localhost') {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
