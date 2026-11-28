# matchmaker

Faire Teams für eure Runde – auch wenn eine Person mehr da ist.

matchmaker verteilt 2v2-, 3v3- und 4v4-Teams, rotiert die Bank und wechselt die Partner. Der
fertige Plan lässt sich per Link teilen. Alles läuft im Browser, ohne Backend und ohne Login.

## Was drin ist

- **2v2, 3v3, 4v4** – auch mit mehr Spielern als Plätzen, z. B. 5 Spieler für 2v2.
- **Faire Rotation** – gleiche Einsätze, fair verteilte Bank, keine Dauer-Bankdrücker.
- **Abwechslung** – neue Partner, neue Gegner, möglichst wenige Wiederholungen.
- **Mehrere Runden auf einmal** – z. B. 5 Runden für 5 Spieler: jede Person sitzt genau einmal.
- **Runden-Carousel** – die aktuelle Runde steht im Fokus, mit Rundenleiste und Pfeiltasten.
- **Sieger eintragen** – pro Runde Blau oder Orange wählen; die Bilanz summiert Siege und Siegquote.
- **Deutsch & Englisch** – Umschalter im Header, inklusive gespeicherter Sprache und `?lang=`-Link.
- **Deep-Links** – Spieler, Modus, Runden, Sieger, aktuelle Runde und Sprache stehen in der URL.
- **Teilen** – Link kopieren oder den ganzen Plan als Text (z. B. für WhatsApp).
- **Kein Backend** – statischer Build, der überall liegen kann.

## Lokal starten

Voraussetzungen: Node.js 22+ und pnpm 10.

```bash
pnpm install
pnpm dev
```

Dann <http://localhost:3000> öffnen.

```bash
pnpm build      # Typecheck + statischer Build nach dist/
pnpm preview    # Build lokal anschauen
```

## Mit Docker testen

Entwicklungsmodus mit Hot Reload:

```bash
docker compose up --build
# → http://localhost:3000
```

Produktionsnaher Test mit nginx (statischer Build im Container):

```bash
docker compose --profile prod up --build preview
# → http://localhost:8080
```

Der Dev-Container mountet das Projekt und hält `node_modules` in einem eigenen Volume. Wenn du
`package.json` oder `pnpm-lock.yaml` änderst, einmal mit `--build` neu starten. Falls die Ports
3000 oder 8080 schon belegt sind, passe die Zuordnung in `compose.yaml` an. Stoppen mit
`docker compose down`.

## Auf dem eigenen Server (nginx)

`pnpm build` erzeugt den Ordner `dist/`. Den Inhalt dorthin kopieren, wo nginx ihn erwartet.

### Eigene Domain / Root

```nginx
server {
    listen 80;
    server_name matchmaker.example.de;

    root /var/www/matchmaker;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

### Unterpfad, z. B. `/matchmaker/`

Vite ist auf `base: './'` eingestellt, damit die Assets relativ geladen werden. Wichtig ist der
abschließende Slash in der URL.

```nginx
location /matchmaker/ {
    alias /var/www/matchmaker/;
    index index.html;
    try_files $uri $uri/ /matchmaker/index.html;
}
```

Danach `https://example.de/matchmaker/` aufrufen. Geteilte Links funktionieren auch unter einem
Unterpfad, weil der Plan in Query-Parametern steckt (`?p=…`) und keine echten Unterseiten
braucht.

## Wie der Plan entsteht

Der Plan wird deterministisch aus **Einstellungen + Seed** berechnet. Der Seed steckt im
Share-Link, deshalb sieht jede Person exakt denselben Plan.

Die Suche bewertet pro Runde alle sinnvollen Aufstellungen und mehrere Zufallsdurchläufe:

1. Wer hat am wenigsten auf der Bank gesessen?
2. Welche Paarungen gab es schon zu oft?
3. Wer stand schon zu oft direkt hintereinander auf dem Platz?
4. Welche Gegnerpaarungen wiederholen sich?

Der beste Gesamtplan gewinnt. Bei 5 Spielern und 5 Runden kommt so zum Beispiel heraus: jede
Person sitzt genau einmal, und jedes der 10 möglichen Duos spielt genau einmal zusammen.

Sieger und die aktuell ausgewählte Runde stecken ebenfalls im Link. Der Plan-Text enthält die
eingetragenen Sieger, die Sprache wird über `lang=de` bzw. `lang=en` mitgegeben.

## Projektstruktur

```
src/
  App.vue                 Setup, Hero, URL-/Deep-Link- und Sprachlogik
  components/             Plan-Carousel, Rundenkarte, Spielerliste, Copy-Buttons …
  i18n/                   Deutsche und englische Texte + Sprache-Erkennung
  lib/matchmaker.ts       Verteilungs-Algorithmus (deterministisch, seed-basiert)
  lib/share.ts            URL-Encoding und Plan-als-Text
  lib/icons.ts            Font-Awesome-Icon-Mapping
  lib/colors.ts           Stabile Farben pro Spielername
  style.css               Zentrales Design-System (Tokens, Utilities, Komponenten)
docker/
  Dockerfile.dev          Dev-Container
  nginx.conf              nginx-Konfiguration für den Produktions-Container
Dockerfile                Multi-Stage-Build (Vite → nginx)
compose.yaml              Dev-Service + optionaler Prod-Service
```

Die Vue-Komponenten enthalten kein eigenes CSS mehr. Alle Oberflächenbausteine nutzen
gemeinsame Klassen aus `style.css` (Buttons, Panels, Pills, Callouts, Teams, Tabellen usw.).

## Datenschutz

Es gibt keinen Server, keine Accounts und keine Datenbank. Spielernamen und Pläne bleiben im
Browser. Beim Teilen werden die Einstellungen (inklusive Namen) in die URL kodiert – wer den
Link bekommt, kann sie lesen.
