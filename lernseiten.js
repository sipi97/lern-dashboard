// Seiten zum Lernen: Übersicht, Karteikarten, Probetests.
import * as L from './lernen.js';
import { gewicht } from './planseiten.js';
import { heute, wann } from './planung.js';
import uebungen, { ART, TEXT, KEIN_TON, abspielen, still } from './uebungen.js';

export default function ({ h, module, mod, meldung, quelleOeffnen, neu, plan }) {
  const teile = m => m.faecher.length ? m.faecher.map(f => ({ name: f.name, ordner: f.ordner })) : [{ name: m.name, ordner: '' }];
  const fuelle = (e, ...k) => e.replaceChildren(...k.flat(9).filter(x => x != null && x !== false));
  const prozent = r => Math.round(100 * r.punkte / r.max);
  const mische = (l, seed) => { const a = [...l]; let s = seed; for (let i = a.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) % 2147483648; const j = Math.floor(s / 2147483648 * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const quelle = q => h('button.quelle', { type: 'button', onclick: () => quelleOeffnen(q) }, `Quelle: ${q.pfad.split('/').pop().replace(/\.[^.]+$/, '').replaceAll('_', ' ')}, ${q.stelle}`);
  const gespeichert = p => p.catch(e => { console.error(e); meldung('Keine Verbindung zu OneDrive. Deine Antwort wird später gespeichert.'); });

  const ueb = uebungen({ h, mod, meldung, teile, fuelle, mische, quelle, gespeichert });
  const mitSaetzen = (m, f) => Object.keys(ART).some(a => L.uebung(m.id, f, a).length) || L.texte(m.id, f).length > 0;

  // ---------- Übersicht ----------
  function kartenStand(m, f) {
    const u = L.uebersicht(m.id, f), n = u.faellig.length + u.neu.length;
    if (!u.alle.length) return h('p.leise', {}, 'Noch keine Karteikarten.');
    if (m.status !== 'aktiv') return [h('p.leise', {}, `${u.gewusst} von ${u.alle.length} gewusst, ${u.sicher} sitzen`), h('div.reihe', {}, h('a.knopf.hell', { href: `#/karten/${m.id}/${f}/frei` }, 'Frei üben'))];
    return [h('p', {}, n ? h('b', {}, `Heute ${n} ${n === 1 ? 'Karte' : 'Karten'}`) : h('b', {}, 'Für heute fertig'),
      n ? ` (${u.faellig.length} Wiederholung, ${u.neu.length} neu)` : u.naechste ? `, nächste Wiederholung ${wann(u.naechste)}` : ''),
    h('p.leise', {}, `${u.gewusst} von ${u.alle.length} gewusst, ${u.sicher} sitzen`, u.nochNeu > 0 && `, ${u.nochNeu} noch nie gelernt`),
    h('div.reihe', {}, n > 0 && h('a.knopf', { href: `#/karten/${m.id}/${f}` }, 'Karten lernen'), h('a.knopf.hell', { href: `#/karten/${m.id}/${f}/frei` }, 'Frei üben'))];
  }
  const testZeile = t => { const r = L.resultate(t.id); return h('li', {}, h('a.eintrag', { href: `#/test/${t.id}` }, h('span', {}, t.titel), h('small', {}, t.art === 'schreiben' ? `${t.woerter[0]} bis ${t.woerter[1]} Wörter` : `${t.fragen.length} Fragen`, r.length ? ` · zuletzt ${prozent(r[0])} %, ${r.length} Mal gemacht` : ' · noch nicht gemacht'))); };
  const testListe = (m, f) => { const l = L.tests(m.id, f); return l.length ? h('ul.planliste', {}, l.map(testZeile)) : h('p.leise', {}, 'Noch keine Probetests.'); };
  const block = ({ m, f }) => h('section.karte', {}, h('h2', {}, f.name), m.faecher.length > 0 && h('p.leise', {}, m.name), mitSaetzen(m, f.ordner) ? ueb.liste(m, f.ordner) : [h('h3', {}, 'Karteikarten'), kartenStand(m, f.ordner)], h('h3', {}, 'Probetests'), testListe(m, f.ordner));
  const hatStoff = (m, f) => mitSaetzen(m, f) || L.karten(m.id, f).length > 0 || L.tests(m.id, f).length > 0;
  /** Auffrischung aus dem HWD: zugeklappt, freiwillig, ausserhalb des Lernplans. */
  const hwdSatz = s => h('section.karte', {}, h('h2', {}, s.titel), h('p.leise', {}, s.karten?.length ? `${L.gewusst(s.karten)} von ${s.karten.length} Karten gewusst` : 'Keine Karteikarten'),
    s.karten?.length > 0 && h('div.reihe', {}, h('a.knopf.hell', { href: `#/karten/${s.modul}/${s.id}/hwd` }, 'Karten üben')), s.tests?.length > 0 && h('ul.planliste', {}, s.tests.map(testZeile)));
  const auffrischung = (m, f) => { const l = L.freiwillige(m, f); return l.length > 0 && h('details', {}, h('summary', {}, `Auffrischung HWD, freiwillig (${l.length} ${l.length === 1 ? 'Thema' : 'Themen'})`),
    h('p.leise', {}, 'Starte, wann du willst. Zählt nicht für Lernplan und Fortschritt.'), h('div.zwei', {}, l.map(hwdSatz))); };

  function lernen() {
    const mit = s => module().filter(m => m.status === s).flatMap(m => teile(m).map(f => ({ m, f, g: gewicht(m.id, f.ordner) }))).filter(x => hatStoff(x.m, x.f.ordner)).sort((a, b) => b.g - a.g);
    const a = mit('aktiv'), alt = mit('abgeschlossen'), zuerst = a.filter(x => x.g > 1), rest = a.filter(x => x.g <= 1);
    return [h('h1', {}, 'Lernen'), h('div.reihe', {}, h('a.knopf.hell.klein', { href: '#/klassen' }, 'Wie gut kann ich was?')), L.defekt.length > 0 && h('p.fehlertext', {}, `Nicht lesbar: ${L.defekt.join(', ')}`), zuerst.map(block), plan(), rest.length > 0 && h('div.zwei', {}, rest.map(block)),
      !a.length && h('p', {}, module().some(m => m.status === 'aktiv') ? 'Für deine aktiven Module gibt es noch keine Karteikarten.' : 'Setze zuerst ein Modul auf «Aktiv».'),
      auffrischung(),
      alt.length > 0 && h('details', {}, h('summary', {}, 'Archiv'), h('div.zwei', {}, alt.map(block))),
      h('p.leise', {}, `Karten kommen nach ${L.ABSTAND.slice(0, 5).join(', ')} und mehr Tagen wieder, je nachdem, wie gut du sie kennst. Pro Fach gibt es höchstens ${L.NEU_PRO_TAG} neue Karten am Tag.`)];
  }
  const imModul = (m, f) => [m.status !== 'geplant' && h('section.karte', {}, h('div.zwei', {}, h('div', {}, mitSaetzen(m, f) ? [h('h2', {}, 'Üben'), ueb.liste(m, f)] : [h('h2', {}, 'Karteikarten'), kartenStand(m, f)]), h('div', {}, h('h2', {}, 'Probetests'), testListe(m, f)))), auffrischung(m.id, f)];

  // ---------- Karteikarten ----------
  function karten(id, ordner = '', art, kl) {
    const m = mod(id), satz = art === 'hwd' && L.freiwillige(id).find(s => s.id === ordner), frei = art === 'frei' || !!satz, f = satz ? { name: satz.titel } : m && teile(m).find(x => x.ordner === ordner);
    if (!f) return [h('h1', {}, 'Fach nicht gefunden')];
    const klasse = L.KLASSEN[kl] ? +kl : null, u = satz ? { alle: satz.karten } : L.uebersicht(id, ordner), stapel = klasse != null ? mische(L.klassenRunde(u.alle, klasse, 20), Date.now() % 2147483648) : frei ? mische(L.freieRunde(u.alle, 20), Date.now() % 2147483648) : art === 'faellig' ? u.faellig : [...u.faellig, ...u.neu];
    const total = stapel.length, zaehler = [0, 0, 0], gesehen = new Set(), platz = h('section.karte.lauf', {}), stand = h('p.leise', { 'aria-live': 'polite' });
    const fertig = h('button.knopf.hell', { type: 'button', hidden: true, onclick: () => ende() }, 'Runde beenden');
    let karte, offen = false;
    const zeigeKarte = () => {
      karte = stapel[0]; offen = false;
      if (!karte) return ende();
      fertig.hidden = !gesehen.size;
      stand.textContent = `${gesehen.size} von ${total} gemacht${stapel.length > total - gesehen.size ? `, ${stapel.length - (total - gesehen.size)} zum Wiederholen` : ''}${karte.stufe ? ` · Stufe ${karte.stufe}` : ''}${L.klasse(karte.id) != null ? ` · ${L.KLASSEN[L.klasse(karte.id)]}` : ''}`;
      const auf = h('button.knopf', { type: 'button', onclick: aufdecken }, 'Antwort zeigen');
      fuelle(platz, h('div.vorne', {}, karte.vorne), auf); if (gesehen.size) auf.focus({ preventScroll: true });
    };
    const aufdecken = () => {
      if (offen || !karte) return; offen = true;
      fuelle(platz, h('div.vorne', {}, karte.vorne), h('div.hinten', { tabindex: '-1' }, karte.hinten), quelle(karte.quelle),
        h('div.drei', {}, [['Nicht gewusst', 'rot'], ['Unsicher', ''], ['Gewusst', 'gruen']].map(([t, c], i) => h('button.knopf.hell' + (c && '.' + c), { type: 'button', onclick: () => werten(i) }, t))));
      platz.querySelector('.hinten').focus({ preventScroll: true });
    };
    const werten = w => {
      if (!offen) return; stapel.shift();
      if (!gesehen.has(karte.id)) { gesehen.add(karte.id); zaehler[w]++; gespeichert(L.antwort(karte.id, w, frei)); }
      if (w === 0) stapel.splice(Math.min(4, stapel.length), 0, karte); // kommt in dieser Runde nochmals
      zeigeKarte();
    };
    const ende = () => { karte = null; offen = false; fertig.hidden = true; platz.classList.remove('lauf'); stand.textContent = '';
      fuelle(platz, h('h2', {}, total ? (gesehen.size < total ? 'Runde beendet' : 'Geschafft!') : klasse != null ? 'In dieser Klasse ist nichts.' : 'Für heute ist nichts fällig.'), total > 0 && h('p', {}, `${zaehler[2]} gewusst, ${zaehler[1]} unsicher, ${zaehler[0]} nicht gewusst.`),
        h('p.leise', {}, klasse != null ? 'Gewusste Karten steigen eine Klasse, pro Tag höchstens einmal.' : total ? 'Gewusste Karten sind gespeichert und kommen später wieder, nicht gewusste morgen.' : 'Du kannst trotzdem frei üben.'),
        h('div.reihe', {}, h('a.knopf', { href: klasse != null ? '#/klassen' : '#/lernen' }, 'Zur Übersicht'), !total && klasse == null && h('a.knopf.hell', { href: `#/karten/${id}/${ordner}/frei` }, 'Frei üben'))); };
    const taste = e => {
      if (!platz.isConnected) return document.removeEventListener('keydown', taste);
      if (document.querySelector('dialog') || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === ' ' && !offen) { e.preventDefault(); aufdecken(); } else if (offen && '123'.includes(e.key)) werten(+e.key - 1);
    };
    zeigeKarte(); setTimeout(() => document.addEventListener('keydown', taste));
    return [klasse != null ? h('a.zurueck', { href: '#/klassen' }, '‹ Wie gut kann ich was?') : h('a.zurueck', { href: '#/lernen' }, '‹ Lernen'), h('h1', {}, `${f.name}${klasse != null ? `: ${L.KLASSEN[klasse]}` : frei ? ': frei üben' : ''}`), stand, platz, fertig, h('p.leise.nurpc', {}, 'Tasten: Leertaste zeigt die Antwort, 1 bis 3 bewertet.')];
  }

  // ---------- Wie gut kann ich was? ----------
  function klassen() {
    const zeile = k => `${k.vorne ?? k.frage ?? k.satz} – ${k.hinten ?? k.loesungen?.[0] ?? k.deutsch}`;
    const stapel = ([titel, alle, basis, was]) => {
      const { klassen: kl, neu } = L.nachKlasse(alle), n = alle.length - neu.length, inhalt = h('div', {});
      return [h('h3', {}, titel), h('p.leise', {}, `Abgefragt: ${n} von ${alle.length}`),
        h('ul.themen', {}, [3, 2, 1, 0].map(i => h('li', {}, h('span', {}, L.KLASSEN[i]), h('meter', { min: '0', max: String(n), value: String(kl[i].length), 'aria-label': `${L.KLASSEN[i]}: ${kl[i].length} von ${n}` }), h('b', {}, String(kl[i].length))))),
        h('div.reihe', {}, [0, 1, 2, 3].filter(i => kl[i].length).map(i => h('a.knopf.hell.klein', { href: `${basis}/${i}` }, `${L.KLASSEN[i]} üben`))),
        h('details', { ontoggle: () => inhalt.childElementCount || fuelle(inhalt, [0, 1, 2, 3].filter(i => kl[i].length).map(i => [h('p', {}, h('b', {}, `${L.KLASSEN[i]} (${kl[i].length})`)), h('ul', {}, kl[i].map(k => h('li', {}, zeile(k))))])) }, h('summary', {}, `${was} anzeigen`), inhalt)];
    };
    const bloecke = [...module()].sort((a, b) => (b.status === 'aktiv') - (a.status === 'aktiv')).map(m => {
      const st = [];
      for (const f of teile(m)) { const vor = m.faecher.length ? `${f.name}: ` : '', k = L.karten(m.id, f.ordner);
        if (k.length) st.push([`${vor}Karteikarten`, k, `#/karten/${m.id}/${f.ordner}/frei`, 'Karten']);
        for (const a of Object.keys(ART)) { const u = L.uebung(m.id, f.ordner, a); if (u.length) st.push([vor + ART[a], u, `#/uebung/${m.id}/${f.ordner}/${a}/frei`, 'Sätze']); } }
      for (const s of L.freiwillige(m.id)) if (s.karten?.length) st.push([`Auffrischung HWD: ${s.titel}`, s.karten, `#/karten/${m.id}/${s.id}/hwd`, 'Karten']);
      const offen = st.filter(x => !x[1].some(k => L.klasse(k.id) != null));
      return st.length > 0 && h('section.karte', {}, h('h2', {}, m.name), st.filter(x => !offen.includes(x)).map(stapel),
        offen.length > 0 && [h('h3', {}, 'Noch nichts abgefragt'), h('ul.planliste', {}, offen.map(([titel, alle, basis, was]) => h('li', {}, h('a.eintrag', { href: basis }, h('span', {}, titel), h('small', {}, `${alle.length} ${was} · jetzt üben`)))))]);
    }).filter(Boolean);
    return [h('a.zurueck', { href: '#/lernen' }, '‹ Lernen'), h('h1', {}, 'Wie gut kann ich was?'),
      h('p.leise', {}, 'Jede Antwort verschiebt die Karte oder den Satz. Gewusst: eine Klasse hinauf, pro Tag höchstens einmal. Die erste Antwort gibt «Gut». Unsicher oder fast richtig: eine Klasse hinunter, höchstens bis «Genügend». Nicht gewusst: «Ungenügend». «Sehr gut» heisst also: mindestens zweimal in Folge gewusst.'),
      bloecke.length ? bloecke : h('p', {}, 'Noch keine Karteikarten vorhanden.')];
  }

  // ---------- Lese- und Hörtexte ----------
  function texte(id, ordner, art) {
    const l = mod(id) && TEXT[art] ? L.textStand(id, ordner, art).alle : [];
    if (!l.length) return [h('h1', {}, 'Keine Texte gefunden')];
    return [h('a.zurueck', { href: '#/lernen' }, '‹ Lernen'), h('h1', {}, TEXT[art]), ['A2', 'B1', 'B2'].filter(s => l.some(t => t.stufe === s)).map(s => h('section.karte', {}, h('h2', {}, `Stufe ${s}`), h('ul.planliste', {}, l.filter(t => t.stufe === s).map(testZeile))))];
  }

  // ---------- Schreibaufgabe: Text schreiben, mit dem Mustertext vergleichen, selber bewerten ----------
  // Der eigene Text bleibt als Entwurf auf dem Gerät und wird nie gespeichert oder verschickt. Gespeichert wird nur die Selbstbewertung.
  function schreiben(t) {
    const SCHL = `lern-text-${t.id}`, [von, bis] = t.woerter, absaetze = s => s.split('\n').filter(z => z.trim()).map(z => h('p', {}, z));
    let alt = ''; try { alt = localStorage.getItem(SCHL) ?? ''; } catch { /* leer */ }
    const zahl = h('p.leise', { 'aria-live': 'polite' }), hinweis = h('p.fehlertext', { role: 'alert' }), unten = h('div', {});
    const woerter = () => feld.value.trim().split(/\s+/).filter(Boolean).length;
    const zaehle = () => { const n = woerter(); zahl.textContent = `${n} ${n === 1 ? 'Wort' : 'Wörter'} · Ziel ${von} bis ${bis}`; };
    const feld = h('textarea', { rows: '12', lang: 'en', 'aria-label': 'Dein Text', oninput: () => { zaehle(); hinweis.textContent = ''; try { localStorage.setItem(SCHL, feld.value); } catch { /* privater Modus */ } } }, alt);
    const knopf = h('button.knopf', { type: 'button', onclick: () => {
      if (woerter() < von / 2) return void (hinweis.textContent = 'Schreibe zuerst deinen Text. Den Mustertext siehst du erst danach.');
      feld.readOnly = true; knopf.hidden = true; vergleichen();
    } }, 'Fertig, vergleichen');

    function vergleichen() {
      const punkte = {}, maler = [], kopf = h('section.karte', { 'aria-live': 'polite' }); let fertig = false;
      const stand = () => {
        const offen = t.fragen.filter(f => punkte[f.id] == null).length;
        if (offen) return fuelle(kopf, h('h2', {}, 'Selber bewerten'), h('p', {}, `Vergleiche deinen Text mit dem Mustertext und beantworte ${offen === 1 ? 'die letzte Frage' : `die ${offen} Fragen`} oben ehrlich.`));
        const erg = { punkte: t.fragen.reduce((s, f) => s + punkte[f.id], 0), max: t.fragen.length }, themen = {};
        for (const f of t.fragen) { const x = themen[f.thema] ??= [0, 0]; x[0] += punkte[f.id]; x[1]++; }
        fertig = true; try { localStorage.removeItem(SCHL); } catch { /* egal */ }
        gespeichert(L.testSpeichern({ id: `${t.id}-${Date.now()}`, test: t.id, zeit: Date.now(), tag: heute(), ...erg, falsch: t.fragen.filter(f => punkte[f.id] < 1).map(f => f.id), themen }));
        maler.forEach(m => m());
        fuelle(kopf, h('h2', {}, 'Deine Bewertung'), h('p.gross', {}, `${prozent(erg)} %`), h('p', {}, `${erg.punkte} von ${erg.max} Punkten`),
          h('p.leise', {}, 'Dein Text wird nicht gespeichert. Kopiere ihn, wenn du ihn behalten willst.'),
          h('div.reihe', {}, h('button.knopf.hell', { type: 'button', onclick: neu }, 'Nochmals'), h('a.knopf.hell', { href: '#/lernen' }, 'Übersicht')));
      };
      const zeile = f => {
        const k = h('section.karte.antwort', {}), male = () => { const p = punkte[f.id];
          k.className = `karte antwort ${p === 1 ? 'gut' : p == null ? '' : p ? 'halb' : 'schlecht'}`;
          fuelle(k, h('p.leise', {}, f.thema, p != null && `: ${p === 1 ? 'ja' : p ? 'teilweise' : 'nein'}`), h('p.frage', {}, f.frage), h('p', {}, f.richtig), quelle(f.quelle),
            !fertig && h('div.drei', {}, [['Nein', 0], ['Teilweise', 0.5], ['Ja', 1]].map(([n, w]) => h('button.knopf.hell', { type: 'button', onclick: () => { punkte[f.id] = w; male(); stand(); } }, n)))); };
        maler.push(male); male(); return k;
      };
      fuelle(unten, h('section.karte', {}, h('h2', {}, 'Mustertext'), h('div.lesetext', { lang: 'en' }, absaetze(t.muster)), h('p.leise', {}, 'Eigener Mustertext. Es gibt viele andere gute Lösungen.')), t.fragen.map(zeile), kopf); stand();
    }
    zaehle();
    return [h('a.zurueck', { href: '#/lernen' }, '‹ Lernen'), h('h1', {}, t.titel), h('p.leise', {}, [t.stufe && `Stufe ${t.stufe}`, t.hinweis].filter(Boolean).join(' · ')),
      h('section.karte', {}, h('div.lesetext', { lang: 'en' }, absaetze(t.text))), h('section.karte', {}, feld, zahl, hinweis, knopf), unten];
  }

  // ---------- Probetest ----------
  function test(id, art) {
    const t = L.test(id); if (!t) return [h('h1', {}, 'Test nicht gefunden')];
    if (t.art === 'schreiben') return schreiben(t);
    const nurFalsche = art === 'falsch', letzte = L.resultate(id)[0], fragen = nurFalsche ? t.fragen.filter(f => letzte?.falsch.includes(f.id)) : t.fragen;
    const SCHL = `lern-test-${id}${nurFalsche ? '-falsch' : ''}`;
    let entwurf; try { entwurf = JSON.parse(localStorage.getItem(SCHL)); } catch { /* leer */ }
    entwurf ??= { seed: Date.now() % 2147483648, a: {} };
    const sichern = () => { try { localStorage.setItem(SCHL, JSON.stringify(entwurf)); } catch { /* privater Modus */ } };
    const setze = (q, w) => { entwurf.a[q] = w; sichern(); hinweis.textContent = ''; bestaetigt = false; };
    const reihe = (f, i) => f.fest ? f.optionen.map((_, j) => j) : mische(f.optionen.map((_, j) => j), (entwurf.seed + i * 7919) % 2147483648);
    let bestaetigt = false;
    const hinweis = h('p.fehlertext', { role: 'alert' });
    const leer = f => { const a = entwurf.a[f.id]; return a == null || a === '' || (Array.isArray(a) && !a.length); };

    const eingabe = (f, i) => {
      if (f.typ === 'luecke') return h('input', { type: 'text', value: entwurf.a[f.id] ?? '', 'aria-label': 'Antwort', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', oninput: e => setze(f.id, e.target.value) });
      if (f.typ === 'offen') return h('textarea', { rows: '4', 'aria-label': 'Antwort', oninput: e => setze(f.id, e.target.value) }, entwurf.a[f.id] ?? '');
      const viele = f.typ === 'mehrfach';
      return reihe(f, i).map(j => h('label.option', {}, h('input', { type: viele ? 'checkbox' : 'radio', name: f.id, checked: viele ? !!entwurf.a[f.id]?.includes(j) : entwurf.a[f.id] === j,
        onchange: e => setze(f.id, viele ? (e.target.checked ? [...(entwurf.a[f.id] ?? []), j] : entwurf.a[f.id].filter(x => x !== j)) : j) }), f.optionen[j]));
    };
    const form = h('form.testform.lauf', { onsubmit: e => {
      e.preventDefault(); const n = fragen.filter(leer).length;
      if (n && !bestaetigt) { bestaetigt = true; hinweis.textContent = `${n} ${n === 1 ? 'Frage ist' : 'Fragen sind'} noch leer. Tippe nochmals auf «Auswerten», wenn du trotzdem abgeben willst.`; return; }
      auswerten();
    } }, fragen.map((f, i) => h('fieldset', {}, h('legend', {}, `Frage ${i + 1}`), h('p.frage', {}, f.frage), f.typ === 'mehrfach' && h('p.leise', {}, 'Wähle alle richtigen Antworten.'), eingabe(f, i))),
    hinweis, h('button.knopf', { type: 'submit' }, 'Auswerten'));
    const platz = h('div', {}, fragen.length ? form : h('p', {}, 'Keine falschen Fragen zum Wiederholen.'));

    function auswerten() {
      if (nachlesen) nachlesen.hidden = false;
      const punkte = Object.fromEntries(fragen.map(f => [f.id, leer(f) ? 0 : L.bewerten(f, entwurf.a[f.id])])), kopf = h('section.karte', { 'aria-live': 'polite' }), wurzel = h('div.lauf', {}); let fertig = false;
      const text = (f, a) => f.optionen ? [a].flat().map(j => f.optionen[j]).join(' / ') : a;
      const stand = () => {
        const offen = fragen.filter(f => punkte[f.id] == null).length;
        if (offen) return fuelle(kopf, h('h2', {}, 'Fast fertig'), h('p', {}, `Vergleiche noch ${offen === 1 ? 'eine offene Antwort' : `${offen} offene Antworten`} mit der Beispiellösung und bewerte sie selber. Danach siehst du dein Resultat.`));
        const summe = fragen.reduce((s, f) => s + punkte[f.id], 0), themen = {};
        for (const f of fragen) { const x = themen[f.thema] ??= [0, 0]; x[0] += punkte[f.id]; x[1]++; }
        const erg = { punkte: summe, max: fragen.length };
        if (!fertig) { fertig = true; wurzel.classList.remove('lauf'); try { localStorage.removeItem(SCHL); } catch { /* egal */ }
          if (!nurFalsche) gespeichert(L.testSpeichern({ id: `${t.id}-${Date.now()}`, test: t.id, zeit: Date.now(), tag: heute(), ...erg, falsch: fragen.filter(f => punkte[f.id] < 1).map(f => f.id), themen })); }
        const schlecht = fragen.some(f => punkte[f.id] < 1), r = nurFalsche ? [] : L.resultate(t.id).slice(1, 6);
        fuelle(kopf, h('h2', {}, 'Resultat'), h('p.gross', {}, `${prozent(erg)} %`), h('p', {}, `${summe} von ${erg.max} Punkten`, nurFalsche && ' (Übungslauf, wird nicht gezählt)'),
          h('h3', {}, 'Nach Thema'), h('ul.themen', {}, Object.entries(themen).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]).map(([n, [a, b]]) => h('li', {}, h('span', {}, n), h('meter', { min: '0', max: String(b), value: String(a), 'aria-label': `${n}: ${a} von ${b}` }), h('b', {}, `${a}/${b}`)))),
          r.length > 0 && h('p.leise', {}, `Frühere Resultate: ${r.map(x => `${prozent(x)} %`).join(', ')}`),
          h('div.reihe', {}, schlecht && !nurFalsche && h('a.knopf', { href: `#/test/${t.id}/falsch` }, 'Falsche wiederholen'), h('button.knopf.hell', { type: 'button', onclick: neu }, 'Nochmals'), h('a.knopf.hell', { href: '#/lernen' }, 'Übersicht')));
      };
      const zeile = (f, i) => {
        const k = h('section.karte.antwort', {}), male = () => { const p = punkte[f.id], a = entwurf.a[f.id];
          k.className = `karte antwort ${p === 1 ? 'gut' : p == null ? '' : p ? 'halb' : 'schlecht'}`;
          fuelle(k, h('p.leise', {}, `Frage ${i + 1}: ${p == null ? 'selber bewerten' : p === 1 ? '✓ richtig' : p ? 'teilweise richtig' : '✗ falsch'}`), h('p.frage', {}, f.frage),
            h('p', {}, 'Deine Antwort: ', h('b', {}, leer(f) ? 'keine' : text(f, a))), f.typ === 'offen' ? h('p', {}, 'Beispiellösung: ', h('b', {}, f.richtig)) : p < 1 && h('p', {}, 'Richtig: ', h('b', {}, f.typ === 'luecke' ? f.richtig[0] : text(f, f.richtig))),
            f.erklaerung && h('p', {}, f.erklaerung), quelle(f.quelle),
            f.typ === 'offen' && !leer(f) && !fertig && h('div.drei', {}, [['Falsch', 0], ['Teilweise', 0.5], ['Richtig', 1]].map(([n, w]) => h('button.knopf.hell', { type: 'button', onclick: () => { punkte[f.id] = w; stand(); male(); } }, n)))); };
        male(); return k;
      };
      wurzel.append(kopf, ...fragen.map(zeile)); fuelle(platz, wurzel); stand(); scrollTo(0, 0);
    }
    // Lesetext steht über den Fragen. Ein Hörtext wird vorgelesen und ist erst nach dem Auswerten zu lesen.
    const lesetext = t.text && h('div.lesetext', { lang: 'en' }, t.text.split('\n').filter(z => z.trim()).map(z => h('p', {}, z)));
    const nachlesen = t.art === 'hoeren' && h('details', { hidden: true }, h('summary', {}, 'Text zum Nachlesen'), lesetext);
    const ton = h('p.leise', { 'aria-live': 'polite' }), stopp = () => { still(); ton.textContent = ''; };
    const spielen = () => { ton.textContent = ''; if (!abspielen(t.text, { A2: 0.8, B1: 0.9 }[t.stufe] ?? 1, z => { ton.textContent = { start: 'Die Stimme liest vor …', ende: 'Fertig vorgelesen.' }[z] ?? KEIN_TON; })) return meldung('Dieser Browser hat keine englische Stimme. Versuche es auf dem iPhone oder in Edge.'); addEventListener('hashchange', () => still(), { once: true }); };
    const kopfzeile = [t.art && t.stufe && `Stufe ${t.stufe}`, nurFalsche ? 'Nur die falschen Fragen vom letzten Mal' : t.hinweis].filter(Boolean).join(' · ');
    return [h('a.zurueck', { href: '#/lernen' }, '‹ Lernen'), h('h1', {}, t.titel), kopfzeile && h('p.leise', {}, kopfzeile),
      lesetext && t.art !== 'hoeren' && h('section.karte', {}, lesetext),
      t.art === 'hoeren' && h('section.karte', {}, h('p', {}, 'Lies zuerst die Fragen. Höre den Text dann zweimal, wie in der Prüfung.'), h('div.reihe', {}, h('button.knopf', { type: 'button', onclick: spielen }, 'Anhören'), h('button.knopf.hell', { type: 'button', onclick: stopp }, 'Stopp')), ton, h('p.leise', {}, 'Kein Ton? Erhöhe die Lautstärke und schalte am iPhone den Stummmodus aus.'), nachlesen), platz];
  }
  return { lernen, karten, klassen, test, texte, imModul, uebung: ueb.uebung };
}
