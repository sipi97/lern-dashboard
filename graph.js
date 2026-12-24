// Zugriff auf die Dateien im OneDrive (Microsoft Graph). Alle Pfade sind relativ zum Ordner «Studium».
import { WURZEL } from './config.js';
import { token } from './auth.js';
const G = 'https://graph.microsoft.com/v1.0/me/drive';

const pfadUrl = p => `${G}/root:/${[WURZEL, ...p.split('/').filter(Boolean)].map(encodeURIComponent).join('/')}`;

async function anfrage(url, opt = {}, versuch = 0) {
  let r;
  try { r = await fetch(url, { ...opt, cache: 'no-store', headers: { ...opt.headers, Authorization: `Bearer ${await token()}` } }); }
  catch (e) { throw new Error(navigator.onLine ? `Verbindung zu OneDrive fehlgeschlagen (${e.message})` : 'Keine Internetverbindung.'); }
  if ((r.status === 429 || r.status === 503) && versuch < 3) {
    await new Promise(f => setTimeout(f, 1000 * Math.min(20, +r.headers.get('Retry-After') || 2)));
    return anfrage(url, opt, versuch + 1);
  }
  if (!r.ok) {
    const e = new Error(`OneDrive meldet Fehler ${r.status}`); e.status = r.status;
    if (r.status === 403) e.message = 'OneDrive verweigert den Zugriff. Ist die Freigabe in Microsoft Entra erteilt?';
    if (r.status === 507) e.message = 'Dein OneDrive ist voll.';
    throw e;
  }
  return r;
}
const js = async (url, opt) => (await anfrage(url, opt)).json();

export const eintrag = p => js(pfadUrl(p));

export async function liste(p) {
  let url = `${pfadUrl(p)}:/children?$top=200`; const aus = [];
  while (url) { const r = await js(url); aus.push(...r.value); url = r['@odata.nextLink']; }
  return aus;
}

/** Alle Dateien unterhalb eines Ordners; fehlende Ordner gelten als leer. */
export async function alleDateien(p) {
  let kinder;
  try { kinder = await liste(p); } catch (e) { if (e.status === 404) return []; throw e; }
  const teile = await Promise.all(kinder.map(k => k.folder ? (k.folder.childCount ? alleDateien(`${p}/${k.name}`) : []) : [{ ...k, pfad: `${p}/${k.name}` }]));
  return teile.flat();
}

export async function inhalt(item) {
  const u = item['@microsoft.graph.downloadUrl'];
  const r = await fetch(u, { cache: 'no-store' }).catch(() => null);
  if (r?.ok) return r.blob();
  // Der Link läuft nach etwa einer Stunde ab: frisch holen.
  const neu = await js(`${G}/items/${item.id}`);
  const r2 = await fetch(neu['@microsoft.graph.downloadUrl'], { cache: 'no-store' });
  if (!r2.ok) throw new Error('Datei konnte nicht geladen werden.');
  return r2.blob();
}

export async function jsonLesen(p) {
  const it = await eintrag(p);
  return { daten: JSON.parse(await (await inhalt(it)).text()), etag: it.eTag };
}

/** Liest den neusten Stand, wendet die Änderung an und speichert. Ändert inzwischen ein anderes Gerät, wird wiederholt. */
export async function jsonAendern(p, fn, leer) {
  for (let i = 0; i < 4; i++) {
    // Mit «leer» wird eine noch fehlende Datei angelegt.
    const { daten, etag } = await jsonLesen(p).catch(e => { if (e.status === 404 && leer) return { daten: structuredClone(leer) }; throw e; });
    fn(daten);
    try {
      await anfrage(`${pfadUrl(p)}:/content${etag ? '' : '?@microsoft.graph.conflictBehavior=fail'}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...(etag && { 'If-Match': etag }) }, body: JSON.stringify(daten) });
      return daten;
    } catch (e) { if (e.status !== 412 && e.status !== 409) throw e; }
  }
  throw new Error('Speichern nicht möglich, weil die Datei gerade anderswo geändert wird. Versuch es nochmals.');
}

export async function ordnerAnlegen(p) {
  const teile = p.split('/').filter(Boolean); let da = '';
  for (const t of teile) {
    try {
      await anfrage(da ? `${pfadUrl(da)}:/children` : `${pfadUrl('')}:/children`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: t, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }) });
    } catch (e) { if (e.status !== 409) throw e; }
    da += (da ? '/' : '') + t;
  }
}

const STUECK = 10 * 327680; // rund 3 MB, muss ein Vielfaches von 320 KiB sein
export async function hochladen(ordner, name, datei, fortschritt = () => {}) {
  const ziel = `${pfadUrl(`${ordner}/${name}`)}:`;
  if (datei.size <= STUECK) { const r = await js(`${ziel}/content?@microsoft.graph.conflictBehavior=rename`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: datei }); fortschritt(1); return r; }
  const { uploadUrl } = await js(`${ziel}/createUploadSession`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'rename' } }) });
  for (let von = 0; von < datei.size;) {
    const bis = Math.min(von + STUECK, datei.size); let r;
    for (let i = 0; ; i++) {
      r = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Range': `bytes ${von}-${bis - 1}/${datei.size}` }, body: datei.slice(von, bis) }).catch(() => null);
      if (r?.ok) break;
      if (i >= 3) throw new Error('Upload abgebrochen. Versuch es nochmals.');
      await new Promise(f => setTimeout(f, 1500 * (i + 1)));
    }
    von = bis; fortschritt(von / datei.size);
    if (von === datei.size) return r.json();
  }
}
