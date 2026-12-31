import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

/* Tela de Início/offline (v3.3.7): registra o SW no escopo absoluto do
   app em produção; fora do GitHub Pages (dev/preview) usa o caminho
   relativo da própria pasta. Falha de registro nunca trava o app. */
if ('serviceWorker' in navigator) {
  const prod = location.hostname === 'regesmassao.github.io';
  navigator.serviceWorker
    .register(prod ? '/salro-central/sw.js' : 'sw.js', prod ? { scope: '/salro-central/' } : undefined)
    .catch(() => { /* sem SW o app abre igual, só sem cópia offline */ });
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
