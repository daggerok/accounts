/// <reference lib="esnext" />
// first: it moves what was stored under the app's earlier name, before the modules below read their settings
import './app/rename-boot';
import { applyTextScale, textScale } from './app/text-scale';
import { createRoot } from 'react-dom/client';
import { startData } from './app/data';
import './app/logins';
import { trackKeys } from './app/focus';
import { autoConnectGoogle } from './app/google';
import { langReady } from './app/i18n';
import { startNumberMotion } from './app/number-motion-dom';
import { App } from './ui/App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { revealScrollbars } from './ui/scrollbars';

startData();
revealScrollbars(document);
trackKeys(document);
autoConnectGoogle();
// a saved Russian waits for its lines (their own chunk, review PERF1), so the first draw is already in Russian
// the saved text size is on <html> before the first draw (app/text-scale.ts)
applyTextScale(textScale.get());
void langReady().then(() => {
  createRoot(document.getElementById('root')!).render(<ErrorBoundary resetKey="root"><App /></ErrorBoundary>);
  startNumberMotion();
});
