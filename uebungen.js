// Sprachübungen mit ganzen Sätzen: schreiben in beide Richtungen und sprechen. Alles läuft auf dem Gerät, ohne KI.
// Aufnahmen bleiben im Speicher des Browsers, bis die nächste Karte kommt. Sie werden nie gespeichert oder verschickt.
import * as L from './lernen.js';
import { wann } from './planung.js';

export const ART = { en: 'Deutsch auf Englisch schreiben', de: 'Englisch auf Deutsch schreiben', sp: 'Englisch sprechen' };

const KURZ = [[/\bcan't\b/g, 'can not'], [/\bcannot\b/g, 'can not'], [/\bwon't\b/g, 'will not'], [/n't\b/g, ' not'], [/\blet's\b/g, 'let us'], [/'m\b/g, ' am'], [/'re\b/g, ' are'], [/'ve\b/g, ' have'], [/'ll\b/g, ' will'], [/\b(it|he|she|that|what|where|there|who|how)'s\b/g, '$1 is']];
export const normal = s => KURZ.reduce((t, [a, b]) => t.replace(a, b), String(s ?? '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/ß/g, 'ss').replace(/\be-mail/g, 'email').replace(/[.,!?;:"«»„“”()]/g, '')).replace(/\s+/g, ' ').trim();

/** Vergleicht zwei Sätze Wort für Wort. Liefert die Nummern der Wörter, die im anderen Satz fehlen, und die Übereinstimmung 0 bis 1. */
export function vergleich(a, b) {
  const w = s => s.trim().split(/\s+/).flatMap((t, i) => normal(t).split(' ').filter(Boolean).map(x => ({ x, i }))), A = w(a), B = w(b);
  const T = Array.from({ length: A.length + 1 }, () => Array(B.length + 1).fill(0));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) T[i][j] = A[i].x === B[j].x ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const inA = new Set(), inB = new Set(); let i = 0, j = 0;
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i].x === B[j].x) { i++; j++; }
    else if (j >= B.length || (i < A.length && T[i + 1][j] >= T[i][j + 1])) inA.add(A[i++].i);
    else inB.add(B[j++].i);
  }
  return { a: inA, b: inB, gleich: A.length + B.length ? 2 * T[0][0] / (A.length + B.length) : 0 };
}

