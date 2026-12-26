// Karteikarten und Probetests. Inhalte: Studium/_Dashboard/lernen/*.json (am PC erstellt). Lernstand: Studium/_Dashboard/lernstand.json.
import * as g from './graph.js';
import { heute } from './planung.js';

const ORDNER = '_Dashboard/lernen', STAND = '_Dashboard/lernstand.json', LEER = { version: 1, karten: {}, tests: [] }, WARTE = 'lern-warteschlange';
export const ABSTAND = [1, 3, 7, 14, 30, 60, 120]; // Tage bis zur nächsten Wiederholung je Stufe
const SATZ_ABSTAND = [1, 7, 21, 60, 120]; // Sätze kommen seltener wieder, dafür kommen mehr neue.
const abstand = id => id.includes(':') ? SATZ_ABSTAND : ABSTAND;
export const NEU_PRO_TAG = 10; // pro Fach
export const SAETZE_PRO_TAG = 3; // neue Sätze pro Tag und Übungsart
export const defekt = [];
let saetze = [], S = structuredClone(LEER), warten = [], laeuft = null;

const plusTage = (s, n) => new Date(Date.parse(s + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10);
const merkeWarten = () => { try { localStorage.setItem(WARTE, JSON.stringify(warten)); } catch { /* privater Modus */ } };

export async function laden() {
  await laeuft?.catch(() => {}); // Zuerst fertig speichern, sonst käme ein alter Stand zurück.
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
  if (k?.kz >= o.zeit) return;
  // Klasse: Gewusst eine hinauf (pro Tag höchstens einmal, die erste Antwort gibt «Gut»), Unsicher eine hinunter bis «Genügend», Nicht gewusst «Ungenügend».
  const vor = note(k), nach = o.wert === 0 ? 0 : o.wert === 1 ? (vor == null ? 1 : vor > 1 ? vor - 1 : vor) : vor == null ? 2 : k.auf === o.tag ? vor : Math.min(3, vor + 1), auf = o.wert === 2 && nach > (vor ?? -1) ? o.tag : k?.auf;
  if (o.frei && o.wert === 2 && k?.stufe > 0 && k.faellig > o.tag) { s.karten[o.id] = { ...k, note: nach, auf, kz: o.zeit }; return; } // Frei geübt vor dem Termin: Der Termin bleibt, nur die Klasse kann steigen.
  const tage = abstand(o.id), alt = k?.stufe ?? 0, stufe = o.wert === 2 ? Math.min(alt + 1, tage.length - 1) : o.wert === 1 ? Math.max(0, alt - 1) : 0;
  s.karten[o.id] = { stufe, faellig: plusTage(o.tag, tage[stufe]), zuletzt: o.zeit, erst: k?.erst ?? (o.frei ? 'frei' : o.tag), n: (k?.n ?? 0) + 1, falsch: (k?.falsch ?? 0) + (o.wert === 0 ? 1 : 0), note: nach, auf };
}
/** Wie gut etwas sitzt: 0 bis 3 wie KLASSEN, null = noch nie abgefragt. Stände von früher ohne Klasse werden aus dem Abstand geschätzt. */
export const KLASSEN = ['Ungenügend', 'Genügend', 'Gut', 'Sehr gut'];
const note = k => !k ? null : k.note ?? (k.stufe >= 2 ? 3 : k.stufe === 1 ? 2 : k.falsch ? 0 : 1);
export const klasse = id => note(S.karten[id]);
export function nachKlasse(alle) { const klassen = [[], [], [], []], neu = []; for (const k of alle) { const n = klasse(k.id); (n == null ? neu : klassen[n]).push(k); } return { klassen, neu }; }
/** Runde nur aus einer Klasse: zuerst, was am längsten nicht mehr dran war. */
export function klassenRunde(alle, kl, n) { const zeit = k => Math.max(S.karten[k.id].zuletzt, S.karten[k.id].kz ?? 0); return alle.filter(k => klasse(k.id) === kl).sort((a, b) => zeit(a) - zeit(b)).slice(0, n); }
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
export const antwort = (id, wert, frei) => merken({ art: 'karte', id, wert, zeit: Date.now(), tag: heute(), ...(frei && { frei: true }) });
export const gelesen = pfad => S.gelesen?.[pfad]?.tag ?? null;
export const gelesenSetzen = (pfad, ja) => merken({ art: 'gelesen', pfad, tag: ja ? heute() : null, zeit: Date.now() });
export const faelligAm = id => S.karten[id]?.faellig;
/** Was heute schon gelernt wurde, für die Restzeit im Lernplan. */
export function heuteGemacht() {
  const hwd = new Set(freiwillige().flatMap(s => (s.karten ?? []).map(k => k.id)));
  const h = heute(), tag = z => new Date(z - new Date(z).getTimezoneOffset() * 6e4).toISOString().slice(0, 10), alle = Object.entries(S.karten).filter(([id, x]) => !hwd.has(id) && tag(x.zuletzt) === h), k = alle.filter(([id]) => !id.includes(':')).map(x => x[1]), s = alle.filter(([id]) => id.includes(':')).map(x => x[1]);
  return { satzNeu: s.filter(x => x.erst === h).length, satzWiederholt: s.filter(x => x.erst !== h).length, neu: k.filter(x => x.erst === h).length, wiederholt: k.filter(x => x.erst !== h).length, fragen: S.tests.filter(t => t.tag === h && !test(t.test)?.freiwillig).reduce((s, t) => s + t.max, 0), texte: S.tests.filter(t => t.tag === h && test(t.test)?.art).length, schreibzeit: S.tests.filter(t => t.tag === h).reduce((s, t) => s + (test(t.test)?.minuten ?? 0), 0), dokumente: Object.entries(S.gelesen ?? {}).filter(([p, x]) => x.tag === h && !hwdDokument(p)).length };
}
export const testSpeichern = erg => merken({ art: 'test', erg });

// Sätze mit «freiwillig» sind die Auffrischung aus dem HWD: Sie zählen nie für Lernplan und Fortschritt.
export const freiwillige = (m, f) => saetze.filter(s => s.freiwillig && (m === undefined || s.modul === m) && (f === undefined || (s.fach ?? '') === f));
export const hwdDokument = pfad => /^(HWD|Repetition)[-_]/.test(pfad.split('/').pop());
const passt = (m, f) => s => !s.freiwillig && s.modul === m && (f === undefined || (s.fach ?? '') === (f ?? ''));
export const karten = (m, f) => saetze.filter(passt(m, f)).flatMap(s => s.stufe ? (s.karten ?? []).map(k => ({ ...k, stufe: s.stufe })) : s.karten ?? []); // stufe: A2, B1 oder B2
export const tests = (m, f) => saetze.filter(passt(m, f)).flatMap(s => s.tests ?? []).filter(t => !t.art);
/** Prüfungsaufgaben: Tests mit art «lesen», «hoeren», «sprache» oder «schreiben». */
export const texte = (m, f) => saetze.filter(passt(m, f)).flatMap(s => (s.tests ?? []).filter(t => t.art).map(t => ({ ...t, stufe: s.stufe })));
/** Der nächste Text einer Art ist der erste noch nie gemachte, sonst der am längsten zurückliegende. */
export function textStand(m, f, art) {
  const alle = texte(m, f).filter(t => t.art === art).map(t => ({ ...t, letzter: resultate(t.id)[0] }));
  const naechster = alle.find(t => !t.letzter) ?? [...alle].sort((a, b) => a.letzter.zeit - b.letzter.zeit)[0], inStufe = alle.filter(t => t.stufe === naechster?.stufe);
  return { alle, naechster, stufe: naechster?.stufe, stufeGemacht: inStufe.filter(t => t.letzter).length, stufeTotal: inStufe.length };
}
export const test = id => { for (const s of saetze) { const t = s.tests?.find(t => t.id === id); if (t) return { ...t, modul: s.modul, fach: s.fach, stufe: s.stufe, freiwillig: !!s.freiwillig }; } };
export const resultate = id => S.tests.filter(t => t.test === id).sort((a, b) => b.zeit - a.zeit);

/** Sprachübungen aus ganzen Sätzen. Jeder Satz hat je Übungsart einen eigenen Lernstand (id mit «:en», «:de», «:sp»). */
export function uebung(m, f, art) {
  const l = saetze.filter(passt(m, f)), s = l.flatMap(x => x.saetze ?? []), stufe = new Map(l.flatMap(x => [...(x.saetze ?? []), ...(x.sprechfragen ?? [])].map(y => [y.id, x.stufe]))), basis = x => ({ id: `${x.id}:${art}`, quelle: x.quelle, stufe: stufe.get(x.id) });
  if (art === 'en') return s.map(x => ({ ...basis(x), frage: x.de, loesungen: [x.en, ...(x.auchEn ?? [])], regel: x.regel }));
  // In jedem Satzpaket um die Hälfte versetzt, damit nicht am gleichen Tag die eben gesehene Lösung abgefragt wird.
  if (art === 'de') { const versetzt = l.flatMap(({ saetze: p = [] }) => { const n = Math.floor(p.length / 2); return [...p.slice(n), ...p.slice(0, n)]; }); return versetzt.map(x => ({ ...basis(x), frage: x.en, loesungen: [x.de, ...(x.auchDe ?? [])] })); }
  return l.flatMap(({ saetze: p = [], sprechfragen: q = [] }) => { // Die Fragen gleichmässig unter die Sätze mischen.
    const fragen = q.map(x => ({ ...basis(x), satz: x.en, deutsch: x.de, beispiel: x.beispiel })), schritt = Math.max(1, Math.floor(p.length / (q.length || 1)));
    return [...p.flatMap((x, i) => [{ ...basis(x), satz: x.en, deutsch: x.de }, ...((i + 1) % schritt ? [] : fragen.splice(0, 1))]), ...fragen];
  });
}
export const gewusst = alle => alle.filter(k => S.karten[k.id]?.stufe > 0).length;
/** Runde zum freien Üben: höchstens zur Hälfte, was noch nicht gewusst oder fällig ist, dann Neues der Reihe nach. Reicht das nicht, mehr Offenes und zuletzt Gewusstes. */
export function freieRunde(alle, n) {
  const h = heute(), z = k => S.karten[k.id], offen = k => z(k) && (!z(k).stufe || z(k).faellig <= h);
  const alt = f => alle.filter(k => z(k) && offen(k) === f).sort((a, b) => z(a).zuletzt - z(b).zuletzt), o = alt(true), halb = Math.ceil(n / 2);
  return [...o.slice(0, halb), ...alle.filter(k => !z(k)).slice(0, n - Math.min(halb, o.length)), ...o.slice(halb), ...alt(false)].slice(0, n);
}
export const uebersicht = (m, f) => stapelStand(karten(m, f), NEU_PRO_TAG);
export const uebungStand = (m, f, art) => stapelStand(uebung(m, f, art), SAETZE_PRO_TAG);
function stapelStand(alle, neuProTag) {
  const h = heute(), z = k => S.karten[k.id];
  const faellig = alle.filter(k => z(k) && z(k).faellig <= h).sort((a, b) => z(a).faellig.localeCompare(z(b).faellig));
  const platz = Math.max(0, neuProTag - alle.filter(k => z(k)?.erst === h).length), neu = alle.filter(k => !z(k));
  const naechste = alle.map(k => z(k)?.faellig).filter(d => d > h).sort()[0];
  const stufe = (neu[0] ?? alle.at(-1))?.stufe, inStufe = stufe ? alle.filter(k => k.stufe === stufe) : []; // Stufe der nächsten neuen Karte
  return { alle, gewusst: gewusst(alle), stufe, stufeGewusst: gewusst(inStufe), stufeTotal: inStufe.length, faellig, neu: neu.slice(0, platz), nochNeu: neu.length, sicher: alle.filter(k => abstand(k.id)[z(k)?.stufe] >= 14).length, naechste };
}

const glatt = s => String(s ?? '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/ß/g, 'ss').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ').trim().replace(/[.!]$/, '');
/** 1 = richtig, 0 = falsch, null = offene Frage, die man selber bewertet. */
export function bewerten(f, a) {
  if (f.typ === 'offen') return null;
  if (f.typ === 'luecke') return f.richtig.some(r => glatt(r) === glatt(a)) ? 1 : 0;
  const w = (Array.isArray(a) ? a : a == null ? [] : [a]).map(Number).sort().join();
  return w === [f.richtig].flat().sort().join() ? 1 : 0;
}
