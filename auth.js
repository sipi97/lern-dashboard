// Anmeldung über Microsoft (Passwort und Authenticator-Code des eigenen Kontos).
import { CLIENT_ID, TENANT_ID } from './config.js';
const RECHTE = ['Files.ReadWrite'];
let pca, umleitung;

export async function start() {
  if (globalThis.__DEMO) return { username: 'demo' };
  if (!CLIENT_ID) throw new Error('Die Anmeldung ist noch nicht eingerichtet.');
  pca = new msal.PublicClientApplication({
    auth: { clientId: CLIENT_ID, authority: `https://login.microsoftonline.com/${TENANT_ID}`, redirectUri: new URL('./', location.href).href.split(/[?#]/)[0] },
    cache: { cacheLocation: 'localStorage' },
  });
  await pca.initialize();
  const r = await pca.handleRedirectPromise();
  const konto = r?.account ?? pca.getAllAccounts()[0];
  if (konto) pca.setActiveAccount(konto);
  return konto ?? null;
}

const merken = () => localStorage.getItem('war-angemeldet');
export const schonAngemeldetGewesen = () => !!merken();

export function anmelden() {
  // Nur ein Weiterleiten gleichzeitig; der Hinweis erspart meist die Eingabe der E-Mail.
  return umleitung ??= pca.loginRedirect({ scopes: RECHTE, loginHint: merken() || undefined });
}

export async function token() {
  if (globalThis.__DEMO) return 'demo';
  const konto = pca.getActiveAccount();
  if (konto) {
    localStorage.setItem('war-angemeldet', konto.username);
    try {
      return (await pca.acquireTokenSilent({ scopes: RECHTE, account: konto, cacheLookupPolicy: msal.CacheLookupPolicy.AccessTokenAndRefreshToken })).accessToken;
    } catch (e) { if (!navigator.onLine) throw new Error('Keine Internetverbindung.'); }
  }
  await anmelden();
  return new Promise(() => {}); // Seite wird weitergeleitet
}

export async function abmelden() {
  localStorage.removeItem('war-angemeldet');
  await pca.logoutRedirect({ account: pca.getActiveAccount() });
}
