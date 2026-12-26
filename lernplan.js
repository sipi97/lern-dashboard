// Rechnet aus, was heute und in den nächsten Tagen dran ist. Reine Berechnung ohne Anzeige und ohne Netz.
// Regeln: Fällige Wiederholungen und dringende Aufgaben kommen immer zuerst. Die restliche Lernzeit gehört einem Schwerpunktfach.
// Ab 14 Tagen vor einer Prüfung ist es dieses Fach, sonst wechseln sich die Fächer ab (nach Gewicht).
export const MIN = { faellig: 0.5, neu: 1, satzFaellig: 1, satzNeu: 1.5, frage: 1, dokument: 25, aufgabe: 30, text: 4 };
export const VORGABE = { version: 1, stundenProWoche: 3, tage: [0, 2, 4, 6], gewicht: {} }; // Mo, Mi, Fr, So
const nr = s => Math.round(Date.parse(s + 'T00:00Z') / 864e5);
export const plus = (s, n) => new Date((nr(s) + n) * 864e5).toISOString().slice(0, 10);
export const diff = (von, bis) => nr(bis) - nr(von);
export const wochentag = s => (nr(s) + 3) % 7; // 0 = Montag

export const minutenProTag = e => e.tage.length ? Math.round(e.stundenProWoche * 60 / e.tage.length) : 0;
const lerntagNr = (s, tage) => { const i = [...tage].sort().indexOf(wochentag(s)); return i < 0 ? null : Math.floor((nr(s) + 3) / 7) * tage.length + i; };
export const lerntage = (von, bis, tage) => { let n = 0; for (let d = von; d <= bis; d = plus(d, 1)) if (tage.includes(wochentag(d))) n++; return n; };

/** Drei Lerntage pro Woche haben eine Prüfungsaufgabe: Lesen, Hören, Use of English. Jede zweite Woche kommt an einem vierten Tag ein Text zum Schreiben dazu.
 *  Bei weniger als vier Lerntagen wechseln sich die Arten ab. */
export function textArt(tag, tage) {
  const n = lerntagNr(tag, tage), l = tage.length; if (n == null) return null;
  if (l < 4) return ['lesen', 'hoeren', 'sprache', 'lesen', 'hoeren', 'sprache', 'schreiben'][n % 7];
  const i = n % l, a = Math.floor((l - 1) / 3), b = l - 1 - a, c = [...Array(l).keys()].reverse().find(x => x !== a && x !== b); // nicht am ersten Lerntag: Dort sind nach dem Wochenende am meisten Wiederholungen
  const d = [...Array(l).keys()].reverse().find(x => x !== a && x !== b && x !== c);
  return i === a ? 'lesen' : i === b ? 'hoeren' : i === c ? 'sprache' : i === d && Math.floor(n / l) % 2 === 0 ? 'schreiben' : null;
}

/** Schwerpunktfach eines Tages oder null, wenn kein Lerntag ist. */
export function fokus(tag, faecher, e) {
  const n = lerntagNr(tag, e.tage); if (n == null) return null;
  let l = faecher.filter(f => f.gewicht > 0);
  const mitStoff = l.filter(f => f.karten || f.uebungen?.length || f.dokumente.length || f.aufgaben.length); // Ein Fach ohne Stoff bekommt keinen Schwerpunkttag.
  if (mitStoff.length) l = mitStoff;
  const bald = l.filter(f => f.pruefung && diff(tag, f.pruefung) >= 0 && diff(tag, f.pruefung) <= 14);
  if (bald.length) l = bald;
  const rad = l.flatMap(f => Array(f.gewicht).fill(f));
  return rad.length ? rad[n % rad.length] : null;
}

