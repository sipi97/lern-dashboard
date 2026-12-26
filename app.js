import * as auth from './auth.js';
import * as g from './graph.js';
import * as plan from './planung.js';
import * as lern from './lernen.js';
import lernseiten from './lernseiten.js';
import planseiten, * as lernplan from './planseiten.js';

const DEMO = location.hostname === 'localhost' && location.search === '?demo';
const KAT = [['Eingang', 'Eingang'], ['Unterlagen', 'Unterlagen der Schule'], ['Buchseiten', 'Buchseiten'], ['Notizen', 'Notizen'],
  ['Zusammenfassungen', 'Zusammenfassungen'], ['Uebungen', 'Übungen'], ['Pruefungen', 'Prüfungen']];
const STATUS = { aktiv: 'Aktiv', geplant: 'Geplant', abgeschlossen: 'Abgeschlossen' };
const app = document.getElementById('app');
let D, abgleich, index; // Moduldaten, letzter Abgleich, Suchtexte
const dateienCache = new Map();

// ---------- Hilfen ----------
function h(tag, attr = {}, ...kinder) {
  const [name, ...kl] = tag.split('.'), e = document.createElement(name || 'div');
  if (kl.length) e.className = kl.join(' ');
  for (const [k, v] of Object.entries(attr ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat(9).filter(x => x != null && x !== false));
  return e;
}
const tag = s => s ? new Date(s + 'T12:00') : null;
const datum = d => d ? d.toLocaleDateString('de-CH', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const monat = d => d.toLocaleDateString('de-CH', { month: 'short', year: '2-digit' });
const iso = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const groesse = b => b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : `${(b / 1e6).toFixed(1)} MB`;
const glatt = s => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const tageBis = d => Math.ceil((d - new Date()) / 864e5);
const mod = id => D.module.find(m => m.id === id);
const faecher = m => m.faecher.length ? m.faecher.map(f => ({ name: f.name, pfad: `${m.ordner}/${f.ordner}` })) : [{ name: m.name, pfad: m.ordner }];

function meldung(text, fehler) {
  document.querySelector('.meldung')?.remove();
  const m = h('div.meldung', { role: fehler ? 'alert' : 'status', onclick: () => m.remove() }, text);
  if (fehler) m.classList.add('fehler');
  document.body.append(m); setTimeout(() => m.remove(), fehler ? 9000 : 3500);
}
const versuch = fn => async (...a) => { try { return await fn(...a); } catch (e) { console.error(e); meldung(e.message, true); } };

const lernUI = lernseiten({ h, meldung, mod, module: () => D.module, neu: () => zeigen(), plan: () => planUI.lernplanSeite(),
  quelleOeffnen: versuch(async q => oeffnen({ ...await g.eintrag(q.pfad), pfad: q.pfad }, q.stelle)) });

const moduleAendern = async fn => { D = await g.jsonAendern('_Dashboard/module.json', fn); dateienCache.clear(); index = null; };
const ordnerFuer = async m => { for (const f of faecher(m)) { await g.ordnerAnlegen(f.pfad); await Promise.all(KAT.map(([k]) => g.ordnerAnlegen(`${f.pfad}/${k}`))); } };
const planUI = planseiten({ h, meldung, versuch, mod, iso, datum, monat, module: () => D.module, dateien: p => dateien(p), oeffnen: d => oeffnen(d), auffrischen: () => auffrischen(), zeitraum: m => zeitraum(m), blockZeit: n => blockZeit(n), zeitText: m => zeitText(m), kurz: s => kurz(s),
  fenster: (...a) => fenster(...a), aufgabeBearbeiten: a => aufgabeBearbeiten(a), studium: () => fortschritt(), setModule: moduleAendern, ordnerAnlegen: ordnerFuer });

// ---------- Zeitstrahl ----------
function zeitraum(m) {
  if (m.start || m.ende) return [tag(m.start), tag(m.ende)];
  return m.block ? blockZeit(m.block) : [null, null];
}
function blockZeit(n) {
  const s = tag(D.studium.start), L = D.studium.blockMonate;
  const a = new Date(s.getFullYear(), s.getMonth() + (n - 1) * L, s.getDate(), 12);
  const b = new Date(s.getFullYear(), s.getMonth() + n * L, s.getDate() - 1, 12);
  return [a, b];
}
const zeitText = m => { const [a, b] = zeitraum(m); return a && b ? `${datum(a)} bis ${datum(b)}` : a ? `ab ${datum(a)}` : b ? `bis ${datum(b)}` : 'Zeitraum offen'; };

function zeitstrahl() {
  const n = Math.max(Math.ceil(D.module.length / 2), ...D.module.map(m => m.block ?? 0)), heute = new Date();
  const offen = D.module.filter(m => !m.block);
  return h('section.karte', {}, h('h2', {}, 'Zeitstrahl'),
    h('ol.strahl', {}, Array.from({ length: n }, (_, i) => {
      const [a, b] = blockZeit(i + 1), ms = D.module.filter(m => m.block === i + 1), jetzt = heute >= a && heute <= b;
      return h('li' + (jetzt ? '.jetzt' : heute > b ? '.vorbei' : ''), {},
        h('div.zeit', {}, `${monat(a)} – ${monat(b)}`, jetzt && h('b', {}, ' · heute')),
        ms.map(m => h(`a.stueck.${m.status}`, { href: `#/modul/${m.id}` }, m.name)),
        Array.from({ length: Math.max(0, 2 - ms.length) }, () => h('span.stueck.leer', {}, 'noch offen')));
    })),
    offen.length > 0 && h('p.leise', {}, `${offen.length} Module haben noch keinen Platz. Öffne ein Modul und wähle «Bearbeiten», sobald dein Stundenplan da ist.`));
}

function fortschritt() {
  const f = D.module.filter(m => m.status === 'abgeschlossen').length, a = D.module.filter(m => m.status === 'aktiv').length, n = D.module.length;
  return h('section.karte', {}, h('h2', {}, 'Ganzes Studium'),
    h('div.balken', { role: 'img', 'aria-label': `${f} von ${n} Modulen abgeschlossen, ${a} aktiv` },
      D.module.map((_, i) => h('i' + (i < f ? '.fertig' : i < f + a ? '.aktiv' : '')))),
    h('p', {}, h('b', {}, `${f} von ${n}`), ` Modulen abgeschlossen, ${a} aktiv`));
}

// ---------- Dateien ----------
async function dateien(pfad, neu) {
  if (neu || !dateienCache.has(pfad)) dateienCache.set(pfad, g.alleDateien(pfad).catch(e => { dateienCache.delete(pfad); throw e; }));
  return dateienCache.get(pfad);
}
const kategorie = (d, f) => { const r = d.pfad.slice(f.pfad.length + 1).split('/'); return r.length > 1 ? r[0] : ''; };
const endung = n => (n.match(/\.([^.]+)$/)?.[1] ?? '').toLowerCase();
const ART = { pdf: 'PDF', doc: 'Word', docx: 'Word', ppt: 'PPT', pptx: 'PPT', xls: 'Excel', xlsx: 'Excel', jpg: 'Foto', jpeg: 'Foto', png: 'Foto', heic: 'Foto', heif: 'Foto', webp: 'Foto', txt: 'Text', html: 'Notiz' };
// iPhone und iPad zeigen eingebettete PDF nur mit der ersten Seite, darum dort in OneDrive öffnen.
const amHandy = () => innerWidth <= 760 || /iPhone|iPad|Android/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

function dateiZeile(d, mitHaken) {
  const e = endung(d.name), art = ART[e] ?? 'Datei';
  return h('li', {}, h('button.datei', { type: 'button', onclick: versuch(() => oeffnen(d)) },
    h(`span.art.a-${art.toLowerCase()}`, {}, art),
    h('span.name', {}, d.name.replace(/\.[^.]+$/, '').replaceAll('_', ' '), h('small', {}, `${datum(new Date(d.lastModifiedDateTime))} · ${groesse(d.size)}`))), mitHaken && gelesenHaken(d));
}
function gelesenHaken(d) {
  const i = h('input', { type: 'checkbox', checked: !!lern.gelesen(d.pfad), 'aria-label': `«${d.name}» durchgearbeitet`, title: 'Durchgearbeitet', onchange: () => {
    lern.gelesenSetzen(d.pfad, i.checked).then(() => meldung(i.checked ? 'Als durchgearbeitet markiert' : 'Markierung entfernt'), e => { console.error(e); meldung('Keine Verbindung zu OneDrive. Wird später gespeichert.'); });
  } });
  return h('label.haken', {}, i);
}

/** Fotos und (am PC) PDF erscheinen hier, alles andere öffnet sich in Word, PowerPoint oder OneDrive im Web. */
async function oeffnen(d, seite) {
  const e = endung(d.name), foto = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(e), pdf = e === 'pdf' && !amHandy();
  if (!foto && !pdf) return fenster(d.name, h('div.oeffnen', {}, seite && h('p', {}, `Stelle: ${seite}`),
    h('a.knopf', { href: d.webUrl, target: '_blank', rel: 'noopener noreferrer' }, 'In OneDrive öffnen'),
    h('p.leise', {}, 'Öffnet sich in einem neuen Fenster. Dort kannst du auch bearbeiten.')));
  const platz = h('div.vorschau', {}, h('p.laden', {}, 'Wird geladen …')), f = fenster(d.name, platz, d.webUrl);
  try {
    const url = URL.createObjectURL(new Blob([await g.inhalt(d)], { type: pdf ? 'application/pdf' : d.file?.mimeType }));
    f.addEventListener('close', () => URL.revokeObjectURL(url));
    const s = seite?.match(/\d+/)?.[0];
    platz.replaceChildren(pdf ? h('iframe', { src: url + (s ? `#page=${s}` : ''), title: d.name }) : h('img', { src: url, alt: d.name }));
  } catch (x) { platz.replaceChildren(h('p', {}, x.message)); }
}

function fenster(titel, inhalt, link) {
  const f = h('dialog', { 'aria-label': titel }, h('header', {}, h('h2', {}, titel),
    link && h('a', { href: link, target: '_blank', rel: 'noopener noreferrer' }, 'In OneDrive'),
    h('button.zu', { type: 'button', 'aria-label': 'Schliessen', onclick: () => f.close() }, '✕')), inhalt);
  f.addEventListener('close', () => f.remove());
  f.addEventListener('click', e => { if (e.target === f) f.close(); });
  document.body.append(f); f.showModal(); return f;
}

// ---------- Aufgaben und Termine ----------
const fachName = x => { const m = mod(x.modul); if (!m) return ''; const f = m.faecher.find(f => f.ordner === x.fach); return f ? f.name : m.name; };
const aktivesModul = x => mod(x.modul)?.status === 'aktiv';
const kurz = s => tag(s).toLocaleDateString('de-CH', { weekday: 'short', day: 'numeric', month: 'short', ...(s.slice(0, 4) !== plan.heute().slice(0, 4) && { year: 'numeric' }) });

/** Gleiche Seite neu aufbauen, ohne nach oben zu springen. */
function auffrischen() { const y = scrollY; zeigen(); setTimeout(() => scrollTo(0, y), 30); }

function aufgabenZeile(a, mitFach = true) {
  const fertig = a.status === 'erledigt', spaet = !fertig && a.faellig && plan.tage(a.faellig) < 0;
  const haken = h('input', { type: 'checkbox', checked: fertig, 'aria-label': `«${a.titel}» erledigt`, onchange: async () => {
    haken.disabled = true;
    try { await plan.speichern('aufgaben', { id: a.id, status: haken.checked ? 'erledigt' : 'offen', erledigtAm: haken.checked ? plan.heute() : null }); auffrischen(); meldung(haken.checked ? 'Erledigt' : 'Wieder offen'); }
    catch (e) { console.error(e); haken.checked = fertig; haken.disabled = false; meldung(e.message, true); }
  } });
  const zeit = fertig ? (a.erledigtAm ? `erledigt am ${kurz(a.erledigtAm)}` : 'erledigt') : !a.faellig ? 'ohne Datum' : spaet ? `überfällig seit ${kurz(a.faellig)}` : `${kurz(a.faellig)}, ${plan.wann(a.faellig)}`;
  return h('li' + (fertig ? '.fertig' : ''), {}, h('label.haken', {}, haken), h('button.eintrag', { type: 'button', onclick: () => aufgabeBearbeiten(a) },
    h('span', {}, a.titel, a.status === 'arbeit' && h('span.marke2', {}, 'In Arbeit')),
    h('small', {}, h('span' + (spaet ? '.fehlertext' : ''), {}, zeit), mitFach && ` · ${fachName(a)}`)));
}
function terminZeile(t, mitFach = true) {
  const d = tag(t.datum), fehlt = plan.ohneResultat(t);
  return h('li', {}, h('span.kalender', { 'aria-hidden': 'true' }, h('b', {}, String(d.getDate())), d.toLocaleDateString('de-CH', { month: 'short' }).replace('.', '')),
    h('button.eintrag', { type: 'button', onclick: () => terminBearbeiten(t) },
      h('span', {}, `${t.art}: ${t.titel}`, t.note != null && h('span.marke2.note', {}, `Note ${t.note}`), fehlt && h('span.marke2', {}, 'Resultat eintragen')),
      h('small', {}, [`${kurz(t.datum)}${t.zeit ? ` um ${t.zeit}` : ''}`, plan.wann(t.datum), t.ort, mitFach && fachName(t), t.resultat].filter(Boolean).join(' · '))));
}
const listeOder = (l, zeile, leer) => l.length ? h('ul.planliste', {}, l.map(zeile)) : h('p.leise', {}, leer);
const neuKnoepfe = (m, f) => h('div.reihe', {}, h('button.knopf', { type: 'button', onclick: () => aufgabeBearbeiten(null, m, f) }, '+ Aufgabe'), h('button.knopf.hell', { type: 'button', onclick: () => terminBearbeiten(null, m, f) }, '+ Termin'));

function planung() {
  const laufend = x => mod(x.modul)?.status !== 'abgeschlossen', offen = plan.offene(laufend);
  const teile = [['Überfällig', a => a.faellig && plan.tage(a.faellig) < 0], ['Nächste 7 Tage', a => a.faellig && plan.tage(a.faellig) >= 0 && plan.tage(a.faellig) <= 7], ['Später', a => a.faellig && plan.tage(a.faellig) > 7], ['Ohne Datum', a => !a.faellig]];
  const fertig = plan.erledigte(() => true), vorbei = plan.vergangene(() => true), fehlt = vorbei.filter(plan.ohneResultat), rest = vorbei.filter(t => !plan.ohneResultat(t));
  const mehrDavon = (t, l, zeile) => l.length > 0 && h('details', {}, h('summary', {}, `${t} (${l.length})`), h('ul.planliste', {}, l.map(zeile)));
  return [h('h1', {}, 'Aufgaben und Termine'), neuKnoepfe(),
    h('div.zwei', {},
      h('section.karte', {}, h('h2', {}, 'Aufgaben'), offen.length ? teile.map(([t, f]) => { const l = offen.filter(f); return l.length > 0 && [h('h3', {}, t), h('ul.planliste', {}, l.map(a => aufgabenZeile(a)))]; }) : h('p.leise', {}, 'Keine offenen Aufgaben.'), mehrDavon('Erledigt', fertig, a => aufgabenZeile(a))),
      h('section.karte', {}, h('h2', {}, 'Termine'), fehlt.length > 0 && [h('h3', {}, 'Resultat fehlt noch'), h('ul.planliste', {}, fehlt.map(t => terminZeile(t))), h('h3', {}, 'Kommende')],
        listeOder(plan.kommende(laufend), t => terminZeile(t), 'Keine kommenden Termine.'), mehrDavon('Vergangene und Resultate', rest, t => terminZeile(t))))];
}

function fachWahl(x, m, f) {
  const jetzt = x ? `${x.modul}|${x.fach ?? ''}` : m ? `${m.id}|${f ?? ''}` : null, rang = { aktiv: 0, geplant: 1, abgeschlossen: 2 };
  const ms = D.module.filter(y => y.status !== 'abgeschlossen' || y.id === (x?.modul ?? m?.id)).sort((a, b) => rang[a.status] - rang[b.status]);
  const w = ms.flatMap(y => [...y.faecher.map(z => [`${y.id}|${z.ordner}`, `${z.name} (${y.name})`]), [`${y.id}|`, y.faecher.length ? `${y.name}, ganzes Modul` : y.name]]);
  return h('label', {}, 'Fach', h('select', { name: 'fach' }, w.map(([v, t]) => h('option', { value: v, selected: v === jetzt }, t))));
}
const auswahl = (text, name, werte, jetzt) => h('label', {}, text, h('select', { name }, werte.map(([v, t]) => h('option', { value: v, selected: v === jetzt }, t))));
const eingabe = (text, attr) => h('label', {}, text, h('input', attr));

function formular(titel, art, x, felder, lesen) {
  const ok = h('button.knopf', { type: 'submit' }, 'Speichern'), fehler = h('p.fehlertext', { role: 'alert' });
  const tun = async (fn, text) => {
    fehler.textContent = ''; form.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try { await fn(); f.close(); auffrischen(); meldung(text); }
    catch (e) { console.error(e); fehler.textContent = e.message; form.querySelectorAll('button').forEach(b => { b.disabled = false; }); }
  };
  const weg = x && h('button.knopf.hell', { type: 'button', onclick: () => {
    if (!weg.classList.contains('sicher')) { weg.classList.add('sicher'); weg.textContent = 'Wirklich löschen?'; return; }
    tun(() => plan.loeschen(art, x.id), 'Gelöscht');
  } }, 'Löschen');
  const form = h('form', { onsubmit: ev => {
    ev.preventDefault();
    const w = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim() || null]));
    if (!w.titel) { fehler.textContent = 'Gib einen Titel ein.'; return; }
    const [modul, fach] = w.fach.split('|');
    tun(() => plan.speichern(art, { id: x?.id ?? crypto.randomUUID(), ...lesen(w), modul, fach: fach || null }), 'Gespeichert');
  } }, felder, fehler, h('div.reihe', {}, ok, weg));
  const f = fenster(titel, form);
  if (!x && !amHandy()) form.elements.titel.focus();
}
function aufgabeBearbeiten(a, m, f) {
  formular(a ? 'Aufgabe bearbeiten' : 'Neue Aufgabe', 'aufgaben', a, [
    eingabe('Was ist zu tun?', { name: 'titel', required: true, maxlength: '200', value: a?.titel ?? '', autocomplete: 'off' }), fachWahl(a, m, f),
    h('div.zwei', {}, eingabe('Fällig am (freiwillig)', { type: 'date', name: 'faellig', value: a?.faellig ?? '' }), auswahl('Status', 'status', Object.entries(plan.STATUS), a?.status ?? 'offen')),
    h('label', {}, 'Notiz (freiwillig)', h('textarea', { name: 'notiz', rows: '3' }, a?.notiz ?? ''))],
  w => ({ titel: w.titel, faellig: w.faellig, status: w.status, notiz: w.notiz, erledigtAm: w.status === 'erledigt' ? a?.erledigtAm ?? plan.heute() : null }));
}
function terminBearbeiten(t, m, f) {
  formular(t ? 'Termin bearbeiten' : 'Neuer Termin', 'termine', t, [
    auswahl('Art', 'art', plan.ARTEN.map(x => [x, x]), t?.art ?? 'Prüfung'),
    eingabe('Titel oder Thema', { name: 'titel', required: true, maxlength: '200', value: t?.titel ?? '', autocomplete: 'off' }), fachWahl(t, m, f),
    h('div.zwei', {}, eingabe('Datum', { type: 'date', name: 'datum', required: true, value: t?.datum ?? '' }), eingabe('Uhrzeit (freiwillig)', { type: 'time', name: 'zeit', value: t?.zeit ?? '' })),
    eingabe('Ort (freiwillig)', { name: 'ort', maxlength: '100', value: t?.ort ?? '' }),
    h('fieldset', {}, h('legend', {}, 'Resultat (nach dem Termin)'), h('div.zwei', {}, eingabe('Note (1 bis 6)', { type: 'number', name: 'note', min: '1', max: '6', step: '0.01', inputmode: 'decimal', value: t?.note != null ? String(t.note) : '' }),
      eingabe('Punkte oder Bemerkung', { name: 'resultat', maxlength: '200', value: t?.resultat ?? '' })))],
  w => ({ art: w.art, titel: w.titel, datum: w.datum, zeit: w.zeit, ort: w.ort, note: w.note ? +w.note : null, resultat: w.resultat }));
}

