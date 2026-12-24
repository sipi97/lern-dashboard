// Aufgaben und Termine. Gespeichert in Studium/_Dashboard/planung.json.
import * as g from './graph.js';

const DATEI = '_Dashboard/planung.json', LEER = { version: 1, aufgaben: [], termine: [] };
export const STATUS = { offen: 'Offen', arbeit: 'In Arbeit', erledigt: 'Erledigt' };
export const ARTEN = ['Prüfung', 'Test', 'Präsentation', 'Abgabe', 'Anderes'];
let P = LEER;

export async function laden() {
  P = await g.jsonLesen(DATEI).then(x => x.daten, e => { if (e.status === 404) return structuredClone(LEER); throw e; });
  return P;
}
export const stand = () => JSON.stringify(P);
export async function speichern(art, x) {
  P = await g.jsonAendern(DATEI, d => {
    const i = d[art].findIndex(y => y.id === x.id);
    if (i < 0) d[art].push(x); else d[art][i] = { ...d[art][i], ...x };
  }, LEER);
}
export async function loeschen(art, id) { P = await g.jsonAendern(DATEI, d => { d[art] = d[art].filter(y => y.id !== id); }, LEER); }

const p2 = n => String(n).padStart(2, '0');
export const heute = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
/** Ganze Tage von heute bis zum Datum, unabhängig von Uhrzeit und Sommerzeit. */
export const tage = s => Math.round((Date.parse(s + 'T00:00Z') - Date.parse(heute() + 'T00:00Z')) / 864e5);
export function wann(s) {
  const n = tage(s);
  return n === 0 ? 'heute' : n === 1 ? 'morgen' : n === -1 ? 'gestern' : n > 1 ? `in ${n} Tagen` : `vor ${-n} Tagen`;
}
const nach = (feld, r = 1) => (a, b) => r * (a[feld] ?? '9999').localeCompare(b[feld] ?? '9999') || (a.zeit ?? '').localeCompare(b.zeit ?? '') || a.titel.localeCompare(b.titel, 'de');

export const offene = filter => P.aufgaben.filter(a => a.status !== 'erledigt' && filter(a)).sort(nach('faellig'));
export const erledigte = filter => P.aufgaben.filter(a => a.status === 'erledigt' && filter(a)).sort((a, b) => (b.erledigtAm ?? '').localeCompare(a.erledigtAm ?? ''));
export const kommende = filter => P.termine.filter(t => t.datum >= heute() && filter(t)).sort(nach('datum'));
export const vergangene = filter => P.termine.filter(t => t.datum < heute() && filter(t)).sort(nach('datum', -1));
export const ohneResultat = t => t.datum < heute() && t.note == null && !t.resultat && ['Prüfung', 'Test'].includes(t.art);