/** faecher: [{key, gewicht, pruefung, faellig, neu, begonnen, karten, uebungen: [{art, faellig, neu}], texte: [{id, titel, art, fragen, minuten, letzter, gut}], dokumente: [], tests: [{id, titel, fragen, letzter}], aufgaben: [{faellig}]}] */
export function heutePlan(tag, faecher, e, gemacht = 0) {
  const lerntag = e.tage.includes(wochentag(tag)), budget = lerntag ? minutenProTag(e) : 0, liste = [], haupt = fokus(tag, faecher, e);
  let rest = budget - gemacht;
  const dazu = (art, f, min, x) => { liste.push({ art, f, min: Math.max(1, Math.round(min)), ...x }); rest -= min; };
  const passt = min => rest > 0 && min <= rest + 10;
  const reihe = [...(haupt ? [haupt] : []), ...faecher.filter(f => f !== haupt && f.gewicht > 0)];
  const nimmNeu = f => f === haupt && f.neu > 0 && passt(f.neu * MIN.neu);
  const drin = new Set();
  for (const f of reihe) {
    const neu = lerntag && nimmNeu(f) ? f.neu : 0;
    if (f.faellig || neu) { dazu('karten', f, f.faellig * MIN.faellig + neu * MIN.neu, { faellig: f.faellig, neu }); if (neu) drin.add(f); }
  }
  // Ein neuer Text kommt zuerst. Ein Text unter 80 % kommt nach drei Wochen nochmals. Schreiben braucht viel Zeit und kommt auch an einem vollen Tag: Dafür fallen neue Sätze weg.
  const art = lerntag && textArt(tag, e.tage);
  if (art) for (const f of reihe) {
    const t = (f.texte ?? []).filter(x => x.art === art && (!x.letzter || (!x.gut && diff(x.letzter, tag) >= 21))).sort((a, b) => (a.letzter ?? '').localeCompare(b.letzter ?? ''))[0], min = t && MIN.text + t.fragen * MIN.frage + (t.minuten ?? 0);
    if (t && (art === 'schreiben' || passt(min))) dazu('text', f, min, { text: t });
  }
  for (const f of reihe) for (const u of f.uebungen ?? []) {
    const neu = lerntag && u.neu && passt(u.neu * MIN.satzNeu) ? u.neu : 0;
    if (u.faellig || neu) dazu('uebung', f, u.faellig * MIN.satzFaellig + neu * MIN.satzNeu, { uebung: u.art, faellig: u.faellig, neu });
  }
  for (const f of faecher) for (const a of f.aufgaben) if (a.faellig && diff(tag, a.faellig) <= 2) { dazu('aufgabe', f, MIN.aufgabe, { aufgabe: a }); drin.add(a); }
  if (lerntag) for (const f of reihe) {
    const nah = f.pruefung && diff(tag, f.pruefung) <= 14;
    const test = f.tests.filter(t => !t.letzter || diff(t.letzter, tag) >= (nah ? 3 : 21)).sort((a, b) => (a.letzter ?? '').localeCompare(b.letzter ?? ''))[0];
    if (test && (nah || f.begonnen >= Math.min(30, f.karten / 2)) && passt(test.fragen * MIN.frage)) dazu('test', f, test.fragen * MIN.frage, { test });
    if (f !== haupt && f.neu && !drin.has(f) && passt(f.neu * MIN.neu)) {
      const k = liste.find(x => x.art === 'karten' && x.f === f);
      if (k) { k.neu = f.neu; k.min += f.neu * MIN.neu; rest -= f.neu * MIN.neu; } else dazu('karten', f, f.neu * MIN.neu, { faellig: 0, neu: f.neu });
    }
    if (f.dokumente.length && passt(MIN.dokument)) dazu('dokument', f, MIN.dokument, { dokument: f.dokumente[0] });
    for (const a of f.aufgaben) if (!drin.has(a) && a.faellig && diff(tag, a.faellig) <= 14 && passt(MIN.aufgabe)) { dazu('aufgabe', f, MIN.aufgabe, { aufgabe: a }); drin.add(a); }
  }
  liste.sort((a, b) => b.f.gewicht - a.f.gewicht); // Das Fach mit Priorität steht zuoberst.
  return { lerntag, budget, gemacht: Math.round(gemacht), haupt, liste };
}

/** Reicht die Zeit bis zur Prüfung oder zum Modulende für die noch nie gelernten Karten? Die letzte Woche bleibt für Wiederholung. */
export function reicht(tag, f, faecher, e, proTag) {
  if (!f.frist || diff(tag, f.frist) < 0 || !f.nochNeu) return null;
  const bis = plus(f.frist, -7); let n = 0;
  for (let d = tag; d <= bis; d = plus(d, 1)) if (fokus(d, faecher, e) === f) n++;
  return { tage: n, proTag: n ? Math.ceil(f.nochNeu / n) : null, ok: n > 0 && f.nochNeu <= n * proTag };
}