// ---------- Ansichten ----------
function start() {
  const aktive = D.module.filter(m => m.status === 'aktiv');
  return [h('h1', {}, 'Meine aktiven Module'), planUI.planKarte(),
    h('div.zwei', {}, aktive.map(modulKarte), Array.from({ length: Math.max(0, 2 - aktive.length) }, () =>
      h('a.karte.platz', { href: '#/wechsel' }, h('b', {}, aktive.length ? '+ Zweites Modul wählen' : '+ Modul wählen'), h('span', {}, 'Sobald dein Stundenplan da ist')))),
    zeitstrahl(), fortschritt()];
}

/** Für die Startseite: was in den nächsten 14 Tagen fällig ist, und die nächsten Termine. */
function planKurz(m) {
  const hier = x => x.modul === m.id, offen = plan.offene(hier), bald = offen.filter(a => a.faellig && plan.tage(a.faellig) <= 14), termine = [...plan.vergangene(hier).filter(plan.ohneResultat), ...plan.kommende(hier)];
  const mehr = (n, t) => n > 0 && h('p.leise', {}, h('a', { href: '#/planung' }, `${n} ${t}`));
  return [h('h3', {}, 'Fällige Aufgaben'), listeOder(bald.slice(0, 5), a => aufgabenZeile(a, m.faecher.length > 0), 'Nichts fällig in den nächsten 14 Tagen.'), mehr(offen.length - Math.min(5, bald.length), bald.length ? 'weitere offen' : 'offen, später oder ohne Datum'),
    h('h3', {}, 'Prüfungen und Termine'), listeOder(termine.slice(0, 3), t => terminZeile(t, m.faecher.length > 0), 'Noch keine Termine eingetragen.'), mehr(termine.length - 3, 'weitere Termine'), neuKnoepfe(m)];
}

