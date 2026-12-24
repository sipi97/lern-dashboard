// Packt Dateien unkomprimiert in ein ZIP, ohne Zusatzprogramme.
const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };

/** eintraege: [{name, zeit: Date, blob: () => Promise<Blob>}] */
export async function zip(eintraege, fortschritt = () => {}) {
  const teile = [], verz = []; let pos = 0, vLen = 0;
  for (const [i, e] of eintraege.entries()) {
    const b = new Uint8Array(await (await e.blob()).arrayBuffer()), n = new TextEncoder().encode(e.name), z = e.zeit;
    const dos = [(z.getHours() << 11) | (z.getMinutes() << 5) | (z.getSeconds() >> 1), ((z.getFullYear() - 1980) << 9) | ((z.getMonth() + 1) << 5) | z.getDate()];
    const kopf = v => { const h = new DataView(new ArrayBuffer(v ? 46 : 30)); let o = v ? 6 : 4;
      h.setUint32(0, v ? 0x02014b50 : 0x04034b50, true); if (v) h.setUint16(4, 20, true);
      for (const x of [20, 0x800, 0, ...dos]) { h.setUint16(o, x, true); o += 2; }
      for (const x of [crc(b), b.length, b.length]) { h.setUint32(o, x, true); o += 4; }
      h.setUint16(o, n.length, true); if (v) h.setUint32(42, pos, true); return h; };
    verz.push(kopf(true), n); vLen += 46 + n.length;
    teile.push(kopf(false), n, b); pos += 30 + n.length + b.length;
    if (pos > 0xF0000000) throw new Error('Zu gross für einen Download. Lade den Ordner direkt in OneDrive herunter.');
    fortschritt(i + 1, eintraege.length);
  }
  const s = new DataView(new ArrayBuffer(22)); s.setUint32(0, 0x06054b50, true);
  s.setUint16(8, eintraege.length, true); s.setUint16(10, eintraege.length, true); s.setUint32(12, vLen, true); s.setUint32(16, pos, true);
  return new Blob([...teile, ...verz, s], { type: 'application/zip' });
}
