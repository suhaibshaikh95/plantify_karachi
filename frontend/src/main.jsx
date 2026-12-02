// Entry point: clears stale browser caches and mounts the React app immediately.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/global.css';

if (typeof window !== 'undefined') {
  try {
    window.sessionStorage?.clear();
  } catch {
    // ignore storage errors
  }
  if ('caches' in window) {
    window.caches.keys().then((keys) => keys.forEach((k) => window.caches.delete(k))).catch(() => {});
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