// ---------- Computerstimme ----------
const synth = globalThis.speechSynthesis; synth?.getVoices(); // Der erste Aufruf lädt die Stimmen.
/** Britische Stimme zuerst, und lieber eine, die auf dem Gerät selber läuft. */
const englische = () => { const wert = v => (v.localService ? 2 : 0) + (/en[-_]GB/i.test(v.lang) ? 1 : 0); return (synth?.getVoices() ?? []).filter(v => /^en/i.test(v.lang)).sort((a, b) => wert(b) - wert(a)); };
const stimme = () => englische()[0];
// Die Stimmen sagen nicht, ob sie männlich oder weiblich sind: Das steht nur im Namen.
const FRAU = /\b(female|woman|hazel|susan|zira|sonia|libby|maisie|aria|jenny|michelle|samantha|karen|moira|tessa|kate|serena|martha|catherine|stephanie|fiona|natasha|clara|emma|ava|allison|nicky|zoe|heera|linda|molly|bella|hollie|olivia|abbi)\b/i;
const MANN = /\b(male|man|george|david|mark|ryan|thomas|guy|daniel|arthur|oliver|rishi|aaron|gordon|james|william|liam|ravi|christopher|eric|roger|steffan|brian|andrew|alfie|elliot|ethan|noah|tom)\b/i;
const art = name => FRAU.test(name) ? 'w' : MANN.test(name) ? 'm' : '';
/** Je eine Stimme für einen Mann und eine Frau im Gespräch. eine: Das Gerät hat nur eine Stimme, dann spricht die zweite Person tiefer. */
function paar() {
  const alle = englische();
  if (apfel) { // Auf dem iPhone wählt das Gerät die Stimme selber: britisch ist ein Mann, amerikanisch eine Frau.
    const w = ['en-US', 'en-AU', 'en-IE', 'en-ZA'].find(l => !alle.length || alle.some(v => v.lang.replace('_', '-') === l));
    return { m: { lang: 'en-GB' }, w: { lang: w ?? 'en-GB' }, eine: !w };
  }
  let m = alle.find(v => art(v.name) === 'm'), w = alle.find(v => art(v.name) === 'w');
  m ??= alle.find(v => v !== w && v.name !== w?.name); w ??= alle.find(v => v !== m && v.name !== m?.name);
  const von = v => ({ lang: v?.lang ?? 'en-GB', voice: v });
  return { m: von(m ?? w), w: von(w ?? m), eine: !m || !w };
}
const apfel = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPhone und iPad
export const KEIN_TON = 'Die Stimme startet nicht. Schliesse die App ganz, öffne sie neu und versuche es nochmals.';
let laufend = [], wache; // Die Sätze bleiben vermerkt, sonst räumt sie der Browser mitten im Vorlesen weg.
/** Spricht die Teile nacheinander. zustand meldet «start», «ende», «fehler» oder «stumm» (nach 4 Sekunden noch nichts gesprochen). */
function vorlesen(teile, zustand = () => {}) {
  if (!synth) return false;
  const v = stimme(); if (!v && synth.getVoices().length) return false;
  const besetzt = synth.speaking || synth.pending; let gestartet = false;
  still(besetzt); // Nur abbrechen, wenn etwas läuft: Safari verschluckt sonst den nächsten Satz.
  const zwei = teile.some(t => t.rolle) ? paar() : null;
  const neu = laufend = teile.map(({ text, tempo = 0.9, rolle, nr = 0, tief }, i) => {
    const s = rolle ? zwei[rolle] : { lang: apfel ? 'en-GB' : v?.lang ?? 'en-GB', voice: apfel ? null : v }; // Auf dem iPhone wählt das Gerät die Stimme selber.
    const u = new SpeechSynthesisUtterance(text); u.lang = s.lang; if (s.voice) u.voice = s.voice; u.rate = tempo; u.pitch = tief || (zwei?.eine && nr % 2 === 1) ? 0.7 : 1;
    u.onstart = () => { if (laufend === neu && !gestartet) { gestartet = true; zustand('start'); } };
    u.onend = () => { if (laufend === neu && i === teile.length - 1) { clearTimeout(wache); laufend = []; zustand('ende'); } };
    u.onerror = e => { if (laufend !== neu || e.error === 'canceled' || e.error === 'interrupted') return; clearTimeout(wache); laufend = []; zustand('fehler'); };
    return u;
  });
  const los = () => { if (laufend !== neu) return; if (synth.paused) synth.resume(); neu.forEach(u => synth.speak(u)); wache = setTimeout(() => { if (laufend === neu && !gestartet) zustand('stumm'); }, 4000); };
  if (besetzt) setTimeout(los, 250); else los();
  return true;
}

const FRAUEN = /^(Sarah|Anna|Karen|Lisa|Nicole|Emma|Laura|Julia|Maria|Kate|Emily|Sophie|Helen|Claire|Rachel|Susan|Mary|Linda|Olivia|Lucy|Amy|Jane|Alice|Eva|Nina|Sandra|Hannah|Mia|Zoe|Grace|Woman|Girl|Mother)$/;
const MAENNER = /^(James|Ben|Mark|Andreas|Tom|David|Peter|Paul|John|Michael|Daniel|Simon|Martin|Thomas|Robert|Richard|George|Jack|Harry|Oliver|Luke|Adam|Steve|Brian|Kevin|Man|Boy|Father)$/;
/** Liest einen längeren Text Satz für Satz vor. Zeilen mit «Name: » sind ein Gespräch: Ein Mann und eine Frau sprechen mit verschiedenen Stimmen. */
export function abspielen(text, tempo = 0.9, zustand) {
  const zeilen = text.split('\n').map(z => [z.match(/^([A-Z][a-z]+): (.*)$/), z]), namen = [...new Set(zeilen.map(([m]) => m?.[1]).filter(Boolean))];
  // Der Name sagt, wer Mann und wer Frau ist. Sagt er es nicht (Host, Waiter), ist es das Gegenteil der anderen Person.
  const rollen = namen.map(n => FRAUEN.test(n) ? 'w' : MAENNER.test(n) ? 'm' : '');
  rollen.forEach((r, i) => { if (!r) { const andere = rollen.find(Boolean) ?? 'w'; rollen[i] = i < 2 ? (andere === 'm' ? 'w' : 'm') : 'mw'[i % 2]; } });
  const teile = [];
  for (const [m, zeile] of zeilen) {
    const nr = m ? namen.indexOf(m[1]) : 0, rolle = m ? rollen[nr] : undefined, tief = m && rollen.indexOf(rolle) < nr; // Zwei Männer oder zwei Frauen: Die spätere Person spricht tiefer.
    for (const satz of (m ? m[2] : zeile).match(/.+?[.!?]+(?=\s+[A-Z]|$)|.+$/g) ?? []) teile.push({ text: satz.trim(), tempo, rolle, nr, tief });
  }
  return vorlesen(teile, zustand);
}
export function still(abbrechen = true) { clearTimeout(wache); laufend = []; if (abbrechen) synth?.cancel(); }
export const TEXT = { lesen: 'Lesen', hoeren: 'Hören', sprache: 'Use of English', schreiben: 'Texte schreiben' };

