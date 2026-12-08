import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import App from './App.jsx';
import { audio } from './core/audio.js';
import { initNative, isNative, isDesktop } from './core/native.js';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './styles/tokens.css';
import './styles/app.css';
import './styles/arena.css';
import './styles/stations.css';

initNative();

createRoot(document.getElementById('root')).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
);

window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

// Offline support + installability for the web build only (the native and desktop apps ship their files).
if (import.meta.env.PROD && !isNative && !isDesktop && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
}
