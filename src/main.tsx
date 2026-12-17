import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/index.css';
import { useGame } from './store/gameStore';
import { useUI } from './store/uiStore';

createRoot(document.getElementById('root')!).render(<App />);

// Отладочный/тестовый доступ к состоянию (используется e2e-тестами).
(window as unknown as { __UFO__: unknown }).__UFO__ = { useGame, useUI };
