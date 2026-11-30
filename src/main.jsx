import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import App from './App.jsx';
import { audio } from './core/audio.js';
import './styles/tokens.css';
import './styles/app.css';
import './styles/arena.css';
import './styles/stations.css';

createRoot(document.getElementById('root')).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
);

window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

// Offline support + installability, production builds only (keeps dev hot-reload clean).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
}
