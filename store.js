// Gemeinsamer Datenspeicher. Liest per Live-Stream und schreibt per REST in eine
// Firebase Realtime Database. Ohne databaseURL bleibt alles im localStorage.
//
// server  = Stand der Datenbank, so weit der Live-Stream ihn gemeldet hat
// saved   = eigene Änderungen, die gespeichert sind, im Stream aber noch fehlen.
//           Ohne sie würde ein langsamer Stream kurz alte Werte zeigen, und der
//           nächste Tipp würde auf dem alten Wert weiterzählen.
// pending = eigene Änderungen, die noch nicht gespeichert sind (Pfad -> Wert).
//           Sie überleben ein Neuladen und werden bei Verbindung nachgereicht.
//           Werte sind immer einzelne Felder, nie Objekte: Firebase lehnt es ab,
//           ein Objekt und ein Feld darin im selben Schritt zu schreiben.

const ROOT = "breakfast";
const STALE_MS = 75_000; // Firebase sendet alle 30 s ein keep-alive
const ECHO_MS = 5_000; // so lange darf der Stream für eine gespeicherte Änderung brauchen

export function createStore({ databaseURL, onChange }) {
  const local = !databaseURL;
  const cacheKey = `breakfast:${databaseURL || "local"}`;
  const cached = readJSON(cacheKey) ?? {};

  let server = cached.server ?? {};
  let saved = {};
  let pending = flatten(cached.pending ?? {});
  let online = false;
  let writeFailed = false;

  const persist = () => {
    try {
      localStorage.setItem(cacheKey, JSON.stringify({ server: withSaved(), pending }));
    } catch {
      // Privater Modus oder voller Speicher: läuft dann ohne Zwischenspeicher weiter.
    }
  };
  const changed = () => {
    persist();
    onChange();
  };

  function withSaved() {
    const merged = structuredClone(server);
    for (const [path, { value }] of Object.entries(saved)) setPath(merged, path.split("/"), value);
    return merged;
  }

  // Was im Stream angekommen ist, braucht keine Sonderbehandlung mehr.
  function dropEchoed() {
    for (const [path, { value }] of Object.entries(saved)) {
      if (same(getPath(server, path.split("/")), value)) delete saved[path];
    }
  }

  const url = (path) => {
    const u = new URL(databaseURL);
    u.pathname = `/${path}.json`;
    return u;
  };

  // --- Lesen -------------------------------------------------------------

  let source = null;
  let lastEvent = 0;
  let retryTimer = 0;
  let retryDelay = 1000;

  function connect() {
    clearTimeout(retryTimer);
    source?.close();
    const startedAt = Date.now();
    lastEvent = startedAt;
    const es = new EventSource(url(ROOT));
    source = es;

    const receive = (merge) => (event) => {
      if (es !== source) return;
      alive();
      const { path, data } = JSON.parse(event.data);
      const base = path.split("/").filter(Boolean);
      if (merge) {
        for (const [key, value] of Object.entries(data)) {
          setPath(server, [...base, ...key.split("/")], value);
        }
      } else {
        if (base.length) {
          setPath(server, base, data);
        } else {
          // Vollständiger Stand nach dem Verbinden: enthält alles, was vorher gespeichert war.
          server = data ?? {};
          for (const [path, { at }] of Object.entries(saved)) if (at < startedAt) delete saved[path];
        }
      }
      dropEchoed();
      changed();
    };
    es.addEventListener("put", receive(false));
    es.addEventListener("patch", receive(true));
    es.addEventListener("keep-alive", () => es === source && alive());
    es.addEventListener("cancel", () => es === source && lost());
    es.onerror = () => es === source && lost();
  }

  function alive() {
    lastEvent = Date.now();
    retryDelay = 1000;
    if (!online) {
      online = true;
      onChange();
      flush();
    }
  }

  function lost() {
    online = false;
    onChange();
    source?.close();
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, retryDelay);
    retryDelay = Math.min(retryDelay * 2, 20_000);
  }

  // --- Schreiben ---------------------------------------------------------

  let flushing = false;
  let flushTimer = 0;

  async function flush() {
    if (local || flushing) return;
    clearTimeout(flushTimer);
    flushing = true;
    let failed = false;
    while (Object.keys(pending).length) {
      const batch = { ...pending };
      try {
        const res = await fetch(url(ROOT), {
          method: "PATCH",
          body: JSON.stringify(batch),
          signal: AbortSignal.timeout(12_000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } catch (error) {
        console.warn("Speichern fehlgeschlagen, neuer Versuch folgt:", error);
        failed = true;
        break;
      }
      for (const [path, value] of Object.entries(batch)) {
        saved[path] = { value, at: Date.now() };
        if (pending[path] === value) delete pending[path];
      }
      dropEchoed();
      setTimeout(checkEcho, ECHO_MS);
      changed();
    }
    flushing = false;
    writeFailed = failed;
    if (failed) flushTimer = setTimeout(flush, 5000);
    onChange();
  }

  // Fehlt eine gespeicherte Änderung zu lange im Stream, hat sie entweder jemand gleich
  // überschrieben oder der Stream hängt. Neu verbinden liefert in beiden Fällen den wahren Stand.
  function checkEcho() {
    const overdue = Object.values(saved).some(({ at }) => Date.now() - at >= ECHO_MS);
    if (overdue && online) connect();
  }

  function set(values) {
    if (local) {
      for (const [path, value] of Object.entries(values)) setPath(server, path.split("/"), value);
      changed();
      return;
    }
    Object.assign(pending, values);
    changed();
    flush();
  }

  // --- Start -------------------------------------------------------------

  if (local) {
    // Mehrere Tabs auf demselben Gerät zeigen denselben Stand.
    addEventListener("storage", (e) => {
      if (e.key !== cacheKey) return;
      server = readJSON(cacheKey)?.server ?? {};
      onChange();
    });
  } else {
    connect();
    setInterval(() => {
      if (Date.now() - lastEvent > STALE_MS) connect();
    }, 15_000);
    // Handys frieren den Stream im Hintergrund ein, ohne einen Fehler zu melden.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        connect();
        flush();
      }
    });
    addEventListener("online", connect);
    addEventListener("offline", lost);
  }

  return {
    set,
    // Stand der Datenbank plus eigene Änderungen, die dort noch nicht zu sehen sind
    read() {
      const merged = withSaved();
      for (const [path, value] of Object.entries(pending)) setPath(merged, path.split("/"), value);
      return merged;
    },
    status() {
      if (local) return "local";
      if (!online) return "offline";
      if (writeFailed) return "failed";
      return Object.keys(pending).length ? "saving" : "live";
    },
  };
}