function modulKarte(m) {
  const [a, b] = zeitraum(m), t = a && tageBis(a) > 0 ? `startet in ${tageBis(a)} Tagen` : b ? `noch ${Math.max(0, tageBis(b))} Tage` : '';
  return h('section.karte.modul', {}, h('h2', {}, h('a', { href: `#/modul/${m.id}` }, m.name)),
    h('p.leise', {}, [zeitText(m), t].filter(Boolean).join(' · ')),
    planUI.kurzStand(m), planKurz(m), h('h3', {}, 'Neuste Unterlagen'),
    faecher(m).map((f, i) => {
      const li = h('ul.dateien', {}, h('li.laden', {}, 'Wird geladen …'));
      dateien(f.pfad).then(l => l.filter(d => kategorie(d, f) !== 'HWD')).then(l => li.replaceChildren(...(l.length ? l.sort((x, y) => y.lastModifiedDateTime.localeCompare(x.lastModifiedDateTime)).slice(0, 3).map(d => dateiZeile(d)) : [h('li.leise', {}, 'Noch keine Dateien')])))
        .catch(e => li.replaceChildren(h('li.leise', {}, e.message)));
      return [m.faecher.length > 0 && h('h4', {}, h('a', { href: `#/modul/${m.id}/${i}` }, f.name)), li];
    }),
    h('div.reihe', {}, h('a.knopf.hell', { href: `#/modul/${m.id}` }, 'Alle Unterlagen'), h('a.knopf.hell', { href: `#/neu/${m.id}` }, 'Hochladen')));
}

