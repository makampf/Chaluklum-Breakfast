// Die Nummer hinter ?v= bei Änderungen hier und in index.html erhöhen, sonst mischt der
// Browser-Zwischenspeicher bis zu zehn Minuten lang alte und neue Dateien.
import { config } from "./config.js?v=3";
import { menu, lines } from "./menu.js?v=3";
import { createStore } from "./store.js?v=3";

const MAX_COUNT = 20;
const PERSON_KEY = "breakfast:person";

const $ = (id) => document.getElementById(id);

function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

// --- Zustand ---------------------------------------------------------------

let day = suggestedDay();
let person = config.people.some((p) => p.id === localStorage.getItem(PERSON_KEY))
  ? localStorage.getItem(PERSON_KEY)
  : null;
let groupBy = "item";
let data = {};

const store = createStore({ databaseURL: config.databaseURL, onChange: render });

const orderOf = (personId) => data.orders?.[day]?.[personId] ?? {};
const countOf = (personId, itemId) => orderOf(personId).items?.[itemId] ?? 0;
const hasOrder = (personId) => Object.keys(orderOf(personId)).length > 0;
const timeOf = () => data.days?.[day]?.time ?? config.times[0];
const previousDay = () => config.days[config.days.indexOf(day) - 1];

// sent.text = Bestellung, wie sie zuletzt an WhatsApp übergeben oder kopiert wurde
// sent.at   = Zeitpunkt des Abhakens. Ist er gesetzt, ist der Tag für alle eingefroren.
const sentOf = (dayId) => data.days?.[dayId]?.sent ?? {};
const isLocked = (dayId = day) => Boolean(sentOf(dayId).at);

function saveOrder(field, value) {
  if (isLocked()) return;
  store.set({ [`orders/${day}/${person}/${field}`]: value });
}

// --- Datum -----------------------------------------------------------------

function suggestedDay() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: config.timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date()).map((p) => [p.type, p.value]),
  );
  const date = new Date(`${parts.year}-${parts.month}-${parts.day}T12:00:00Z`);
  if (Number(parts.hour) >= config.nextDayFromHour) date.setUTCDate(date.getUTCDate() + 1);
  const wanted = date.toISOString().slice(0, 10);
  return config.days.find((d) => d >= wanted) ?? config.days.at(-1);
}

function formatDay(id, locale, options) {
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options }).format(new Date(`${id}T12:00:00Z`));
}

// --- Strichliste -----------------------------------------------------------

