/// <reference lib="esnext" />
// The first import of the viewer (main.tsx): what the browser kept under the app's earlier name moves to the new one
// before any other module reads its settings (shared/rename.ts). The earlier cache of the data is dropped: the page
// reads the sheet again
import { EARLIER_NAME, migrateStorage } from '../../shared/rename';

try { migrateStorage(localStorage); } catch { /* private window: nothing was kept */ }
try { indexedDB.deleteDatabase(EARLIER_NAME); } catch { /* no IndexedDB */ }
