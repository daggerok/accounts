/// <reference lib="esnext" />
// first: it moves what was stored under the app's earlier name, before the modules below read their settings
import './app/rename-boot';
import { createRoot } from 'react-dom/client';
import { startData } from './app/data';
import './app/logins';
import { autoConnectGoogle } from './app/google';
import { App } from './ui/App';
import { revealScrollbars } from './ui/scrollbars';

startData();
revealScrollbars(document);
autoConnectGoogle();
createRoot(document.getElementById('root')!).render(<App />);
