# Frühstück Villa 7

Gemeinsame Frühstücksbestellung für sechs Leute, 28.12.2026 bis 3.1.2027.
Statische Seite ohne Build-Schritt, die Bestellungen liegen in einer Firebase Realtime Database.

## Veröffentlichen

Im Repo unter **Settings → Pages**: Source „Deploy from a branch“, Branch auswählen, Ordner `/ (root)`, speichern.
Danach läuft die Seite unter <https://makampf.github.io/Chaluklum-Breakfast/>.

## Datenbank verbinden

Ohne Datenbank speichert die Seite nur auf dem eigenen Gerät und zeigt einen Hinweis an.

1. Auf <https://console.firebase.google.com> ein Projekt anlegen (kostenlos, Google Analytics wird nicht gebraucht).
2. Links **Databases & Storage → Realtime Database → Create database**, Standort Singapur, „locked mode“.
3. Im Tab **Rules** alles durch den Inhalt von [`database.rules.json`](database.rules.json) ersetzen und veröffentlichen.
4. Die Adresse aus dem Tab **Data** (`https://….firebasedatabase.app`) in [`config.js`](config.js) bei `databaseURL` eintragen.

Die Adresse ist kein Geheimnis und darf im Repo stehen. Wer sie kennt, kann Bestellungen lesen und ändern,
aber nur für die eingetragenen Tage und Personen.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `config.js` | Datenbank, Tage, Personen, Uhrzeiten |
| `menu.js` | Speisekarte |
| `store.js` | Synchronisierung mit der Datenbank |
| `app.js` | Oberfläche und WhatsApp-Text |
| `database.rules.json` | Zugriffsregeln für Firebase |

Wer Tage oder Personen in `config.js` ändert, muss die Regeln in Firebase mit anpassen.

Lokal starten: `python3 -m http.server` und <http://localhost:8000> öffnen.
