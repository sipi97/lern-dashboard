// Karteikarten und Probetests. Inhalte: Studium/_Dashboard/lernen/*.json (am PC erstellt). Lernstand: Studium/_Dashboard/lernstand.json.
import * as g from './graph.js';
import { heute } from './planung.js';

const ORDNER = '_Dashboard/lernen', STAND = '_Dashboard/lernstand.json', LEER = { version: 1, karten: {}, tests: [] }, WARTE = 'lern-warteschlange';
export const ABSTAND = [1, 3, 7, 14, 30, 60, 120]; // Tage bis zur nächsten Wiederholung je Stufe
export const NEU_PRO_TAG = 10; // pro Fach
export const defekt = [];
let saetze = [], S = structuredClone(LEER), warten = [], laeuft = null;

const plusTage = (s, n) => new Date(Date.parse(s + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10);
const merkeWarten = () => { try { localStorage.setItem(WARTE, JSON.stringify(warten)); } catch { /* privater Modus */ } };

export async function laden() {
  try { warten = JSON.parse(localStorage.getItem(WARTE)) ?? []; } catch { warten = []; }
  const [dateien, stand] = await Promise.all([g.alleDateien(ORDNER), g.jsonLesen(STAND).then(x => x.daten, e => { if (e.status === 404) return structuredClone(LEER); throw e; })]);
  defekt.length = 0;
  saetze = (await Promise.all(dateien.filter(d => d.name.endsWith('.json')).map(async d => {
    const t = await (await g.inhalt(d)).text();
    try { return JSON.parse(t); } catch { defekt.push(d.name); return null; }
  }))).filter(Boolean).sort((a, b) => a.id.localeCompare(b.id));
  S = stand; warten.forEach(o => anwenden(S, o));
  if (warten.length) senden().catch(() => {});
}
export const ungespeichert = () => warten.length;

/** Eine Antwort in den Lernstand eintragen. Doppeltes Eintragen derselben Antwort ändert nichts. */
function anwenden(s, o) {
  if (o.art === 'test') { if (!s.tests.some(t => t.id === o.erg.id)) s.tests.push(o.erg); return; }
  if (o.art === 'gelesen') { s.gelesen ??= {}; if (!(s.gelesen[o.pfad]?.zeit >= o.zeit)) s.gelesen[o.pfad] = { tag: o.tag, zeit: o.zeit }; return; }
  const k = s.karten[o.id];
  if (k && k.zuletzt >= o.zeit) return;
  const alt = k?.stufe ?? 0, stufe = o.wert === 2 ? Math.min(alt + 1, ABSTAND.length - 1) : o.wert === 1 ? Math.max(0, alt - 1) : 0;
  s.karten[o.id] = { stufe, faellig: plusTage(o.tag, ABSTAND[stufe]), zuletzt: o.zeit, erst: k?.erst ?? o.tag, n: (k?.n ?? 0) + 1, falsch: (k?.falsch ?? 0) + (o.wert === 0 ? 1 : 0) };
}
function merken(o) { warten.push(o); merkeWarten(); anwenden(S, o); return senden(); }
export function senden() {
  return laeuft ??= (async () => {
    try {
      while (warten.length) {
        const jetzt = [...warten], neu = await g.jsonAendern(STAND, s => jetzt.forEach(o => anwenden(s, o)), LEER);
        warten = warten.slice(jetzt.length); merkeWarten(); warten.forEach(o => anwenden(neu, o)); S = neu;
      }
    } finally { laeuft = null; }
  })();
}
export const antwort = (id, wert) => merken({ art: 'karte', id, wert, zeit: Date.now(), tag: heute() });
export const gelesen = pfad => S.gelesen?.[pfad]?.tag ?? null;
export const gelesenSetzen = (pfad, ja) => merken({ art: 'gelesen', pfad, tag: ja ? heute() : null, zeit: Date.now() });
export const faelligAm = id => S.karten[id]?.faellig;
/** Was heute schon gelernt wurde, für die Restzeit im Lernplan. */
export function heuteGemacht() {
  const h = heute(), tag = z => new Date(z - new Date(z).getTimezoneOffset() * 6e4).toISOString().slice(0, 10), k = Object.values(S.karten).filter(x => tag(x.zuletzt) === h);
  return { neu: k.filter(x => x.erst === h).length, wiederholt: k.filter(x => x.erst !== h).length, fragen: S.tests.filter(t => t.tag === h && !test(t.test)?.freiwillig).reduce((s, t) => s + t.max, 0), dokumente: Object.entries(S.gelesen ?? {}).filter(([p, x]) => x.tag === h && !hwdDokument(p)).length };
}
export const testSpeichern = erg => merken({ art: 'test', erg });

// Sätze mit «freiwillig» sind die Auffrischung aus dem HWD: Sie zählen nie für Lernplan und Fortschritt.
export const freiwillige = (m, f) => saetze.filter(s => s.freiwillig && (m === undefined || s.modul === m) && (f === undefined || (s.fach ?? '') === f));
export const hwdDokument = pfad => /^(HWD|Repetition)[-_]/.test(pfad.split('/').pop());
const passt = (m, f) => s => !s.freiwillig && s.modul === m && (f === undefined || (s.fach ?? '') === (f ?? ''));
export const karten = (m, f) => saetze.filter(passt(m, f)).flatMap(s => s.karten ?? []);
export const tests = (m, f) => saetze.filter(passt(m, f)).flatMap(s => s.tests ?? []);
export const test = id => { for (const s of saetze) { const t = s.tests?.find(t => t.id === id); if (t) return { ...t, modul: s.modul, fach: s.fach, freiwillig: !!s.freiwillig }; } };
export const resultate = id => S.tests.filter(t => t.test === id).sort((a, b) => b.zeit - a.zeit);

export function uebersicht(m, f) {
  const alle = karten(m, f), h = heute(), z = k => S.karten[k.id];
  const faellig = alle.filter(k => z(k) && z(k).faellig <= h).sort((a, b) => z(a).faellig.localeCompare(z(b).faellig));
  const platz = Math.max(0, NEU_PRO_TAG - alle.filter(k => z(k)?.erst === h).length), neu = alle.filter(k => !z(k));
  const naechste = alle.map(k => z(k)?.faellig).filter(d => d > h).sort()[0];
  return { alle, faellig, neu: neu.slice(0, platz), nochNeu: neu.length, sicher: alle.filter(k => z(k)?.stufe >= 3).length, naechste };
}

const glatt = s => String(s ?? '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/ß/g, 'ss').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ').trim().replace(/[.!]$/, '');
/** 1 = richtig, 0 = falsch, null = offene Frage, die man selber bewertet. */
export function bewerten(f, a) {
  if (f.typ === 'offen') return null;
  if (f.typ === 'luecke') return f.richtig.some(r => glatt(r) === glatt(a)) ? 1 : 0;
  const w = (Array.isArray(a) ? a : a == null ? [] : [a]).map(Number).sort().join();
  return w === [f.richtig].flat().sort().join() ? 1 : 0;
}