function module() {
  const gruppe = (s, t, leer) => { const l = D.module.filter(m => m.status === s);
    return h('section', {}, h('h2', {}, t), l.length ? h('ul.modulliste', {}, l.map(m => h('li', {}, h('a.karte', { href: `#/modul/${m.id}` },
      h('b', {}, m.name), h('span.leise', {}, zeitText(m)), m.note != null && h('span', {}, `Abschlussnote ${m.note}`), m.faecher.length > 0 && h('span.leise', {}, m.faecher.map(f => f.name).join(' · ')))))) : h('p.leise', {}, leer)); };
  return [h('h1', {}, 'Module'), h('div.reihe', {}, h('a.knopf', { href: '#/wechsel' }, 'Modulwechsel'), h('a.knopf.hell', { href: '#/fortschritt' }, 'Fortschritt und Noten')), zeitstrahl(), gruppe('aktiv', 'Aktiv', 'Kein Modul aktiv'), gruppe('geplant', 'Geplant', 'Keine geplanten Module'), gruppe('abgeschlossen', 'Archiv', 'Noch kein Modul abgeschlossen')];
}

function modul(id, nr = 0) {
  const m = mod(id); if (!m) return [h('h1', {}, 'Modul nicht gefunden')];
  const fs = faecher(m), f = fs[+nr] ?? fs[0], platz = h('div', {}, h('p.laden', {}, 'Wird geladen …'));
  const laden = async neu => { try {
    const l = await dateien(f.pfad, neu);
    const teil = ([k, t]) => { const x = l.filter(d => kategorie(d, f) === k).sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
      return x.length > 0 && h('section.karte', {}, h('h2', {}, t, h('small', {}, ` ${x.length}`)), lernplan.LERNSTOFF.includes(k) && h('p.leise', {}, 'Häkchen = durchgearbeitet'), h('ul.dateien', {}, x.map(d => dateiZeile(d, lernplan.LERNSTOFF.includes(k))))); };
    const hwd = l.filter(d => kategorie(d, f) === 'HWD'), gebiet = d => { const t = d.pfad.slice(f.pfad.length + 1).split('/'); return t.length > 2 ? t[1] : ''; };
    const vorwissen = hwd.length > 0 && h('details.karte', {}, h('summary', {}, `Vorwissen aus dem HWD (${hwd.length})`), h('p.leise', {}, 'Kopien deiner Unterlagen aus dem Wirtschaftsdiplom. Sie zählen nicht für Lernplan und Fortschritt.'),
      [...new Set(hwd.map(gebiet))].sort().map(t => [t && h('h3', {}, t), h('ul.dateien', {}, hwd.filter(d => gebiet(d) === t).sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true })).map(d => dateiZeile(d)))]));
    platz.replaceChildren(...[...[['', 'Allgemein'], ...KAT].map(teil), vorwissen].filter(Boolean));
    if (!l.length) platz.replaceChildren(h('p.leise', {}, m.status === 'geplant' ? 'Dieses Modul ist noch geplant. Setze es auf «Aktiv», dann werden seine Ordner angelegt.' : 'Noch keine Dateien.'));
  } catch (e) { platz.replaceChildren(h('p.fehlertext', {}, e.message)); } };
  laden();
  const ordner = m.faecher.length ? m.faecher[fs.indexOf(f)].ordner : null, hier = x => x.modul === m.id && (!x.fach || x.fach === ordner);
  const fertig = plan.erledigte(hier), termine = [...plan.kommende(hier), ...plan.vergangene(hier)];
  const planKarte = h('section.karte', {}, h('div.zwei', {}, h('div', {}, h('h2', {}, 'Aufgaben'), listeOder(plan.offene(hier), a => aufgabenZeile(a, false), 'Keine offenen Aufgaben.'),
    fertig.length > 0 && h('details', {}, h('summary', {}, `Erledigt (${fertig.length})`), h('ul.planliste', {}, fertig.map(a => aufgabenZeile(a, false))))),
  h('div', {}, h('h2', {}, 'Prüfungen und Termine'), listeOder(termine, t => terminZeile(t, false), 'Keine Termine eingetragen.'))), neuKnoepfe(m, ordner));
  return [h('a.zurueck', { href: '#/module' }, '‹ Module'), h('h1', {}, m.name),
    h('p', {}, h(`span.stueck.${m.status}`, {}, STATUS[m.status]), ' ', h('span.leise', {}, zeitText(m)), m.note != null && h('b', {}, ` · Abschlussnote ${m.note}`)),
    h('div.reihe', {}, m.status === 'aktiv' && h('a.knopf', { href: `#/neu/${m.id}/${fs.indexOf(f)}` }, 'Hochladen'),
      h('button.knopf.hell', { type: 'button', onclick: () => bearbeiten(m) }, 'Bearbeiten'),
      h('button.knopf.hell', { type: 'button', onclick: () => { platz.replaceChildren(h('p.laden', {}, 'Wird geladen …')); laden(true); } }, 'Aktualisieren')),
    fs.length > 1 && h('nav.reiter', { 'aria-label': 'Fächer' }, fs.map((x, i) => h('a', { href: `#/modul/${id}/${i}`, 'aria-current': x === f ? 'page' : null }, x.name))), lernUI.imModul(m, ordner ?? ''), planKarte, platz];
}

