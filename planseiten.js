// Seiten: Lernplan, Lernzeit, Fortschritt, Modulwechsel.
import * as g from './graph.js';
import * as P from './lernplan.js';
import * as L from './lernen.js';
import * as plan from './planung.js';
import { ART, TEXT } from './uebungen.js';

const DATEI = '_Dashboard/einstellungen.json', WT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const LERNSTOFF = ['Unterlagen', 'Buchseiten', 'Zusammenfassungen'];
let E = structuredClone(P.VORGABE);
export async function laden() { E = { ...structuredClone(P.VORGABE), ...await g.jsonLesen(DATEI).then(x => x.daten, e => { if (e.status === 404) return {}; throw e; }) }; }
export const stand = () => JSON.stringify(E);
export const gewicht = (modul, fach) => E.gewicht[`${modul}|${fach}`] ?? 1;

export default function (o) {
  const { h, module, mod, dateien, meldung, versuch, oeffnen, auffrischen, zeitraum, zeitText, iso, datum, kurz, fenster, setModule, blockZeit, monat, ordnerAnlegen } = o;
  const aktive = () => module().filter(m => m.status === 'aktiv');
  const teile = m => m.faecher.length ? m.faecher.map(f => ({ name: f.name, ordner: f.ordner, pfad: `${m.ordner}/${f.ordner}` })) : [{ name: m.name, ordner: '', pfad: m.ordner }];
  const schoen = d => d.name.replace(/\.[^.]+$/, '').replaceAll('_', ' ');
  const kategorie = (d, t) => d.pfad.slice(t.pfad.length + 1).split('/');
  const lernstoff = async t => (await dateien(t.pfad)).filter(d => { const k = kategorie(d, t); return k.length > 1 && LERNSTOFF.includes(k[0]) && !L.hwdDokument(d.pfad); }).sort((a, b) => a.pfad.localeCompare(b.pfad, 'de', { numeric: true }));

  // ---------- Daten für die Berechnung ----------
  async function lage() {
    return Promise.all(aktive().flatMap(m => teile(m).map(async t => {
      const u = L.uebersicht(m.id, t.ordner), saetze = Object.keys(ART).map(art => ({ art, ...L.uebungStand(m.id, t.ordner, art) })).filter(x => x.alle.length), hier = x => x.modul === m.id && (!x.fach || x.fach === t.ordner), nurHier = x => x.modul === m.id && (x.fach ?? '') === t.ordner;
      const pr = plan.kommende(hier).find(x => ['Prüfung', 'Test'].includes(x.art)), ende = zeitraum(m)[1], docs = await lernstoff(t);
      const erstes = t === teile(m)[0] || t.ordner === m.faecher[0]?.ordner;
      return { key: `${m.id}|${t.ordner}`, name: t.name, m, ordner: t.ordner, gewicht: gewicht(m.id, t.ordner), pruefung: pr?.datum ?? null, termin: pr, frist: pr?.datum ?? (ende ? iso(ende) : null),
        faellig: u.faellig.length, neu: u.neu.length, nochNeu: u.nochNeu, karten: u.alle.length, begonnen: u.alle.length - u.nochNeu, kartenIds: [...u.alle, ...saetze.flatMap(x => x.alle)],
        uebungen: saetze.map(x => ({ art: x.art, faellig: x.faellig.length, neu: x.neu.length })),
        // Texte nur bis zur Stufe, auf der die Karteikarten stehen.
        texte: L.texte(m.id, t.ordner).filter(x => !u.stufe || x.stufe <= u.stufe).map(x => { const r = L.resultate(x.id)[0]; return { id: x.id, titel: x.titel, art: x.art, fragen: x.fragen.length, minuten: x.minuten, letzter: r?.tag, gut: !!r && r.punkte / r.max >= 0.8 }; }),
        dokumente: docs.filter(d => !L.gelesen(d.pfad)), tests: L.tests(m.id, t.ordner).map(x => ({ id: x.id, titel: x.titel, fragen: x.fragen.length, letzter: L.resultate(x.id)[0]?.tag })),
        // Aufgaben für das ganze Modul zählen beim ersten Fach, damit sie nur einmal erscheinen.
        aufgaben: plan.offene(x => nurHier(x) || (erstes && m.faecher.length > 0 && x.modul === m.id && !x.fach)) };
    }))).then(l => l.sort((a, b) => b.gewicht - a.gewicht));
  }
  function gemacht() {
    const t = plan.heute(), z = L.heuteGemacht();
    return z.wiederholt * P.MIN.faellig + z.neu * P.MIN.neu + z.satzWiederholt * P.MIN.satzFaellig + z.satzNeu * P.MIN.satzNeu + z.fragen * P.MIN.frage + z.texte * P.MIN.text + z.schreibzeit + z.dokumente * P.MIN.dokument + plan.erledigte(a => a.erledigtAm === t && mod(a.modul)?.status === 'aktiv').length * P.MIN.aufgabe;
  }

  // ---------- Lernplan ----------
  const punkt = (min, titel, unter, href, onclick, extra) => h('li', {}, h('span.minuten', {}, h('b', {}, String(min)), 'Min'), href ? h('a.eintrag', { href }, h('span', {}, titel), h('small', {}, unter)) : h('button.eintrag', { type: 'button', onclick }, h('span', {}, titel), h('small', {}, unter)), extra);
  const abhaken = (text, tun) => { const b = h('button.knopf.hell.klein', { type: 'button', onclick: versuch(async () => { b.disabled = true; try { await tun(); auffrischen(); } catch (e) { b.disabled = false; throw e; } }) }, text); return b; };
  function zeile(x) {
    const f = x.f, wo = f.m.faecher.length ? f.name : f.m.name;
    if (x.art === 'uebung') return punkt(x.min, ART[x.uebung], `${wo} · ${[x.faellig && `${x.faellig} Wiederholung`, x.neu && `${x.neu} neu`].filter(Boolean).join(', ')}`, `#/uebung/${f.m.id}/${f.ordner}/${x.uebung}${x.neu ? '' : '/faellig'}`);
    if (x.art === 'karten') return punkt(x.min, 'Karteikarten', `${wo} · ${[x.faellig && `${x.faellig} Wiederholung`, x.neu && `${x.neu} neu`].filter(Boolean).join(', ')}`, `#/karten/${f.m.id}/${f.ordner}${x.neu ? '' : '/faellig'}`);
    if (x.art === 'text') return punkt(x.min, `${TEXT[x.text.art]}: ${x.text.titel}`, `${wo} · ${x.text.art === 'schreiben' ? 'Text schreiben und vergleichen' : `${x.text.fragen} Fragen`}`, `#/test/${x.text.id}`);
    if (x.art === 'test') return punkt(x.min, `Probetest: ${x.test.titel}`, `${wo} · ${x.test.fragen} Fragen`, `#/test/${x.test.id}`);
    if (x.art === 'dokument') return punkt(x.min, `Durcharbeiten: ${schoen(x.dokument)}`, wo, null, versuch(() => oeffnen(x.dokument)), abhaken('Gemacht', () => L.gelesenSetzen(x.dokument.pfad, true)));
    const spaet = x.aufgabe.faellig < plan.heute();
    return punkt(x.min, `Aufgabe: ${x.aufgabe.titel}`, `${wo} · ${spaet ? 'überfällig seit' : 'fällig'} ${kurz(x.aufgabe.faellig)}`, null, () => o.aufgabeBearbeiten(x.aufgabe), abhaken('Gemacht', () => plan.speichern('aufgaben', { id: x.aufgabe.id, status: 'erledigt', erledigtAm: plan.heute() })));
  }
  function heuteTeil(p, naechster) {
    const titel = p.lerntag ? `${p.budget} Minuten eingeplant${p.gemacht ? `, rund ${p.gemacht} gemacht` : ''}` : 'Heute ist kein Lerntag';
    const fertig = p.lerntag && (p.gemacht > 0 || !p.liste.length);
    return [h('p.leise', {}, titel, p.haupt && p.liste.length > 0 && ` · Schwerpunkt ${p.haupt.name}`),
      p.liste.length ? [!p.lerntag && h('p', {}, 'Kurz erledigen, damit nichts liegen bleibt:'), h('ul.planliste', {}, p.liste.map(zeile))] : h('p', {}, h('b', {}, fertig && p.gemacht ? 'Für heute geschafft.' : 'Heute ist nichts zu tun.'), naechster && ` Weiter geht es ${plan.wann(naechster)}.`)];
  }
  const naechsterTag = () => { for (let i = 1; i < 8; i++) { const d = P.plus(plan.heute(), i); if (E.tage.includes(P.wochentag(d))) return d; } };
  /** Karte «Heute lernen» für Start- und Lernseite; mit Woche nur auf der Lernseite. */
  function planKarte(mitWoche) {
    const platz = h('div', {}, h('p.laden', {}, 'Wird berechnet …')), k = h('section.karte', {}, h('h2', {}, 'Heute lernen'), platz);
    lage().then(fs => {
      if (!fs.length) return platz.replaceChildren(h('p', {}, 'Kein Modul ist aktiv.'));
      const t = plan.heute(), p = P.heutePlan(t, fs, E, gemacht());
      platz.replaceChildren(...[heuteTeil(p, naechsterTag()), mitWoche && [h('h3', {}, 'Nächste 7 Tage'), woche(t, fs), h('h3', {}, 'Bis zur Prüfung oder zum Modulende'), h('ul.klar', {}, fs.map(f => h('li', {}, h('b', {}, f.name), ': ', fristText(t, f, fs))))],
        !mitWoche && h('p', {}, h('a', { href: '#/lernen' }, 'Ganzer Lernplan'))].flat(9).filter(Boolean));
    }).catch(e => { console.error(e); platz.replaceChildren(h('p.fehlertext', {}, e.message)); });
    return k;
  }
  function woche(t, fs) {
    const alle = fs.flatMap(f => f.kartenIds.map(k => L.faelligAm(k.id))).filter(Boolean);
    return h('ol.woche', {}, Array.from({ length: 7 }, (_, i) => {
      const d = P.plus(t, i), f = P.fokus(d, fs, E), n = alle.filter(x => i ? x === d : x <= d).length, da = x => mod(x.modul)?.status === 'aktiv';
      const texte = [...plan.kommende(x => da(x) && x.datum === d).map(x => h('b', {}, `${x.art}: ${x.titel}`)), ...plan.offene(a => da(a) && a.faellig === d).map(a => `Fällig: ${a.titel}`), n > 0 && `${n} ${n === 1 ? 'Wiederholung' : 'Wiederholungen'}`].filter(Boolean);
      return h('li' + (f ? '' : '.frei'), {}, h('span.tag', {}, i ? WT[P.wochentag(d)] : 'Heute'), h('div', {}, h('span', {}, f ? `${P.minutenProTag(E)} Min, Schwerpunkt ${f.name}` : 'frei'), texte.map(x => h('small', {}, x))));
    }));
  }
  function fristText(t, f, fs) {
    const was = f.termin ? `${f.termin.art} am ${kurz(f.frist)}` : f.frist ? `Modulende am ${kurz(f.frist)}` : 'kein Datum bekannt';
    if (!f.gewicht) return `${was}, im Lernplan pausiert.`;
    if (!f.karten) return `${was}. Noch keine Karteikarten.`;
    if (!f.nochNeu) return `${was}. Alle Karten mindestens einmal gelernt.`;
    const r = P.reicht(t, f, fs, E, L.NEU_PRO_TAG);
    return r?.ok ? `${was}. Noch ${f.nochNeu} neue Karten, das reicht mit ${r.proTag} pro Lerntag.` : r ? h('span.fehlertext', {}, `${was}. Noch ${f.nochNeu} neue Karten, dafür reicht die eingestellte Lernzeit nicht.`) : `${was}. Noch ${f.nochNeu} neue Karten.`;
  }

  // ---------- Lernzeit einstellen ----------
  function einstellen() {
    const fs = aktive().flatMap(m => teile(m).map(t => ({ key: `${m.id}|${t.ordner}`, name: t.name }))), fehler = h('p.fehlertext', { role: 'alert' });
    const form = h('form', { onsubmit: async ev => {
      ev.preventDefault(); const w = new FormData(form), tage = w.getAll('tag').map(Number);
      if (!tage.length) { fehler.textContent = 'Wähle mindestens einen Lerntag.'; return; }
      ok.disabled = true;
      try { E = await g.jsonAendern(DATEI, d => { d.stundenProWoche = +w.get('std'); d.tage = tage; d.gewicht = { ...d.gewicht, ...Object.fromEntries(fs.map(x => [x.key, +w.get('g:' + x.key)])) }; }, P.VORGABE); f.close(); auffrischen(); meldung('Gespeichert'); }
      catch (e) { console.error(e); fehler.textContent = e.message; ok.disabled = false; }
    } }, h('label', {}, 'Lernzeit pro Woche in Stunden', h('input', { type: 'number', name: 'std', min: '0.5', max: '30', step: '0.5', required: true, inputmode: 'decimal', value: String(E.stundenProWoche) })),
    h('fieldset', {}, h('legend', {}, 'Lerntage'), h('div.tage', {}, WT.map((t, i) => h('label', {}, h('input', { type: 'checkbox', name: 'tag', value: String(i), checked: E.tage.includes(i) }), t)))),
    fs.map(x => h('label', {}, x.name, h('select', { name: 'g:' + x.key }, [[2, 'Priorität: zuoberst, doppelte Zeit'], [1, 'Normal'], [0, 'Pausieren']].map(([v, t]) => h('option', { value: String(v), selected: (E.gewicht[x.key] ?? 1) === v }, t))))),
    fehler), ok = h('button.knopf', { type: 'submit' }, 'Speichern'); form.append(ok);
    const f = fenster('Lernzeit einstellen', form);
  }
  const lernplanSeite = () => [planKarte(true), h('div.reihe', {}, h('button.knopf.hell', { type: 'button', onclick: einstellen }, `Lernzeit einstellen (${E.stundenProWoche} Std. pro Woche)`), h('a.knopf.hell', { href: '#/fortschritt' }, 'Fortschritt und Noten'))];

  // ---------- Fortschritt ----------
  async function werte(m) {
    const docs = (await Promise.all(teile(m).map(lernstoff))).flat(), u = L.uebersicht(m.id), ts = L.tests(m.id), aufg = [plan.erledigte(a => a.modul === m.id).length, plan.offene(a => a.modul === m.id).length];
    const letzte = ts.map(t => L.resultate(t.id)[0]).filter(Boolean), p = [];
    if (u.alle.length) p.push(['Karten, die sitzen', u.sicher, u.alle.length]);
    const s = Object.keys(ART).map(a => L.uebungStand(m.id, undefined, a)), zahl = k => s.reduce((n, x) => n + k(x), 0);
    if (zahl(x => x.alle.length)) p.push(['Sätze, die sitzen', zahl(x => x.sicher), zahl(x => x.alle.length)]);
    if (docs.length) p.push(['Unterlagen durchgearbeitet', docs.filter(d => L.gelesen(d.pfad)).length, docs.length]);
    const tx = L.texte(m.id); if (tx.length) p.push(['Prüfungsaufgaben gemacht', tx.filter(t => L.resultate(t.id).length).length, tx.length]);
    if (ts.length) p.push(['Probetests, letztes Resultat', Math.round(letzte.reduce((s, r) => s + 100 * r.punkte / r.max, 0) / ts.length), 100, '%']);
    return { teile: p, gesamt: p.length ? Math.round(100 * p.reduce((s, x) => s + x[1] / x[2], 0) / p.length) : null, aufgaben: aufg };
  }
  const balken = (wert, max, text) => h('meter.lang', { min: '0', max: String(max), value: String(wert), 'aria-label': text });
  function kurzStand(m) {
    const k = h('div.fortschritt', {}); werte(m).then(w => { if (w.gesamt != null) k.replaceChildren(h('a', { href: '#/fortschritt' }, `Fortschritt ${w.gesamt} %`), balken(w.gesamt, 100, `Fortschritt ${m.name}`)); }).catch(() => {}); return k;
  }
  function standKarte(m) {
    const platz = h('div', {}, h('p.laden', {}, 'Wird berechnet …'));
    werte(m).then(w => platz.replaceChildren(...[w.gesamt != null ? [h('p.gross', {}, `${w.gesamt} %`), balken(w.gesamt, 100, 'Gesamt')] : h('p.leise', {}, 'Noch nichts zum Messen: Es fehlen Karten, Tests und Unterlagen.'),
      h('ul.themen', {}, w.teile.map(([t, a, b, e]) => h('li', {}, h('span', {}, t), balken(a, b, t), h('b', {}, e ? `${a} %` : `${a}/${b}`)))), h('p.leise', {}, `Aufgaben: ${w.aufgaben[0]} erledigt, ${w.aufgaben[1]} offen`)].flat(9))).catch(e => platz.replaceChildren(h('p.fehlertext', {}, e.message)));
    return h('section.karte', {}, h('h2', {}, h('a', { href: `#/modul/${m.id}` }, m.name)), h('p.leise', {}, zeitText(m)), platz);
  }
  function noten() {
    const l = [...plan.vergangene(() => true), ...plan.kommende(() => true)].filter(t => t.note != null || t.resultat), schluss = module().filter(m => m.note != null);
    if (!l.length && !schluss.length) return h('p.leise', {}, 'Noch keine Noten eingetragen.');
    return h('table', {}, h('thead', {}, h('tr', {}, ['Modul', 'Was', 'Note'].map(x => h('th', {}, x)))), h('tbody', {}, module().flatMap(m => [
      ...l.filter(t => t.modul === m.id).map(t => h('tr', {}, h('td', {}, m.name), h('td', {}, `${t.art}: ${t.titel}`, h('small', {}, ` ${datum(new Date(t.datum + 'T12:00'))}`)), h('td', {}, h('b', {}, t.note != null ? String(t.note) : ''), t.resultat && h('small', {}, ` ${t.resultat}`)))),
      ...(m.note != null ? [h('tr.schluss', {}, h('td', {}, m.name), h('td', {}, 'Abschlussnote'), h('td', {}, h('b', {}, String(m.note))))] : [])])));
  }
  const fortschritt = () => [h('h1', {}, 'Fortschritt und Noten'), o.studium(), h('div.zwei', {}, aktive().map(standKarte)),
    h('p.leise', {}, 'Der Prozentwert ist der Durchschnitt der angezeigten Balken. Eine Karte sitzt, wenn du sie mehrmals hintereinander gewusst hast und sie erst nach 14 Tagen oder später wiederkommt.'),
    h('section.karte', {}, h('h2', {}, 'Noten'), noten())];

  // ---------- Modulwechsel ----------
  function wechsel() {
    const a = aktive(), g2 = module().filter(m => m.status === 'geplant').sort((x, y) => (x.block ?? 99) - (y.block ?? 99) || x.id.localeCompare(y.id)), heute = plan.heute(), fehler = h('p.fehlertext', { role: 'alert' });
    const fertigDefault = m => { const e = zeitraum(m)[1]; return !!e && iso(e) <= P.plus(heute, 14); };
    const zu = a.map(m => { const offen = plan.offene(x => x.modul === m.id).length, fehlt = plan.vergangene(t => t.modul === m.id && plan.ohneResultat(t)).length;
      return h('fieldset', {}, h('legend', {}, m.name), h('label.option', {}, h('input', { type: 'checkbox', name: 'zu', value: m.id, checked: fertigDefault(m), onchange: () => { if (!blockVonHand) form.elements.block.value = String(vorBlock()); pruefen(); } }), 'Abschliessen und ins Archiv verschieben'),
        h('label', {}, 'Abschlussnote (freiwillig, 1 bis 6)', h('input', { type: 'number', name: `note:${m.id}`, min: '1', max: '6', step: '0.01', inputmode: 'decimal' })),
        offen + fehlt > 0 && h('p.leise', {}, `Noch offen: ${[offen && `${offen} ${offen === 1 ? 'Aufgabe' : 'Aufgaben'}`, fehlt && `${fehlt} fehlende Resultate`].filter(Boolean).join(', ')}. Das bleibt im Archiv sichtbar.`)); });
    const wahl = n => h('label', {}, `${n + 1}. neues Modul`, h('select', { name: 'neu', onchange: () => pruefen() }, h('option', { value: '' }, 'keines'), g2.map(m => h('option', { value: m.id }, `${m.name}${m.block ? ` (${m.block}. Block)` : ''}`))));
    const wahlen = [wahl(0), wahl(1)], ok = h('button.knopf', { type: 'submit' }, 'Modulwechsel ausführen');
    const lesen = () => { const w = new FormData(form); return { w, zu: w.getAll('zu'), neu: w.getAll('neu').filter(Boolean) }; };
    const pruefen = () => { const { zu, neu } = lesen(), n = a.length - zu.length + neu.length; let t = '';
      if (new Set(neu).size < neu.length) t = 'Wähle zwei verschiedene Module.'; else if (n > 2) t = `Dann wären ${n} Module aktiv, möglich sind zwei. Schliesse zuerst eines ab.`;
      fehler.textContent = t; ok.disabled = !!t || (!zu.length && !neu.length); return !t; };
    const form = h('form.testform', { onsubmit: async ev => {
      ev.preventDefault(); if (!pruefen()) return; const { w, zu, neu } = lesen(); ok.disabled = true; ok.textContent = 'Wird ausgeführt …';
      try {
        for (const id of neu) await ordnerAnlegen(mod(id));
        await setModule(d => {
          for (const m of d.module) {
            if (zu.includes(m.id)) { m.status = 'abgeschlossen'; m.abgeschlossenAm = heute; const n = w.get(`note:${m.id}`); if (n) m.note = +n; }
            if (neu.includes(m.id)) { m.status = 'aktiv'; m.block ??= +w.get('block'); }
          }
        });
        location.hash = '#/'; meldung('Modulwechsel ausgeführt');
      } catch (e) { console.error(e); fehler.textContent = e.message; ok.disabled = false; ok.textContent = 'Modulwechsel ausführen'; }
    } });
    const letzterBlock = Math.max(0, ...module().filter(m => m.status !== 'geplant').map(m => m.block ?? 0)), nBlock = Math.max(Math.ceil(module().length / 2), letzterBlock) + 1, vorBlock = () => a.length && !form.querySelector('input[name=zu]:checked') ? Math.max(1, letzterBlock) : letzterBlock + 1;
    let blockVonHand = false;
    form.append(h('h2', {}, '1. Abschliessen'), ...(a.length ? zu : [h('p.leise', {}, 'Kein Modul ist aktiv.')]), h('h2', {}, '2. Neu starten'), h('section.karte', {}, ...wahlen,
      h('label', {}, 'Platz im Zeitstrahl (für Module ohne Platz)', h('select', { name: 'block', onchange: () => { blockVonHand = true; } }, Array.from({ length: nBlock }, (_, i) => { const [x, y] = blockZeit(i + 1); return h('option', { value: String(i + 1) }, `${i + 1}. Block (${monat(x)} – ${monat(y)})`); }))),
      h('p.leise', {}, 'Die Ordner für die neuen Unterlagen werden automatisch angelegt. Dateien vom PC folgen beim nächsten täglichen Abgleich.')), fehler, ok);
    form.elements.block.value = String(vorBlock()); setTimeout(pruefen);
    return [h('a.zurueck', { href: '#/module' }, '‹ Module'), h('h1', {}, 'Modulwechsel'), h('p', {}, 'Es wird nichts gelöscht. Mit «Bearbeiten» kannst du ein Modul später wieder auf «Aktiv» setzen.'), form];
  }
  return { planKarte, lernplanSeite, fortschritt, kurzStand, wechsel };
}
