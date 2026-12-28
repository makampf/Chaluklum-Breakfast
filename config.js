export const config = {
  // Adresse der Firebase Realtime Database, z. B.
  // "https://mein-projekt-default-rtdb.asia-southeast1.firebasedatabase.app"
  // Solange das Feld leer ist, speichert die Seite nur auf dem eigenen Gerät.
  databaseURL: "https://chaloklum-breakfast-default-rtdb.asia-southeast1.firebasedatabase.app",

  villa: "7",
  timeZone: "Asia/Bangkok",

  // Ab dieser Uhrzeit schlägt die Seite beim Öffnen den nächsten Tag vor.
  nextDayFromHour: 11,

  days: [
    "2026-12-28",
    "2026-12-29",
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
  ],

  people: [
    { id: "marv", name: "Marv" },
    { id: "matze", name: "Matze" },
    { id: "katha", name: "Katha" },
    { id: "sophie", name: "Sophie" },
    { id: "leni", name: "Leni" },
    { id: "philipp", name: "Philipp" },
  ],

  // Der erste Eintrag gilt, solange niemand etwas anderes wählt.
  times: [
    "07:00 – 11:00",
    "07:00", "07:30", "08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00",
  ],
};
