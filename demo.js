// Testumgebung mit erfundenen Daten. Wird nur auf localhost mit ?demo geladen, ohne Verbindung zu OneDrive.
globalThis.__DEMO = true;
const mk = (name, text, typ, t = '2026-12-20T10:00:00Z') => ({ blob: new Blob([text], { type: typ }), t, v: 1 });
const F = new Map(), O = new Set(['']);
const set = (p, x) => { F.set(p, x); const t = p.split('/'); while (t.length > 1) { t.pop(); O.add(t.join('/')); } };
const N = ['Unternehmensführung', 'Marketing', 'Projektmanagement', 'Qualität, Umwelt & Sicherheit', 'Personalwesen', 'Kommunikation & Sprachkompetenz', 'Finanzielle Führung & Rechnungswesen', 'Supply Chain Management', 'Informatik & Technologie', 'Organisationsgestaltung & -entwicklung'];
const M = N.map((name, i) => ({ id: String(i + 1).padStart(2, '0'), name, ordner: `M${i + 1}`, status: 'geplant', block: null, start: null, ende: null, faecher: [] }));
Object.assign(M[5], { status: 'aktiv', block: 1, faecher: [{ name: 'Kommunikation', ordner: 'Deutsch' }, { name: 'Englisch', ordner: 'English' }] });
set('_Dashboard/module.json', mk('', JSON.stringify({ version: 1, studium: { name: 'Test', start: '2027-02-01', blockMonate: 3 }, module: M }), 'application/json'));
set('_Dashboard/abgleich.json', mk('', JSON.stringify({ zeit: new Date().toISOString(), ok: true, kopiert: 2, dateien: 4, meldungen: ['Nicht lesbar: Kaputt.pdf'] }), 'application/json'));
set('M6/Deutsch/Lernstand.docx', mk('', 'x'.repeat(4e4)));
set('M6/Deutsch/Unterlagen/Skript_Gesprächsführung_mit_einem_sehr_langen_Namen_Teil_1.pdf', mk('', '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj trailer<</Root 1 0 R>>', 'application/pdf'));
set('M6/English/Uebungen/Irregular_Verbs.docx', mk('', 'x'.repeat(2e4)));
set('M6/English/Unterlagen/Unit_1.pptx', mk('', 'x'.repeat(3e6)));
set('M2/HWD/LF1 Skript.pptx', mk('', 'x'.repeat(3e4))); set('M2/Zusammenfassungen/Repetition_Marketing.docx', mk('', 'x'.repeat(2e4)));
set('M1/HWD/Recht/Skript Recht.pdf', mk('', 'x')); set('M1/HWD/Betriebswirtschaft/Skript 10.docx', mk('', 'x')); set('M1/HWD/Betriebswirtschaft/Skript 2.docx', mk('', 'x')); set('M6/Deutsch/HWD/Neu.docx', mk('', 'x', '', '2026-12-31T10:00:00Z'));
set('_Dashboard/suche/02.json', mk('', JSON.stringify({ version: 1, dateien: [{ pfad: 'M2/HWD/LF1 Skript.pptx', fach: 'Marketing', seiten: [['Folie 3', 'Der Marktanteil zeigt den eigenen Anteil am Marktvolumen.']] }] }), 'application/json'));
const bild = await (await fetch('icon-512.png')).blob(); set('M6/Deutsch/Notizen/Tafelbild.png', { blob: bild, t: '2026-12-22T08:00:00Z', v: 1 });
set('_Dashboard/suche/06.json', mk('', JSON.stringify({ version: 1, dateien: [
  { pfad: 'M6/Deutsch/Unterlagen/Skript_Gesprächsführung_mit_einem_sehr_langen_Namen_Teil_1.pdf', fach: 'Kommunikation', seiten: [['S. 1', 'Einleitung und Überblick'], ['S. 7', 'Das Kritikgespräch: Führungskräfte grüssen zuerst, dann nennen sie die Fakten. <img src=x onerror=alert(1)>']] },
  { pfad: 'M6/Deutsch/Notizen/Tafelbild.png', fach: 'Kommunikation', ocr: true, seiten: [['Foto', 'Harvard Konzept Führung']] }] }), 'application/json'));
