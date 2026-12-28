// Tool pages: the ☆ Save button (hidden until this runs) and "recently viewed" for My Workspace. Both are kept on this device only
// (workspace-store.js); nothing is sent anywhere.
import { wireSaveButtons, addRecent } from './workspace-store.js?v=3724f0bf59';

const page = document.querySelector('[data-recent]');
if (page && /^[a-z0-9-]+$/.test(page.dataset.recent)) addRecent(page.dataset.recent);
wireSaveButtons(document);
