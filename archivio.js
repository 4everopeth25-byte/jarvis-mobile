/* Archivio locale della PWA: un solo record «pacchetto» in IndexedDB. I dati non lasciano mai il telefono. */
(function (radice) {
  "use strict";
  const DB = "jarvis-mobile", STORE = "dati", CHIAVE = "pacchetto";
  function apri() {
    return new Promise((ok, no) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(new Error("Memoria del telefono non disponibile."));
    });
  }
  async function esegui(modo, fn) {
    const db = await apri();
    return new Promise((ok, no) => {
      const t = db.transaction(STORE, modo), s = t.objectStore(STORE), r = fn(s);
      t.oncomplete = () => { db.close(); ok(r && r.result); };
      t.onerror = t.onabort = () => { db.close(); no(new Error("Scrittura nella memoria del telefono non riuscita.")); };
    });
  }
  radice.ArchivioMobile = {
    salvaPacchetto: p => esegui("readwrite", s => s.put(p, CHIAVE)).then(() => undefined),
    leggiPacchetto: () => esegui("readonly", s => s.get(CHIAVE)).then(v => v || null),
    cancellaPacchetto: () => esegui("readwrite", s => s.delete(CHIAVE)).then(() => undefined)
  };
})(self);
