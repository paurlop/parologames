// View layer: pure functions from plain data to HTML strings. No database or filesystem access here.
export { renderSplash, renderCatalog, renderGame, renderError, renderUpcoming, renderBuzon, renderBuzonInbox } from './public.js';
export { renderEnter, renderAccount, renderPrivacy } from './account.js';
export { renderLogin, renderAdminList, renderAdminForm } from './admin.js';
export { escapeHtml } from './_html.js';
