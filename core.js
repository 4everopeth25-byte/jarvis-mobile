/* Jarvis mobile: logica pura, senza interfaccia. Funziona nel browser (JarvisMobile) e in Node (module.exports).
   Il formato del pacchetto è definito qui (FORMATO) e in PROGETTO.md / PIANO.md. */
(function (radice, fabbrica) {
  if (typeof module === "object" && module.exports) module.exports = fabbrica();
  else radice.JarvisMobile = fabbrica();
})(typeof self !== "undefined" ? self : globalThis, function () {
  "use strict";

  const FORMATO = { nome: "jarvis-mobile", versione: 1 };
  const SOGLIA_VECCHIO_GIORNI = 30;

  const senzaAccenti = s => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  /* come norMat in JARVIS.html: via gli spazi, maiuscolo */
  const normMatricola = v => String(v == null ? "" : v).replace(/\s+/g, "").toUpperCase();

  const eOggetto = o => o !== null && typeof o === "object" && !Array.isArray(o);

  function validaPacchetto(o) {
    if (!eOggetto(o) || o.formato !== FORMATO.nome) return { ok: false, errore: "Il file non è un pacchetto di Jarvis mobile." };
    if (typeof o.versione !== "number") return { ok: false, errore: "Il file non è un pacchetto di Jarvis mobile (versione assente)." };
    if (o.versione > FORMATO.versione) return { ok: false, errore: "Il pacchetto è stato creato da una versione più recente di Jarvis: aggiorna l'app." };
    if (typeof o.generatoIl !== "string" || isNaN(Date.parse(o.generatoIl))) return { ok: false, errore: "Il pacchetto non riporta la data di creazione." };
    if (!eOggetto(o.materie) || !Object.keys(o.materie).length) return { ok: false, errore: "Il pacchetto non contiene materie." };
    for (const [cod, m] of Object.entries(o.materie)) {
      if (!eOggetto(m)) return { ok: false, errore: "La materia " + cod + " è incompleta." };
      if (m.tipo === "tabelle") {
        if (!Array.isArray(m.tabelle) || m.tabelle.some(t => !eOggetto(t) || !Array.isArray(t.colonne) || !Array.isArray(t.righe)))
          return { ok: false, errore: "La materia " + cod + " è incompleta." };
      } else if (m.tipo === "ferie") {
        if (!eOggetto(m.dati) || !Array.isArray(m.dati.persone) || !Array.isArray(m.dati.assenze))
          return { ok: false, errore: "La materia " + cod + " è incompleta." };
      } else return { ok: false, errore: "La materia " + cod + " ha un tipo sconosciuto." };
    }
    return { ok: true, pacchetto: o };
  }

  /* colonne della tabella da cui ricavare matricola e nome */
  function colonneChiave(colonne) {
    const n = colonne.map(c => senzaAccenti(c));
    const mat = n.findIndex(c => c.includes("matricola"));
    const cog = n.findIndex(c => c.includes("cognome"));
    const nome = n.findIndex(c => c === "nome");
    return {
      mat: mat < 0 ? null : colonne[mat],
      cognome: cog < 0 ? null : colonne[cog],
      nome: nome < 0 || nome === cog ? null : colonne[nome]
    };
  }
  const nomeRiga = (riga, k) => [k.cognome && riga[k.cognome], k.nome && riga[k.nome]].filter(Boolean).map(s => String(s).trim()).join(" ");

  function* righeConMatricola(p) {
    for (const [cod, m] of Object.entries(p.materie)) {
      if (m.tipo !== "tabelle") continue;
      for (const t of m.tabelle) {
        const k = colonneChiave(t.colonne);
        if (!k.mat) continue;
        for (const riga of t.righe) {
          const mat = normMatricola(riga[k.mat]);
          if (mat) yield { cod, materia: m.nome, tabella: t.nome, riga, mat, nome: nomeRiga(riga, k) };
        }
      }
    }
  }

  function cercaMilitari(p, testo) {
    const q = senzaAccenti(testo).trim();
    if (!q) return [];
    const trovati = new Map();
    for (const r of righeConMatricola(p)) {
      if (!(senzaAccenti(r.nome) + " " + senzaAccenti(r.mat)).includes(q)) continue;
      if (!trovati.has(r.mat)) trovati.set(r.mat, { mat: r.mat, nome: "", materie: [] });
      const x = trovati.get(r.mat);
      if (!x.nome && r.nome) x.nome = r.nome;
      if (!x.materie.includes(r.cod)) x.materie.push(r.cod);
    }
    return [...trovati.values()].sort((a, b) => a.nome.localeCompare(b.nome, "it"));
  }

  function schedaMilitare(p, mat) {
    const m = normMatricola(mat), out = [];
    for (const r of righeConMatricola(p)) if (r.mat === m) out.push({ cod: r.cod, materia: r.materia, tabella: r.tabella, riga: r.riga });
    return out;
  }

  function assentiInData(p, iso) {
    const ferie = Object.values(p.materie).find(m => m.tipo === "ferie");
    if (!ferie) return [];
    const { persone, assenze } = ferie.dati, codici = ferie.dati.codici || [];
    const persona = id => persone.find(x => x.id === id);
    const contaAssenza = c => { const d = codici.find(x => x.cod === c); return !d || d.ass !== false; };
    const out = [];
    for (const a of assenze) {
      const al = a.al || a.dal;
      if (!(a.dal <= iso && iso <= al) || !contaAssenza(a.cod)) continue;
      const x = persona(a.pid);
      out.push({ pid: a.pid, persona: x ? [x.grado, x.nome].filter(Boolean).join(" ") : "(persona non trovata)", codice: a.cod, dal: a.dal, al });
    }
    return out.sort((a, b) => a.persona.localeCompare(b.persona, "it"));
  }

  function etaDati(p, oggiIso) {
    const gen = Date.parse(p.generatoIl.slice(0, 10)), oggi = Date.parse(oggiIso.slice(0, 10));
    const giorni = Math.max(0, Math.floor((oggi - gen) / 86400000));
    return { giorni, vecchio: giorni > SOGLIA_VECCHIO_GIORNI };
  }


  /* ---- cifratura facoltativa: PBKDF2-SHA256 (200000 iterazioni) + AES-GCM 256, solo WebCrypto ---- */
  const FORMATO_CIFRATO = "jarvis-mobile-cifrato", ITERAZIONI = 200000;
  const aB64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const daB64 = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
  const eCifrato = o => eOggetto(o) && o.formato === FORMATO_CIFRATO;
  async function chiaveDa(password, sale, iter) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sale, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function cifra(testo, password) {
    const sale = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const chiave = await chiaveDa(password, sale, ITERAZIONI);
    const dati = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chiave, new TextEncoder().encode(testo)));
    return JSON.stringify({ formato: FORMATO_CIFRATO, versione: 1, kdf: "PBKDF2-SHA256", iter: ITERAZIONI, sale: aB64(sale), iv: aB64(iv), dati: aB64(dati) });
  }
  async function decifra(testoCifrato, password) {
    let o; try { o = JSON.parse(testoCifrato); } catch (e) { throw new Error("Il file non è un file cifrato di Jarvis mobile."); }
    if (!eCifrato(o)) throw new Error("Il file non è un file cifrato di Jarvis mobile.");
    try {
      const chiave = await chiaveDa(password, daB64(o.sale), o.iter);
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: daB64(o.iv) }, chiave, daB64(o.dati)));
    } catch (e) { throw new Error("Password errata o file danneggiato."); }
  }

  return { FORMATO, SOGLIA_VECCHIO_GIORNI, normMatricola, validaPacchetto, cercaMilitari, schedaMilitare, assentiInData, etaDati, eCifrato, cifra, decifra };
});