const Q = { pfad: 'M6/Deutsch/Unterlagen/Skript_Gesprächsführung_mit_einem_sehr_langen_Namen_Teil_1.pdf', stelle: 'S. 7' };
set('_Dashboard/lernen/demo.json', mk('', JSON.stringify({ version: 1, id: 'D', titel: 'Demo', modul: '06', fach: 'Deutsch',
  karten: Array.from({ length: 13 }, (_, i) => ({ id: `D-${String(i).padStart(2, '0')}`, vorne: `Frage ${i}\nzweite Zeile`, hinten: `Antwort ${i} <b>x</b>`, quelle: Q })),
  tests: [{ id: 'D-T', titel: 'Demotest', hinweis: 'Erfunden', fragen: [
    { id: 'q1', typ: 'wahl', thema: 'A', frage: 'Was ist richtig?', optionen: ['ja', 'nein', 'vielleicht'], richtig: 0, erklaerung: 'Weil ja.', quelle: Q },
    { id: 'q2', typ: 'mehrfach', thema: 'A', frage: 'Welche zwei?', optionen: ['eins', 'zwei', 'drei'], richtig: [0, 2], erklaerung: 'Eins und drei.', quelle: Q },
    { id: 'q3', typ: 'luecke', thema: 'B', frage: "I ___ here.", richtig: ["don't work"], erklaerung: '', quelle: Q },
    { id: 'q4', typ: 'offen', thema: 'B', frage: 'Formuliere.', richtig: 'Beispiel.', erklaerung: 'Prüfe selber.', quelle: Q }] }] }), 'application/json'));
set('_Dashboard/lernen/kaputt.json', mk('', '{kaputt', 'application/json'));
const echt = globalThis.fetch.bind(globalThis), json = (d, s = 200) => new Response(JSON.stringify(d), { status: s });
const item = p => ({ id: 'id:' + p, name: p.split('/').pop(), webUrl: 'https://example.invalid/', ...(F.has(p) ? { size: F.get(p).blob.size, lastModifiedDateTime: F.get(p).t, eTag: 'v' + F.get(p).v, file: { mimeType: F.get(p).blob.type }, '@microsoft.graph.downloadUrl': 'demo:' + p } : { folder: { childCount: 1 } }) });
globalThis.__demo = { F, O };
let sitz = {};
globalThis.fetch = async (u, o = {}) => {
  u = String(u); if (u.startsWith('demo:')) return new Response(F.get(u.slice(5)).blob);
  if (u.startsWith('sitzung:')) { const s = sitz[u]; s.teile.push(o.body); const [, bis, n] = o.headers['Content-Range'].match(/-(\d+)\/(\d+)/); if (+bis + 1 < +n) return json({}, 202); set(s.p, { blob: new Blob(s.teile), t: new Date().toISOString(), v: 1 }); return json(item(s.p), 201); }
  if (!u.startsWith('https://graph.microsoft.com')) return echt(u, o);
  await new Promise(r => setTimeout(r, 60));
  const m = decodeURIComponent(u).match(/root:\/Studium\/?(.*?)(?::(\/.*))?$/), p = m[1].replace(/\/$/, ''), ak = m[2] ?? '';
  if (ak.startsWith('/children') && o.method === 'POST') { const q = [p, JSON.parse(o.body).name].filter(Boolean).join('/'); if (O.has(q)) return json({}, 409); O.add(q); return json({}, 201); }
  if (ak.startsWith('/children')) { if (!O.has(p)) return json({}, 404); return json({ value: [...F.keys(), ...O].filter(k => k && (k.includes('/') ? k.slice(0, k.lastIndexOf('/')) : '') === p).map(item) }); }
  if (ak.startsWith('/content')) { const a = F.get(p); if (a && ak.includes('conflictBehavior=fail')) return json({}, 409); if (o.headers['If-Match'] && a && o.headers['If-Match'] !== 'v' + a.v) return json({}, 412); set(p, { blob: new Blob([o.body]), t: new Date().toISOString(), v: (a?.v ?? 0) + 1 }); return json(item(p)); }
  if (ak.startsWith('/createUploadSession')) { const k = 'sitzung:' + p; sitz[k] = { p, teile: [] }; return json({ uploadUrl: k }); }
  return F.has(p) || O.has(p) ? json(item(p)) : json({}, 404);
};
