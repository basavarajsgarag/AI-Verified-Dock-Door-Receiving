import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import {
  applyAppearanceToDocument,
  loadSavedAppearanceSettings,
} from './engine/appearanceSettings';
import './index.css';

applyAppearanceToDocument(loadSavedAppearanceSettings());

createRoot(document.getElementById('root')!).render(<App />);