function tally(count) {
  const ns = "http://www.w3.org/2000/svg";
  const wobble = [[0, 1], [1, -0.5], [-0.8, 0.6], [0.6, 0]]; // von Hand gezogen, nicht mit dem Lineal
  let d = "";
  let x = 3;
  for (let i = 0; i < count; i++) {
    const inGroup = i % 5;
    if (inGroup === 4) {
      d += `M${x - 27} 17L${x - 1} 8`;
      x += 5;
    } else {
      const [top, bottom] = wobble[inGroup];
      d += `M${x + top} 3L${x + bottom} 23`;
      x += 6.5;
    }
  }
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${x} 26`);
  svg.setAttribute("class", "tally");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", d);
  svg.append(path);
  return svg;
}

function checkMark() {
  const template = document.createElement("template");
  template.innerHTML = '<svg class="check" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 9l3.8 4L13.5 3"/></svg>';
  return template.content.firstChild;
}

// --- Einmalig aufbauen -----------------------------------------------------

const dayButtons = config.days.map((id) => {
  const button = h("button", { type: "button" },
    h("small", {}, formatDay(id, "de-DE", { weekday: "short" }).replace(".", "")),
    h("b", {}, String(Number(id.slice(8)))),
    checkMark());
  button.onclick = () => {
    commitNote();
    day = id;
    render();
  };
  return [id, button];
});
$("days").append(...dayButtons.map(([, b]) => b));

const personButtons = config.people.map(({ id, name }) => {
  const button = h("button", { type: "button" }, name);
  button.onclick = () => choosePerson(id);
  return [id, button];
});
$("people").append(...personButtons.map(([, b]) => b));

function choosePerson(id) {
  commitNote();
  person = id;
  try {
    localStorage.setItem(PERSON_KEY, id);
  } catch {
    // Ohne Speicher wird die Person beim nächsten Besuch einfach neu gewählt.
  }
  render();
}

const rows = new Map();
const milkToggles = [];
const openMilk = new Set();

function buildRow(item, label, variant) {
  const count = h("span", { className: "count" });
  const less = h("button", { type: "button", className: "step less", ariaLabel: `${item.full}: eins weniger` }, "−");
  const more = h("button", { type: "button", className: "step more", ariaLabel: `${item.full}: eins mehr` }, "+");
  const change = (by) => {
    const next = Math.min(MAX_COUNT, Math.max(0, countOf(person, item.id) + by));
    saveOrder(`items/${item.id}`, next || null);
  };
  less.onclick = () => {
    change(-1);
    if (!countOf(person, item.id)) more.focus({ preventScroll: true });
  };
  more.onclick = () => change(1);
  const name = h("span", { className: "name" }, label);
  const row = h("div", { className: variant ? "row variant" : "row" }, name, count, less, more);
  rows.set(item.id, { row, count, less, more, shown: -1 });
  return { row, name };
}

for (const { title, items } of menu) {
  const box = h("div", { className: "category" }, h("h3", {}, title));
  for (const item of items) {
    let name;
    if (item.grouped) {
      name = h("span", { className: "name" }, item.name);
      box.append(h("div", { className: "row group" }, name), ...item.rows.map((r) => buildRow(r, r.name, true).row));
    } else {
      const main = buildRow(item.rows[0], item.name, false);
      name = main.name;
      box.append(main.row);
    }
    if (!item.milkRows.length) continue;
    const milkRows = item.milkRows.map((r) => buildRow(r, r.name, true).row);
    const toggle = h("button", { type: "button", className: "milk", ariaLabel: `${item.name} mit Hafer- oder Kokosmilch` }, "Hafer- oder Kokosmilch");
    toggle.onclick = () => {
      openMilk.add(item.id);
      render();
      milkRows[0].querySelector(".more").focus({ preventScroll: true });
    };
    name.append(toggle);
    box.append(...milkRows);
    milkToggles.push({ item, toggle, milkRows });
  }
  $("menu").append(box);
}

$("time").append(...config.times.map((t) => h("option", { value: t }, t)));
$("time").onchange = (e) => store.set({ [`days/${day}/time`]: e.target.value === config.times[0] ? null : e.target.value });

$("gluten").onchange = (e) => saveOrder("glutenFree", e.target.checked || null);
$("lactose").onchange = (e) => saveOrder("lactoseFree", e.target.checked || null);

$("copy-previous").onclick = () => {
  $("note").blur();
  commitNote();
  const { name } = config.people.find((p) => p.id === person);
  const weekday = (id) => formatDay(id, "de-DE", { weekday: "long" });
  if (hasOrder(person) && !confirm(`Bestellung von ${name} für ${weekday(day)} durch die von ${weekday(previousDay())} ersetzen?`)) return;

  const from = data.orders?.[previousDay()]?.[person] ?? {};
  const items = new Set([...Object.keys(orderOf(person).items ?? {}), ...Object.keys(from.items ?? {})]);
  const values = {};
  for (const id of items) values[`orders/${day}/${person}/items/${id}`] = from.items?.[id] ?? null;
  for (const field of ["note", "glutenFree", "lactoseFree"]) values[`orders/${day}/${person}/${field}`] = from[field] ?? null;
  store.set(values);
};

// Die Notiz wird kurz nach dem Tippen gespeichert, spätestens beim Verlassen des Felds.
let noteTimer = 0;
function commitNote() {
  if (!noteTimer) return;
  clearTimeout(noteTimer);
  noteTimer = 0;
  saveOrder("note", $("note").value.trim() || null);
}
$("note").oninput = () => {
  clearTimeout(noteTimer);
  noteTimer = setTimeout(commitNote, 600);
};
$("note").onblur = () => {
  commitNote();
  render();
};
addEventListener("pagehide", commitNote);

$("by-item").onclick = () => { groupBy = "item"; render(); };
$("by-person").onclick = () => { groupBy = "person"; render(); };

$("whatsapp").onclick = () => {
  const values = { [`days/${day}/sent/text`]: messageBody() };
  // Erst nach dem Öffnen speichern: Das Speichern rendert neu und würde den Link sonst vorher ändern.
  setTimeout(() => store.set(values));
};
$("lock").onclick = () => {
  const body = messageBody();
  const { text } = sentOf(day);
  if (text !== undefined && text !== body
    && !confirm("Seit der letzten WhatsApp-Nachricht hat sich etwas geändert. Haben die Gastgeber schon die neue Fassung?")) return;
  store.set({ [`days/${day}/sent/at`]: Date.now(), [`days/${day}/sent/text`]: body });
};
// Der verschickte Text bleibt stehen, damit eine spätere Fassung als Änderung erkennbar ist.
$("unlock").onclick = () => store.set({ [`days/${day}/sent/at`]: null });
$("copy").onclick = async () => {
  const button = $("copy");
  try {
    await navigator.clipboard.writeText($("preview").textContent);
    store.set({ [`days/${day}/sent/text`]: messageBody() });
    button.textContent = "Kopiert";
  } catch {
    document.querySelector(".send details").open = true;
    button.textContent = "Bitte unten markieren und kopieren";
  }
  setTimeout(() => { button.textContent = "Text kopieren"; }, 2000);
};

addEventListener("hashchange", () => {
  commitNote();
  render();
  scrollTo(0, 0);
});

// --- Auswertung ------------------------------------------------------------

function totals() {
  return lines
    .map(({ title, items }) => ({
      title,
      items: items
        .map((item) => {
          const who = config.people
            .map((p) => ({ name: p.name, count: countOf(p.id, item.id) }))
            .filter((w) => w.count);
          return { item, who, total: who.reduce((sum, w) => sum + w.count, 0) };
        })
        .filter((line) => line.total),
    }))
    .filter((category) => category.items.length);
}

function requests() {
  return config.people.map((p) => ({ ...p, ...orderOf(p.id) })).filter((p) => p.glutenFree || p.lactoseFree || p.note);
}

// Die Nachricht geht an die Gastgeber, deshalb auf Englisch und mit den Namen der Karte.
function messageBody() {
  const out = [
    formatDay(day, "en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    `Time: ${timeOf()}`,
  ];
  for (const { title, items } of totals()) {
    out.push("", `*${title.toUpperCase()}*`, ...items.map(({ item, total }) => `${total} x ${item.full}`));
  }
  const wishes = requests();
  if (wishes.length) {
    const gluten = wishes.filter((w) => w.glutenFree).length;
    const lactose = wishes.filter((w) => w.lactoseFree).length;
    const people = (n) => (n === 1 ? "1 person" : `${n} people`);
    out.push("", "*ADDITIONAL REQUEST*");
    if (gluten) out.push(`Gluten free: ${people(gluten)}`);
    if (lactose) out.push(`Lactose free: ${people(lactose)}`);
    out.push(...wishes.filter((w) => w.note).map((w) => `- ${w.note}`));
  }
  return out.join("\n");
}

// --- Anzeigen --------------------------------------------------------------

function render() {
  data = store.read();
  const overview = location.hash === "#uebersicht";

  renderStatus();
  for (const [id, button] of dayButtons) {
    button.ariaPressed = String(id === day);
    button.classList.toggle("sent", isLocked(id));
    button.ariaLabel = formatDay(id, "de-DE", { weekday: "long", day: "numeric", month: "long" }) + (isLocked(id) ? ", abgesendet" : "");
  }
  for (const [id, button] of personButtons) {
    button.ariaPressed = String(id === person);
    button.classList.toggle("has-order", hasOrder(id));
  }
  $("people").hidden = overview;
  $("locked").hidden = overview || !isLocked();
  $("order").hidden = overview;
  $("overview").hidden = !overview;
  $("tab-order").ariaCurrent = overview ? null : "page";
  $("tab-overview").ariaCurrent = overview ? "page" : null;

  if (overview) renderOverview();
  else renderOrder();
}

function renderStatus() {
  const state = store.status();
  $("status").dataset.state = state;
  $("status").textContent = {
    local: "", live: "aktuell", saving: "speichert …", offline: "keine Verbindung", failed: "nicht gespeichert",
  }[state];
  const notice = {
    local: "Die gemeinsame Datenbank ist noch nicht verbunden. Was du hier einträgst, bleibt nur auf diesem Gerät.",
    failed: "Die letzte Änderung ist noch nicht bei den anderen angekommen. Die Seite versucht es weiter.",
  }[state];
  $("notice").hidden = !notice;
  $("notice").textContent = notice ?? "";
}

function renderOrder() {
  $("order-empty").hidden = Boolean(person);
  $("order-form").hidden = !person;
  if (!person) return;

  const { name } = config.people.find((p) => p.id === person);
  $("order-title").textContent = `${name}, ${formatDay(day, "de-DE", { weekday: "long", day: "numeric", month: "long" })}`;

  $("fields").disabled = isLocked();
  const previous = previousDay();
  const hasPrevious = Boolean(data.orders?.[previous]?.[person]);
  $("copy-previous").hidden = !previous || isLocked();
  $("copy-previous").disabled = !hasPrevious;
  $("copy-previous").textContent = hasPrevious ? "Vom Vortag übernehmen" : "Am Vortag nichts eingetragen";

  for (const [id, entry] of rows) {
    const count = countOf(person, id);
    if (count === entry.shown) continue;
    entry.shown = count;
    entry.row.classList.toggle("ordered", count > 0);
    entry.more.disabled = count >= MAX_COUNT;
    entry.count.replaceChildren(...(count ? [count > 10 ? String(count) : tally(count)] : []));
    if (count) entry.count.role = "img";
    else entry.count.removeAttribute("role");
    entry.count.ariaLabel = count ? String(count) : null;
  }
  for (const { item, toggle, milkRows } of milkToggles) {
    const open = openMilk.has(item.id) || item.milkRows.some((r) => countOf(person, r.id));
    toggle.hidden = open || isLocked();
    for (const row of milkRows) row.hidden = !open;
  }

  const order = orderOf(person);
  $("gluten").checked = Boolean(order.glutenFree);
  $("lactose").checked = Boolean(order.lactoseFree);
  if (isLocked()) {
    clearTimeout(noteTimer);
    noteTimer = 0;
    $("note").value = order.note ?? "";
  }
  // Während jemand tippt, nicht dazwischenfunken.
  if (!noteTimer && document.activeElement !== $("note")) $("note").value = order.note ?? "";
}

function renderOverview() {
  $("overview-title").textContent = formatDay(day, "de-DE", { weekday: "long", day: "numeric", month: "long" });
  $("by-item").ariaPressed = String(groupBy === "item");
  $("by-person").ariaPressed = String(groupBy === "person");
  $("time").disabled = isLocked();
  if (isLocked() || document.activeElement !== $("time")) $("time").value = timeOf();

  const missing = config.people.filter((p) => !hasOrder(p.id)).map((p) => p.name);
  const all = missing.length === config.people.length;
  $("missing").textContent = all
    ? "Noch hat niemand etwas eingetragen."
    : missing.length ? `Noch nichts eingetragen: ${missing.join(", ")}` : "Alle haben etwas eingetragen.";

  $("summary").replaceChildren(...(groupBy === "item" ? summaryByItem() : summaryByPerson()));
  renderSend(all);
}

function summaryByItem() {
  const blocks = totals().map(({ title, items }) =>
    h("div", { className: "block" }, h("h3", {}, title),
      ...items.map(({ item, who, total }) =>
        h("div", { className: "total" },
          h("b", {}, String(total)),
          h("span", {}, item.full),
          h("span", { className: "who" }, who.map((w) => (w.count > 1 ? `${w.name} ${w.count}×` : w.name)).join(", "))))));
  const wishes = requests();
  if (wishes.length) {
    blocks.push(h("div", { className: "block" }, h("h3", {}, "Additional Request"),
      ...wishes.map((w) => h("p", {}, `${w.name}: ${wishText(w)}`))));
  }
  return blocks;
}

function summaryByPerson() {
  return config.people.map((p) => {
    const edit = h("button", { type: "button", ariaLabel: `Bestellung von ${p.name} ändern` }, "Ändern");
    edit.onclick = () => {
      choosePerson(p.id);
      location.hash = "#bestellen";
    };
    const block = h("div", { className: "block person" }, h("h3", {}, p.name, ...(isLocked() ? [] : [edit])));
    const items = lines.flatMap((c) => c.items).filter((i) => countOf(p.id, i.id));
    block.append(...items.map((i) =>
      h("div", { className: "total" }, h("b", {}, String(countOf(p.id, i.id))), h("span", {}, i.full))));
    const wish = wishText(orderOf(p.id));
    if (wish) block.append(h("p", {}, wish));
    if (!items.length && !wish) block.append(h("p", {}, "Noch nichts eingetragen"));
    return block;
  });
}

function wishText(order) {
  return [order.glutenFree && "Gluten free", order.lactoseFree && "Lactose free", order.note].filter(Boolean).join(", ");
}

function renderSend(empty) {
  const body = messageBody();
  const { at, text } = sentOf(day);
  const locked = isLocked();
  const handedOver = text !== undefined;
  const outdated = handedOver && text !== body;

  // Eine zweite Bestellung am selben Tag soll die erste ersetzen, nicht ergänzen.
  const title = outdated ? "UPDATED breakfast order" : "Breakfast order";
  const intro = outdated ? "\nThis replaces our earlier order." : "";
  const message = `*${title}, Villa ${config.villa}*${intro}\n${body}`;

  $("preview").textContent = message;
  $("whatsapp").href = `https://wa.me/?text=${encodeURIComponent(message)}`;
  $("whatsapp").ariaDisabled = String(empty);
  $("whatsapp").tabIndex = empty ? -1 : 0;
  $("whatsapp").textContent = outdated ? "Neue Fassung per WhatsApp senden" : "Per WhatsApp senden";
  $("whatsapp").hidden = locked;
  $("copy").disabled = empty;
  $("copy").hidden = locked;
  $("lock").disabled = empty;
  $("lock").hidden = locked;
  $("lock").classList.toggle("next", handedOver && !outdated);
  $("unlock").hidden = !locked;

  $("sent").hidden = !handedOver && !locked;
  $("sent").className = outdated ? "outdated" : locked ? "done" : "";
  if (locked) {
    const when = new Intl.DateTimeFormat("de-DE", {
      timeZone: config.timeZone, day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit",
    }).format(at);
    $("sent").textContent = outdated
      ? `Am ${when} Uhr abgehakt, danach kam noch eine Änderung an. Bitte wieder öffnen und neu senden.`
      : `Am ${when} Uhr als abgesendet abgehakt. Der Tag ist für alle eingefroren.`;
  } else {
    $("sent").textContent = outdated
      ? "Seit der letzten WhatsApp-Nachricht hat sich etwas geändert. Bitte die neue Fassung senden."
      : "Ist die Nachricht bei den Gastgebern? Dann hier abhaken.";
  }
}

render();
