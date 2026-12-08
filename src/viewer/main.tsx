/// <reference lib="esnext" />
// first: it moves what was stored under the app's earlier name, before the modules below read their settings
import './app/rename-boot';
import { createRoot } from 'react-dom/client';
import { startData } from './app/data';
import './app/logins';
import { trackKeys } from './app/focus';
import { autoConnectGoogle } from './app/google';
import { App } from './ui/App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { revealScrollbars } from './ui/scrollbars';

startData();
revealScrollbars(document);
trackKeys(document);
autoConnectGoogle();
createRoot(document.getElementById('root')!).render(<ErrorBoundary resetKey="root"><App /></ErrorBoundary>);