function setPath(root, parts, value) {
  if (value === null || value === undefined) {
    const parents = [];
    let node = root;
    for (const part of parts.slice(0, -1)) {
      if (typeof node[part] !== "object") return;
      parents.push([node, part]);
      node = node[part];
    }
    delete node[parts.at(-1)];
    // Leere Zweige entfernen, so wie es die Datenbank auch tut.
    for (const [parent, key] of parents.reverse()) {
      if (Object.keys(parent[key]).length) break;
      delete parent[key];
    }
    return;
  }
  let node = root;
  for (const part of parts.slice(0, -1)) {
    if (typeof node[part] !== "object" || node[part] === null) node[part] = {};
    node = node[part];
  }
  node[parts.at(-1)] = value;
}

function flatten(values, prefix = "") {
  return Object.fromEntries(Object.entries(values).flatMap(([key, value]) =>
    value && typeof value === "object"
      ? Object.entries(flatten(value, `${prefix}${key}/`))
      : [[prefix + key, value]]));
}

function getPath(root, parts) {
  return parts.reduce((node, part) => node?.[part], root);
}

function same(a, b) {
  const flat = (v) => JSON.stringify(v ?? null, v && typeof v === "object" ? Object.keys(v).sort() : undefined);
  return flat(a) === flat(b);
}

function readJSON(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