function bearbeiten(m) {
  const wahl = (name, werte, jetzt) => h('select', { name }, werte.map(([v, t]) => h('option', { value: v, selected: String(v) === String(jetzt ?? '') }, t)));
  const n = Math.max(Math.ceil(D.module.length / 2), ...D.module.map(x => x.block ?? 0)) + 1;
  const speichern = h('button.knopf', { type: 'submit' }, 'Speichern');
  const form = h('form', { onsubmit: async ev => {
    ev.preventDefault(); const w = Object.fromEntries(new FormData(form));
    if (w.start && w.ende && w.start > w.ende) return meldung('Das Ende liegt vor dem Start.', true);
    if (w.status === 'aktiv' && m.status !== 'aktiv' && D.module.filter(x => x.status === 'aktiv').length >= 2) return meldung('Es sind schon zwei Module aktiv. Setze zuerst eines auf «Geplant» oder «Abgeschlossen».', true);
    speichern.disabled = true; speichern.textContent = 'Wird gespeichert …';
    try {
      if (w.status === 'aktiv') await ordnerFuer(m);
      await moduleAendern(d => Object.assign(d.module.find(x => x.id === m.id), { status: w.status, block: w.block ? +w.block : null, start: w.start || null, ende: w.ende || null, note: w.note ? +w.note : null }));
      f.close(); zeigen(); meldung('Gespeichert');
    } catch (e) { console.error(e); meldung(e.message, true); speichern.disabled = false; speichern.textContent = 'Speichern'; }
  } },
    h('label', {}, 'Status', wahl('status', Object.entries(STATUS), m.status)),
    h('label', {}, 'Platz im Zeitstrahl', wahl('block', [['', 'noch offen'], ...Array.from({ length: n }, (_, i) => { const [a, b] = blockZeit(i + 1); return [i + 1, `${i + 1}. Block (${monat(a)} – ${monat(b)})`]; })], m.block)),
    h('div.zwei', {}, h('label', {}, 'Start (falls bekannt)', h('input', { type: 'date', name: 'start', value: m.start ?? '' })), h('label', {}, 'Ende (falls bekannt)', h('input', { type: 'date', name: 'ende', value: m.ende ?? '' }))),
    h('label', {}, 'Abschlussnote (freiwillig)', h('input', { type: 'number', name: 'note', min: '1', max: '6', step: '0.01', inputmode: 'decimal', value: m.note != null ? String(m.note) : '' })), speichern);
  const f = fenster(m.name, form);
}