export default function ({ h, mod, meldung, teile, fuelle, mische, quelle, gespeichert }) {
  const sprich = t => vorlesen([{ text: t }], z => (z === 'stumm' || z === 'fehler') && meldung(KEIN_TON)) || meldung('Dieser Browser hat keine englische Stimme. Versuche es auf dem iPhone oder in Edge.');
  const hoeren = (text, name = 'Computerstimme') => h('button.knopf.hell', { type: 'button', onclick: () => sprich(text) }, name);

  /** Die vier Übungsarten eines Sprachfachs, in fester Reihenfolge. */
  function liste(m, f) {
    const zeile = (nr, titel, u, href) => { const n = u.faellig.length + u.neu.length, da = m.status === 'aktiv' && n > 0;
      return h('li', {}, h('a.eintrag', { href: href + (da ? '' : '/frei') }, h('span', {}, `${nr}. ${titel}`),
        h('small', {}, da ? h('b', {}, `Heute ${[u.faellig.length && `${u.faellig.length} Wiederholung`, u.neu.length && `${u.neu.length} neu`].filter(Boolean).join(', ')}`) : 'Für heute fertig', da ? '' : u.naechste ? `, nächste Wiederholung ${wann(u.naechste)}` : '', u.stufe ? ` · Stufe ${u.stufe}: ${u.stufeGewusst} von ${u.stufeTotal} gewusst` : ` · ${u.gewusst} von ${u.alle.length} gewusst`)),
      da && h('a.knopf.hell.klein', { href: href + '/frei', 'aria-label': `${titel}: frei üben` }, 'Frei üben')); };
    const k = L.uebersicht(m.id, f), arten = [k.alle.length && ['Karteikarten', k, `#/karten/${m.id}/${f}`], ...Object.keys(ART).map(a => { const u = L.uebungStand(m.id, f, a); return u.alle.length && [ART[a], u, `#/uebung/${m.id}/${f}/${a}`]; })].filter(Boolean);
    const texte = Object.keys(TEXT).map(a => [a, L.textStand(m.id, f, a)]).filter(x => x[1].alle.length);
    return h('ul.planliste', {}, arten.map((x, i) => zeile(i + 1, ...x)), texte.map(([a, t], i) => h('li', {}, h('a.eintrag', { href: `#/test/${t.naechster.id}` }, h('span', {}, `${arten.length + i + 1}. ${TEXT[a]}`),
      h('small', {}, `Als Nächstes: ${t.naechster.titel} · Stufe ${t.stufe}: ${t.stufeGemacht} von ${t.stufeTotal} gemacht`)), h('a.knopf.hell.klein', { href: `#/texte/${m.id}/${f}/${a}`, 'aria-label': `${TEXT[a]}: alle ${a === 'sprache' || a === 'schreiben' ? 'Aufgaben' : 'Texte'}` }, a === 'sprache' || a === 'schreiben' ? 'Alle Aufgaben' : 'Alle Texte'))));
  }

  function uebung(id, ordner, art, wie, kl) {
    const m = mod(id), f = m && teile(m).find(x => x.ordner === ordner);
    if (!f || !ART[art]) return [h('h1', {}, 'Übung nicht gefunden')];
    const frei = wie === 'frei', klasse = L.KLASSEN[kl] ? +kl : null, u = L.uebungStand(id, ordner, art), stapel = klasse != null ? mische(L.klassenRunde(u.alle, klasse, 10), Date.now() % 2147483648) : frei ? mische(L.freieRunde(u.alle, 10), Date.now() % 2147483648) : wie === 'faellig' ? u.faellig : [...u.faellig, ...u.neu];
    const total = stapel.length, zaehler = [0, 0, 0], gesehen = new Set(), platz = h('section.karte.lauf', {}), stand = h('p.leise', { 'aria-live': 'polite' });
    const fertig = h('button.knopf.hell', { type: 'button', hidden: true, onclick: () => ende() }, 'Runde beenden');
    let k, aufraeumen = () => {};

    const werten = w => {
      aufraeumen(); aufraeumen = () => {}; stapel.shift();
      if (!gesehen.has(k.id)) { gesehen.add(k.id); zaehler[w]++; gespeichert(L.antwort(k.id, w, frei)); }
      if (w === 0) stapel.splice(Math.min(3, stapel.length), 0, k); // kommt in dieser Runde nochmals
      zeige();
    };
    const drei = namen => h('div.drei', {}, namen.map((t, i) => h('button.knopf.hell' + ['.rot', '', '.gruen'][i], { type: 'button', onclick: () => werten(i) }, t)));
    function zeige() {
      k = stapel[0]; if (!k) return ende();
      fertig.hidden = !gesehen.size;
      stand.textContent = `${gesehen.size} von ${total} gemacht${stapel.length > total - gesehen.size ? `, ${stapel.length - (total - gesehen.size)} zum Wiederholen` : ''}${k.stufe ? ` · Stufe ${k.stufe}` : ''}${L.klasse(k.id) != null ? ` · ${L.KLASSEN[L.klasse(k.id)]}` : ''}`;
      (art === 'sp' ? sprechen : schreiben)();
    }
    const ende = () => { aufraeumen(); aufraeumen = () => {}; fertig.hidden = true; platz.classList.remove('lauf'); stand.textContent = '';
      fuelle(platz, h('h2', {}, total ? (gesehen.size < total ? 'Runde beendet' : 'Geschafft!') : klasse != null ? 'In dieser Klasse ist nichts.' : 'Für heute ist nichts fällig.'), total > 0 && h('p', {}, `${zaehler[2]} gut, ${zaehler[1]} fast, ${zaehler[0]} noch nicht.`),
        h('p.leise', {}, klasse != null ? 'Gute Sätze steigen eine Klasse, pro Tag höchstens einmal.' : total ? 'Gute Sätze sind gespeichert und kommen später wieder, schwierige morgen.' : 'Du kannst trotzdem frei üben.'),
        h('div.reihe', {}, h('a.knopf', { href: klasse != null ? '#/klassen' : '#/lernen' }, 'Zur Übersicht'), !total && klasse == null && h('a.knopf.hell', { href: `#/uebung/${id}/${ordner}/${art}/frei` }, 'Frei üben'))); };

    // ---------- Schreiben ----------
    function schreiben() {
      const englisch = art === 'en', feld = h('textarea', { rows: '2', lang: englisch ? 'en' : 'de-CH', 'aria-label': englisch ? 'Dein Satz auf Englisch' : 'Dein Satz auf Deutsch', autocomplete: 'off', autocapitalize: 'sentences', autocorrect: 'off', spellcheck: 'false',
        onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!e.repeat) pruefen(); } } });
      const pruefen = () => {
        const a = feld.value.trim(), richtig = k.loesungen.some(l => normal(l) === normal(a));
        const nah = k.loesungen.map(l => ({ l, v: vergleich(a, l) })).sort((x, y) => y.v.gleich - x.v.gleich)[0], muster = a && !richtig ? nah.l : k.loesungen.find(l => normal(l) === normal(a)) ?? k.loesungen[0], andere = k.loesungen.filter(l => l !== muster).slice(0, 3);
        const mark = (s, menge) => s.trim().split(/\s+/).flatMap((w, i) => [i > 0 && ' ', menge.has(i) ? h('mark', {}, w) : w]);
        const weiter = h('button.knopf', { type: 'button', onclick: () => werten(richtig ? 2 : 0) }, 'Weiter'), sprachlos = richtig || !a;
        fuelle(platz, h('div.vorne', { lang: englisch ? 'de-CH' : 'en' }, k.frage), h('div.loesung', { 'aria-live': 'polite' },
          richtig ? h('p.richtig', {}, '✓ Richtig') : h('p', {}, h('b', {}, a ? 'Vergleiche deinen Satz' : 'So heisst der Satz')),
          a && !richtig && h('p', {}, 'Dein Satz: ', mark(a, nah.v.a)), h('p', {}, 'Lösung: ', h('b', {}, a && !richtig ? mark(muster, nah.v.b) : muster)),
          andere.length > 0 && h('p.leise', {}, `Auch richtig: ${andere.join(' / ')}`)),
        sprachlos ? weiter : [h('p.leise', {}, 'Andere Wörter können auch stimmen. Bewerte selber:'), drei(['Falsch', 'Fast richtig', 'Auch richtig'])],
        k.regel && h('p.leise', {}, `Merke: ${k.regel}`), h('div.reihe', {}, hoeren(englisch ? muster : k.frage, 'Englisch anhören')), quelle(k.quelle));
        if (sprachlos) weiter.focus({ preventScroll: true });
      };
      fuelle(platz, h('p.leise', {}, englisch ? 'Schreibe den Satz auf Englisch.' : 'Schreibe den Satz auf Deutsch.'), h('div.vorne', { lang: englisch ? 'de-CH' : 'en' }, k.frage), feld, h('button.knopf.oben', { type: 'button', onclick: pruefen }, 'Prüfen'));
      if (gesehen.size) feld.focus({ preventScroll: true });
    }

    // ---------- Sprechen ----------
    function sprechen() {
      const frage = !!k.beispiel, hinweis = h('p.leise', { 'aria-live': 'polite' }), ton = h('div', {}), unten = h('div', {}); let rec, strom, url, zu = false, uhr;
      const stille = () => { clearTimeout(uhr); strom?.getTracks().forEach(t => t.stop()); strom = null; };
      const weg = () => { zu = true; still(); if (rec?.state === 'recording') rec.stop(); stille(); if (url) URL.revokeObjectURL(url); url = null; removeEventListener('hashchange', weg); };
      aufraeumen = weg; addEventListener('hashchange', weg);
      const offen = () => { if (unten.childElementCount) return;
        fuelle(unten, frage && [h('p', {}, 'Beispielantwort: ', h('b', { lang: 'en' }, k.beispiel)), h('div.reihe', {}, hoeren(k.beispiel, 'Beispiel anhören'))], quelle(k.quelle), h('p.leise', {}, 'Wie ging es?'), drei(['Nochmals üben', 'Geht so', 'Gut'])); };
      const knopf = h('button.knopf', { type: 'button', onclick: async () => {
        if (rec?.state === 'recording') return rec.stop();
        still(); knopf.disabled = true;
        try {
          if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) throw new Error('fehlt');
          strom = await navigator.mediaDevices.getUserMedia({ audio: true }); if (zu) return stille();
          const teileTon = []; rec = new MediaRecorder(strom);
          rec.ondataavailable = e => { if (e.data.size) teileTon.push(e.data); };
          rec.onstop = () => { stille(); if (zu) return; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(new Blob(teileTon, { type: rec.mimeType }));
            fuelle(ton, h('p.leise', {}, 'Deine Aufnahme:'), h('audio', { controls: true, src: url })); knopf.textContent = 'Nochmals aufnehmen'; knopf.classList.remove('nimmtauf'); hinweis.textContent = 'Höre zuerst dich, dann die Computerstimme.'; offen(); };
          rec.start(); uhr = setTimeout(() => rec.state === 'recording' && rec.stop(), 6e4); fuelle(ton); knopf.textContent = 'Aufnahme beenden'; knopf.classList.add('nimmtauf'); hinweis.textContent = 'Aufnahme läuft. Sprich jetzt, höchstens eine Minute.';
        } catch (e) { stille(); hinweis.textContent = e.name === 'NotAllowedError' ? 'Das Mikrofon ist nicht freigegeben. Du kannst laut sprechen und ohne Aufnahme weitermachen.' : 'Hier ist keine Aufnahme möglich. Sprich laut und mache ohne Aufnahme weiter.'; offen(); }
        finally { knopf.disabled = false; }
      } }, 'Aufnehmen');
      fuelle(platz, h('p.leise', {}, frage ? 'Antworte frei auf Englisch, in zwei bis drei Sätzen.' : 'Lies den Satz laut auf Englisch.'), h('div.vorne', { lang: 'en' }, k.satz), h('p.leise.mitte', {}, k.deutsch),
        h('div.reihe', {}, knopf, hoeren(k.satz, frage ? 'Frage anhören' : 'Computerstimme'), h('button.knopf.hell', { type: 'button', onclick: offen }, 'Ohne Aufnahme')), hinweis, ton, unten);
      if (gesehen.size) knopf.focus({ preventScroll: true });
    }

    zeige();
    return [klasse != null ? h('a.zurueck', { href: '#/klassen' }, '‹ Wie gut kann ich was?') : h('a.zurueck', { href: '#/lernen' }, '‹ Lernen'), h('h1', {}, `${ART[art]}${klasse != null ? `: ${L.KLASSEN[klasse]}` : frei ? ': frei üben' : ''}`), stand, platz, fertig, art === 'sp' && h('p.leise', {}, 'Deine Aufnahme bleibt auf dem Gerät und wird nicht gespeichert.')];
  }
  return { liste, uebung };
}