// ---------- Hinzufügen ----------
function neu(id, nr = 0) {
  const ziele = D.module.filter(m => m.status === 'aktiv').flatMap(m => faecher(m).map((f, i) => ({ ...f, m, i })));
  if (!ziele.length) return [h('h1', {}, 'Hochladen'), h('p', {}, 'Setze zuerst ein Modul auf «Aktiv».')];
  const vor = Math.max(0, ziele.findIndex(z => z.m.id === id && z.i === +nr));
  const fach = h('select', {}, ziele.map((z, i) => h('option', { value: String(i), selected: i === vor }, z.m.faecher.length ? `${z.name} (${z.m.name})` : z.name)));
  const kat = h('select', {}, KAT.map(([k, t]) => h('option', { value: k }, k === 'Eingang' ? 'Eingang (später sortieren)' : t)));
  const liste = h('ul.hochladen', {}), feld = h('input', { type: 'file', multiple: true, id: 'wahl' });
  const los = versuch(async fl => {
    const z = ziele[+fach.value], k = kat.value; let gut = 0;
    for (const d of [...fl]) {
      const b = h('progress', { max: 1, value: 0 }), s = h('span', {}, 'wird hochgeladen'), li = h('li', {}, h('b', {}, d.name), b, s); liste.prepend(li);
      try { const r = await g.hochladen(`${z.pfad}/${k}`, sauber(d), d, x => { b.value = x; }); b.remove(); s.textContent = `gespeichert als «${r.name}»`; li.classList.add('gut'); gut++; }
      catch (e) { b.remove(); s.textContent = e.message; li.classList.add('schlecht'); }
    }
    dateienCache.delete(z.pfad); feld.value = '';
    if (gut) meldung(`${gut} ${gut === 1 ? 'Datei' : 'Dateien'} gespeichert`);
  });
  feld.addEventListener('change', () => los(feld.files));
  const zone = h('label.ablage', { for: 'wahl' }, h('b', {}, 'Dateien oder Foto wählen'), h('span', {}, 'Am Handy kannst du direkt fotografieren, am PC auch Dateien hierher ziehen.'), feld);
  for (const t of ['dragover', 'dragleave', 'drop']) zone.addEventListener(t, e => { e.preventDefault(); zone.classList.toggle('drueber', t === 'dragover'); if (t === 'drop') los(e.dataTransfer.files); });
  return [h('h1', {}, 'Hochladen'), h('section.karte', {}, h('div.zwei', {}, h('label', {}, 'Fach', fach), h('label', {}, 'Ablegen unter', kat)), zone, liste,
    h('p.leise', {}, 'Neue Dateien sind sofort sichtbar. Ihr Inhalt wird beim nächsten täglichen Abgleich durchsuchbar.'))];
}
function sauber(d) {
  const e = endung(d.name), j = new Date(), p = n => String(n).padStart(2, '0');
  if (/^(image|img_?\d*|photo|foto)\.\w+$/i.test(d.name)) return `Foto_${iso(j)}_${p(j.getHours())}${p(j.getMinutes())}${p(j.getSeconds())}.${e}`;
  return d.name.replace(/["*:<>?/\\|#%]/g, '-').replace(/^[~.\s]+|[.\s]+$/g, '') || `Datei_${iso(j)}`;
}

// ---------- Suche ----------
async function indexLaden() {
  index ??= Promise.all(D.module.map(async m => {
    try { return (await g.jsonLesen(`_Dashboard/suche/${m.id}.json`)).daten.dateien.map(d => ({ ...d, m, seiten: d.seiten.map(([t, x]) => [t, x, glatt(`${t} ${x}`)]) })); }
    catch (e) { if (e.status === 404) return []; throw e; }
  })).then(x => x.flat()).catch(e => { index = null; throw e; });
  return index;
}
function suche(text = '') {
  const feld = h('input', { type: 'search', placeholder: 'Zum Beispiel Kündigungsfrist', value: text, 'aria-label': 'Suchbegriff', autocomplete: 'off', enterkeyhint: 'search' }), aus = h('div', { 'aria-live': 'polite' });
  let uhr, lauf = 0;
  const los = async () => {
    const w = glatt(feld.value).split(/\s+/).filter(x => x.length > 1), nr = ++lauf;
    history.replaceState(null, '', `#/suche/${encodeURIComponent(feld.value)}`);
    if (!w.length) return aus.replaceChildren(h('p.leise', {}, 'Durchsucht alle Module, auch die Unterlagen aus dem HWD und den Text auf Fotos.'));
    aus.replaceChildren(h('p.laden', {}, 'Sucht …'));
    try {
      const alle = await indexLaden(); if (nr !== lauf) return;
      const treffer = [];
      for (const d of alle) {
        const n = glatt(d.pfad.split('/').pop()), imNamen = w.every(x => n.includes(x)), s = d.seiten.filter(x => w.every(y => x[2].includes(y)));
        if (imNamen || s.length) treffer.push({ d, s, p: (imNamen ? 100 : 0) + s.length });
      }
      treffer.sort((a, b) => b.p - a.p);
      aus.replaceChildren(h('p.leise', {}, treffer.length ? `${treffer.length} ${treffer.length === 1 ? 'Dokument' : 'Dokumente'} gefunden` : 'Nichts gefunden. Neue Dateien sind nach dem nächsten täglichen Abgleich durchsuchbar.'),
        h('ul.treffer', {}, treffer.slice(0, 50).map(({ d, s }) => h('li.karte', {}, h('b', {}, d.pfad.split('/').pop().replace(/\.[^.]+$/, '').replaceAll('_', ' ')), h('small.leise', {}, `${d.fach} · ${d.m.name}`),
          (s.length ? s.slice(0, 4) : [['', '', '']]).map(x => h('button.stelle', { type: 'button', onclick: versuch(async () => oeffnen({ ...await g.eintrag(d.pfad), pfad: d.pfad }, x[0])) },
            x[0] && h('span.wo', {}, x[0]), h('span', {}, x[1] ? ausschnitt(x[1], w) : 'Dokument öffnen'))),
          s.length > 4 && h('small.leise', {}, `und ${s.length - 4} weitere Stellen`), d.ocr && h('small.leise', {}, 'Text automatisch erkannt, Fehler möglich')))));
    } catch (e) { aus.replaceChildren(h('p.fehlertext', {}, e.message)); }
  };
  feld.addEventListener('input', () => { clearTimeout(uhr); uhr = setTimeout(los, 250); });
  setTimeout(() => { los(); if (!amHandy()) feld.focus(); });
  return [h('h1', {}, 'Suche'), feld, aus];
}
function ausschnitt(t, w) {
  // Position im Originaltext: glatt() kann Zeichen verändern, darum zeichenweise zuordnen.
  const pos = []; let g2 = ''; [...t].forEach((c, i) => { const x = glatt(c); g2 += x; for (let k = 0; k < x.length; k++) pos.push(i); });
  const z = [...t], stellen = w.map(x => [g2.indexOf(x), x.length]).filter(([i]) => i >= 0).map(([i, l]) => [pos[i], pos[i + l - 1] + 1]).sort((a, b) => a[0] - b[0]);
  if (!stellen.length) return z.slice(0, 160).join('');
  const von = Math.max(0, stellen[0][0] - 50), bis = Math.min(z.length, von + 190), aus = [von ? '… ' : '']; let i = von;
  for (const [a, b] of stellen) { if (a < i || b > bis) continue; aus.push(z.slice(i, a).join(''), h('mark', {}, z.slice(a, b).join(''))); i = b; }
  return [...aus, z.slice(i, bis).join(''), bis < z.length ? ' …' : ''];
}

// ---------- Mehr ----------
function mehr() {
  const z = abgleich && new Date(abgleich.zeit), alt = z && Date.now() - z > 3 * 864e5, st = h('p.leise', {});
  const knopf = h('button.knopf', { type: 'button', onclick: async () => {
    knopf.disabled = true;
    try {
      st.textContent = 'Dateien werden gesucht …';
      const { zip } = await import('./zip.js'), l = await g.alleDateien('');
      const b = await zip(l.map(d => ({ name: d.pfad.replace(/^\//, ''), zeit: new Date(d.lastModifiedDateTime), blob: () => g.inhalt(d) })), (i, n) => { st.textContent = `${i} von ${n} Dateien`; });
      const u = URL.createObjectURL(b); h('a', { href: u, download: `Studium_${iso(new Date())}.zip` }).click(); setTimeout(() => URL.revokeObjectURL(u), 6e4);
      st.textContent = `${l.length} Dateien heruntergeladen (${groesse(b.size)}). Bewahre die Datei privat auf.`;
    } catch (e) { st.textContent = ''; meldung(e.message, true); }
    knopf.disabled = false;
  } }, 'Alles herunterladen');
  return [h('h1', {}, 'Mehr'),
    h('section.karte', {}, h('div.reihe', {}, h('a.knopf', { href: '#/neu' }, 'Dateien hochladen'), h('a.knopf.hell', { href: '#/fortschritt' }, 'Fortschritt und Noten'), h('a.knopf.hell', { href: '#/wechsel' }, 'Modulwechsel'))),
    h('section.karte', {}, h('h2', {}, 'Täglicher Abgleich'), abgleich ? [
      h('p', {}, h(`b${abgleich.ok && !alt ? '' : '.fehlertext'}`, {}, abgleich.ok ? (alt ? 'Schon länger nicht gelaufen' : 'In Ordnung') : 'Mit Fehler beendet'), `, zuletzt ${z.toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' })}`),
      h('p.leise', {}, `${abgleich.dateien} Dateien durchsuchbar. Läuft auf deinem PC, sobald er eingeschaltet ist, und erstellt dort auch ein Backup.`),
      abgleich.meldungen.length > 0 && h('details', {}, h('summary', {}, `${abgleich.meldungen.length} Hinweise`), h('ul', {}, abgleich.meldungen.map(x => h('li', {}, x))))] : h('p', {}, 'Noch nicht gelaufen')),
    h('section.karte', {}, h('h2', {}, 'Eigenes Backup'), h('p', {}, 'Lade etwa einmal im Monat alles herunter und bewahre es ausserhalb des Firmenkontos auf.'), knopf, st),
    h('section.karte', {}, h('h2', {}, 'Anmeldung'), h('p.leise', {}, 'Melde dich ab, wenn du ein fremdes Gerät benutzt hast.'), h('button.knopf.hell', { type: 'button', onclick: versuch(() => auth.abmelden()) }, 'Abmelden'))];
}

// ---------- Rahmen ----------
const SEITEN = { '': start, module, modul, lernen: lernUI.lernen, karten: lernUI.karten, test: lernUI.test, texte: lernUI.texte, klassen: lernUI.klassen, uebung: lernUI.uebung, fortschritt: planUI.fortschritt, wechsel: planUI.wechsel, planung, suche, neu, mehr };
const NAV = [['', 'Start', 'M3 11l9-8 9 8v10h-6v-6H9v6H3z'], ['lernen', 'Lernen', 'M4 6h12v14H4zM6 8v10h8V8zM8 2h12v14h-2V4H8z'], ['module', 'Module', 'M3 4h8v7H3zM13 4h8v7h-8zM3 13h8v7H3zM13 13h8v7h-8z'], ['planung', 'Planung', 'M7 2h2v2h6V2h2v2h4v17H3V4h4zM5 9v10h14V9zm3 5l1.4-1.4 1.6 1.6 3.6-3.6L16 12l-5 5z'], ['neu', 'Hochladen', 'M12 3l6 6-1.4 1.4L13 6.8V16h-2V6.8L7.4 10.4 6 9zM4 18h16v2H4z'],
  ['suche', 'Suche', 'M10 3a7 7 0 1 0 4.2 12.6l5.1 5.1 1.4-1.4-5.1-5.1A7 7 0 0 0 10 3zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10z'], ['mehr', 'Mehr', 'M4 6h16v2H4zM4 11h16v2H4zM4 16h16v2H4z']];
function symbol(d) { const N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg'), p = document.createElementNS(N, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; }

let gezeigtAm;
function zeigen() {
  gezeigtAm = plan.heute();
  const [, seite = '', ...arg] = decodeURIComponent(location.hash.replace(/^#/, '')).split('/');
  document.querySelectorAll('dialog').forEach(d => d.close());
  const aktiv = { modul: 'module', karten: 'lernen', test: 'lernen', texte: 'lernen', klassen: 'lernen', uebung: 'lernen', wechsel: 'module', fortschritt: 'lernen' }[seite] ?? seite;
  app.replaceChildren(h('nav.haupt', { 'aria-label': 'Hauptmenü' }, h('span.marke', {}, 'Lern-Dashboard'), NAV.map(([k, t, d]) => h('a' + (k === 'neu' ? '.nurpc' : ''), { href: `#/${k}`, 'aria-current': k === aktiv ? 'page' : null }, symbol(d), h('span', {}, t)))),
    h('main', {}, (SEITEN[seite] ?? start)(...arg)));
  scrollTo(0, 0);
}

function anmeldeseite(text) {
  app.replaceChildren(h('main.anmelden', {}, h('img', { src: 'icon-192.png', alt: '', width: 72 }), h('h1', {}, 'Lern-Dashboard'), text && h('p.fehlertext', {}, text),
    h('button.knopf', { type: 'button', onclick: versuch(() => auth.anmelden()) }, 'Mit Microsoft anmelden'), h('p.leise', {}, 'Privates Dashboard. Zugang nur mit dem berechtigten Konto.')));
}

async function los() {
  if (top !== self) return; // nicht in fremden Seiten einbetten
  try {
    if (DEMO) await import('./demo.js');
    const konto = await auth.start();
    if (!konto) { if (auth.schonAngemeldetGewesen() && !/error/.test(location.hash)) return await auth.anmelden(); return anmeldeseite(); }
  } catch (e) { console.error(e); return anmeldeseite(e.errorCode ? 'Die Anmeldung hat nicht geklappt. Versuch es nochmals.' : e.message); }
  try {
    D = (await g.jsonLesen('_Dashboard/module.json')).daten;
    abgleich = await g.jsonLesen('_Dashboard/abgleich.json').then(x => x.daten, () => null);
    await Promise.all([plan.laden(), lern.laden(), lernplan.laden()]);
    addEventListener('online', () => lern.senden().catch(() => {}));
    addEventListener('hashchange', zeigen); zeigen();
    // Nach längerer Pause den neusten Stand holen, damit PC und Handy gleich sind.
    let weg = 0;
    document.addEventListener('visibilitychange', versuch(async () => {
      if (document.hidden) { weg = Date.now(); return; }
      if (Date.now() - weg < 60e3 || document.querySelector('dialog,progress,.lauf')) return;
      const vor = plan.stand() + lernplan.stand(), tagVor = gezeigtAm, [{ daten: neuD }] = await Promise.all([g.jsonLesen('_Dashboard/module.json'), plan.laden(), lern.laden(), lernplan.laden()]); dateienCache.clear(); index = null;
      if (JSON.stringify(neuD) !== JSON.stringify(D) || vor !== plan.stand() + lernplan.stand() || tagVor !== plan.heute() || ['', 'lernen', 'fortschritt'].includes(location.hash.slice(2))) { D = neuD; if (!document.querySelector('dialog,.lauf')) auffrischen(); }
    }));
  } catch (e) {
    console.error(e);
    app.replaceChildren(h('main.anmelden', {}, h('h1', {}, 'Daten nicht verfügbar'), h('p.fehlertext', {}, e.status === 404 ? 'Der Ordner «Studium» fehlt im OneDrive. Starte den Abgleich auf dem PC.' : e.message),
      h('button.knopf', { type: 'button', onclick: () => location.reload() }, 'Nochmals versuchen'), h('button.knopf.hell', { type: 'button', onclick: versuch(() => auth.abmelden()) }, 'Abmelden')));
  }
}
los();
