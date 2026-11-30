# Spezifikation: 12 KI-Prototyp-Demos für die Fakultät III der PH Heidelberg (Coding-Agent-Briefing, Stand 29.11.2026)

Baue zwölf methodisch unterschiedliche, vollständig im Browser laufende Demos (Vite + TypeScript, alle Modelle/Daten lokal mitgeliefert, kein Login, kein API-Key), von denen keine einzige primär Bildklassifikation ist: Tabellen-Entscheidungsbaum, Audio-Erkennung, Molekül-Regression mit Unsicherheit, Clustering, OCR→NER-Pipeline, Simulation mit Parameterschätzung, Reinforcement Learning, Polynomregression/Overfitting, symbolische Regression, Text-Embeddings, Pose-Keypoints und Anomalieerkennung.

## TL;DR

- **Ein Stack, zwölf Methoden:** pnpm-Monorepo mit Vite + TypeScript, eine Seite pro Fach; Laufzeiten TensorFlow.js 4.22.0 (stabil, aber seit dem Release tfjs-v4.22.0 vom 21.10.2024 laut GitHub-Releases ohne neues Stable-Release), Transformers.js v4 (ONNX Runtime Web, WebGPU mit WASM-Fallback), MediaPipe Tasks, Tesseract.js, RDKit.js, LiteRT.js nur dort, wo ein `.tflite`-Modell (YAMNet) vorliegt. Alles wird self-hosted; `allowRemoteModels=false`, keine CDN-Aufrufe.
- **Methodische Vielfalt statt Teachable-Machine-Klone:** Jedes Fach illustriert ein anderes KI-Grundlagenkonzept (Datenqualität, Unsicherheit, Repräsentation, unüberwachtes Lernen, Fehlerfortpflanzung, Modell vs. Daten, Belohnung, Overfitting, Extrapolation, Embeddings/Bias, Feature Engineering, Anomalie-Schwellen). Der vorhandene Teachable-Machine-Nachbau wird nur als optionales Zusatzmodul (AES) eingebunden.
- **Kritische Lizenz-/Login-Befunde:** Manifesto-Project-Daten erfordern einen Account → ausgeschlossen; Open Discourse (Bundestagsreden) ist CC0 und login-frei → verwenden. BirdNET-Modellgewichte haben je nach Release unterschiedliche Lizenzen (CC BY-SA 4.0 in der PWA vs. Apache 2.0 bei BirdNET+/V3.0) → vor Veröffentlichung klären; StatsBomb ist nicht-kommerziell mit Attributionspflicht → nur als Alternative.

---

## 1. Überblick und gemeinsame Architektur

### 1.1 Zielbild

Kontrollierte 2–5-Minuten-Demos für den Fakultätsrat. Jede Demo startet mit **mitgelieferten Beispieldaten** (kein Live-Risiko), Live-Eingaben (Webcam, Mikrofon, Upload) sind optional und hinter einem Schalter „Live-Modus“. Jede Seite hat oben eine Box „KI-Grundlagenkonzept“ (1–2 Sätze), die den Bezug zum 75-%-Grundlagenteil der Schlüsselqualifikation herstellt.

### 1.2 Projektstruktur

```
ki-fakultaet3-demos/
├─ pnpm-workspace.yaml
├─ packages/
│  ├─ ui/            # gemeinsame Komponenten: Header, KonzeptBox, Slider, Tabelle, Plot-Wrapper, LiveToggle, OfflineBadge
│  ├─ ml-core/       # Metriken (MSE, MAE, Accuracy, Konfusionsmatrix), Train/Test-Split, Seeded RNG, PCA, k-means, CSV-Loader
│  └─ runtime/       # Initialisierung TF.js / ORT / Transformers.js / MediaPipe / LiteRT mit lokalen Pfaden + Backend-Erkennung
├─ apps/
│  ├─ portal/        # Startseite mit 12 Kacheln
│  ├─ aes/ biologie/ chemie/ geographie/ geschichte/ gesundheit/
│  ├─ informatik/ mathematik/ physik/ politik/ sport/ technik/
│  └─ tm-bildklassifikator/   # vorhandener Teachable-Machine-Nachbau, unverändert eingebunden
├─ public-assets/
│  ├─ models/        # alle Modellgewichte (Git LFS oder separater Download-Schritt)
│  ├─ wasm/          # ort/, mediapipe/, litert/, tesseract/, rdkit/
│  └─ data/          # vorverarbeitete Beispieldaten (CSV/JSON/Parquet, klein)
└─ scripts/
   ├─ fetch-assets.mjs   # lädt einmalig alle Modelle/Daten, prüft SHA-256, schreibt LICENSES.md
   └─ preprocess/        # Python- oder Node-Skripte zur Datenreduktion (offline, einmalig)
```

Jede App ist eine eigenständige Vite-Seite (Multi-Page-Build), damit eine defekte Demo die anderen nicht blockiert. Build-Output: statische Dateien, auslieferbar über jeden Webserver oder `npx serve` auf dem Präsentationslaptop.

### 1.3 Laufzeit-Bibliotheken (Stand der Recherche)

| Bibliothek | npm-Paket | Version (verifiziert) | Rolle | Status/Hinweis |
|---|---|---|---|---|
| TensorFlow.js | `@tensorflow/tfjs` | 4.22.0 (latest), 4.23.0-rc.0 (next) | Training kleiner Netze im Browser (Mathe, Physik, Technik, Gesundheit), mol.dev-Modelle | Letztes Stable 21.10.2024 → faktisch Wartungsmodus; für Training kleiner Netze weiterhin ausreichend |
| LiteRT.js | `@litertjs/core` (+ `@litertjs/tfjs-interop`) | seit 09.07.2026, Apache-2.0 | Ausführung von `.tflite`-Modellen (WebGPU/WebNN/WASM) | Nur für Inferenz; Wasm-Dateien liegen in `node_modules/@litertjs/core/wasm/` und müssen selbst ausgeliefert werden |
| Transformers.js | `@huggingface/transformers` | v4.x (4.0.0 + Punktreleases 2026) | NER, Embeddings, Zero-Shot (Geschichte, Politik) | Neue C++-WebGPU-Runtime auf Basis ONNX Runtime; WASM-Fallback einplanen |
| ONNX Runtime Web | `onnxruntime-web` | 1.31.1 (latest) | indirekt via Transformers.js | Wasm-Dateien lokal ausliefern |
| MediaPipe Tasks Vision | `@mediapipe/tasks-vision` | 1.2.3 (latest laut npm-Snippet) | Pose Landmarker (Sport) | `.task`-Modelle und `wasm/` lokal ablegen |
| MediaPipe Tasks Audio | `@mediapipe/tasks-audio` | 1.0.1 wahrscheinlich, unbestätigt (Snippets nennen auch 0.10.35) | optional YAMNet (Physik) | `npm view @mediapipe/tasks-audio version` prüfen |
| ml5.js | `ml5` | 1.x (zuletzt gesehen 1.4.0) | optional für Sport (bodyPose + neuralNetwork) | baut intern auf TF.js 4.22.0 auf |
| RDKit.js | `@rdkit/rdkit` | 2026.9.2, BSD-3-Clause | Molekülparsing, Deskriptoren, SVG-Strukturen (Chemie) | `RDKit_minimal.wasm` lokal ausliefern |
| Tesseract.js | `tesseract.js` | v5/v6 – Version beim Installieren pinnen (nicht verifiziert) | OCR (Geschichte) | `workerPath`, `corePath`, `langPath` lokal |

WebGPU wird laut Googles web.dev-Blog („WebGPU is now supported in major browsers“, 01.12.2025) offiziell von Chrome, Edge, Firefox und Safari unterstützt (Chrome/Edge ab 113, Firefox 141 unter Windows, Firefox 145 auf macOS ARM64, Safari 26); unter Linux ist der Support weiterhin uneinheitlich. **Regel:** Jede Demo muss auf dem WASM-/CPU-Backend funktionieren; WebGPU ist reine Beschleunigung. Keine Demo darf ein Modell > 150 MB benötigen.

### 1.4 Self-Hosting / Offline-Betrieb (verbindlich)

```ts
// packages/runtime/src/transformers.ts
import { env } from '@huggingface/transformers';
env.allowRemoteModels = false;          // nie zu huggingface.co verbinden
env.allowLocalModels = true;
env.localModelPath = '/models/hf/';     // z. B. /models/hf/Xenova/bert-base-multilingual-cased-ner-hrl/
env.backends.onnx.wasm.wasmPaths = '/wasm/ort/';  // Dateien aus node_modules/onnxruntime-web/dist kopieren

// packages/runtime/src/mediapipe.ts
const vision = await FilesetResolver.forVisionTasks('/wasm/mediapipe-vision');
const pose = await PoseLandmarker.createFromOptions(vision, {
  baseOptions: { modelAssetPath: '/models/mediapipe/pose_landmarker_lite.task', delegate: 'GPU' },
  runningMode: 'VIDEO', numPoses: 1 });

// packages/runtime/src/litert.ts
import { loadLiteRt, loadAndCompile } from '@litertjs/core';
await loadLiteRt('/wasm/litert/');
const model = await loadAndCompile('/models/yamnet/yamnet.tflite', { accelerator: ['webgpu','wasm'] });

// Tesseract.js
const worker = await createWorker('frak2021', 1, {
  workerPath: '/wasm/tesseract/worker.min.js', corePath: '/wasm/tesseract/',
  langPath: '/models/tesseract/', gzip: false });
```

- Ein Vite-Plugin (`vite-plugin-static-copy`) kopiert Wasm-Dateien aus `node_modules` nach `/wasm/…`.
- Service Worker (z. B. `vite-plugin-pwa`, Workbox) cached alle Assets → Demo läuft nach einmaligem Laden ohne Netz.
- CSP-Header im Produktionsserver: `connect-src 'self'` – damit ist technisch nachweisbar, dass keine Daten das Gerät verlassen. Für Wasm-Multithreading (ORT) zusätzlich `Cross-Origin-Opener-Policy: same-origin` und `Cross-Origin-Embedder-Policy: require-corp` setzen; ohne diese Header läuft ORT single-threaded (funktioniert, ist nur langsamer).
- `scripts/fetch-assets.mjs` erzeugt `LICENSES.md` mit Quelle, Lizenz, SHA-256 und Größe jedes Assets.

### 1.5 Kein Login, Datenschutz

- Kein Dienst mit Registrierung (ausgeschlossen u. a.: Transkribus, Edge Impulse, Earth Engine, Manifesto-Project-API, Kaggle-Downloads zur Laufzeit).
- Keine personenbezogenen Daten werden gespeichert; Webcam-/Mikrofon-Streams werden nur im Speicher verarbeitet. Sport-Demo: Live-Kamera nur nach expliziter Einwilligung; Standard ist ein mitgeliefertes Beispielvideo.
- Gesundheitsdaten (Art. 9 DSGVO) werden in keiner Demo erhoben; die Gesundheitsförderungs-Demo arbeitet mit Simulations- und öffentlichen Aggregatdaten.
- Keine Telemetrie, kein Analytics.

### 1.6 Browser-Anforderungen

Ziel-Setup Präsentation: aktueller Chrome/Edge auf Windows oder macOS, ≥ 8 GB RAM. Akzeptanz: alle Demos laufen auch in Firefox (dann ggf. ohne WebGPU). Vor der Sitzung: Portal einmal komplett durchklicken (Warm-up, Cache füllen).

### 1.7 Einbindung des Teachable-Machine-Nachbaus

Der vorhandene Bildklassifikator wird als App `tm-bildklassifikator` unverändert ins Portal gehängt und nur in AES als optionales Zusatzmodul verlinkt (Vergleich „Bild → Kategorie“ vs. „Nährwerttabelle → Kategorie“). Schnittstelle: `postMessage`/URL-Parameter `?preset=aes-lebensmittel`, damit ein vorbereiteter Datensatz geladen wird.

---

## 2. Übersichtstabelle

| Fach | Demo-Titel | ML-Methode / Datentyp | Bibliotheken | Modell (Quelle, Größe, Lizenz) | Daten (Quelle, Lizenz, Größe) | Lauf | Aufwand |
|---|---|---|---|---|---|---|---|
| Alltagskultur & Gesundheit | „Wie verarbeitet ist mein Essen?“ | Datenbereinigung + Entscheidungsbaum auf Tabellendaten | eigener CART in TS (oder `ml-cart`), Plot-Lib | wird im Browser trainiert | Open Food Facts, ODbL; Gesamtexport `food.parquet` 4,2 GB → Teilmenge ~5.000 Zeilen DE-Produkte (< 2 MB CSV) | lokal | M |
| Biologie | „Wer singt da?“ | Audio → Spektrogramm → CNN-Klassifikation, Konfidenz & Prior | TF.js, BirdNET real-time-pwa (MIT-Code) | BirdNET V2.4 TF.js; Lizenz Gewichte klären (CC BY-SA 4.0 lt. PWA) | mitgelieferte Beispielaufnahmen (Lizenz je Clip prüfen) | lokal | M |
| Chemie | „Löst sich das?“ | Regression auf Molekülen (SMILES-RNN, Deep Ensemble, Unsicherheit) | TF.js, RDKit.js 2026.9.2 | mol.dev (MIT), ur-whitelab/mol.dev | Beispielmoleküle (selbst kuratiert) | lokal | M |
| Geographie | „Klimazonen selbst entdecken“ | Unüberwachtes Clustering (k-means) vs. Expertenregel (Köppen) vs. Entscheidungsbaum | ml-core (k-means), Canvas-Karte | keines (im Browser trainiert) | Beck et al. 2023, `climate_data_0p5.zip` 83 MB → reduziert auf 1°-Raster (~2 MB), CC BY 4.0 | lokal | M |
| Geschichte | „Vom Frakturdruck zur Karte“ | OCR → Named Entity Recognition → Geokodierung (Pipeline) | Tesseract.js, Transformers.js v4 | `frak2021` (UB Mannheim, ~4,8–5,9 MB, Apache-2.0 lt. Spiegel); `Xenova/bert-base-multilingual-cased-ner-hrl` | Gemeinfreie Frakturscans; GeoNames-Auszug DE (Lizenz CC BY 4.0, unverifiziert) | lokal | L |
| Gesundheitsförderung | „Modell trifft Wirklichkeit: Epidemie“ | Mechanistische Simulation (SIR) + Parameterschätzung per Gradientenabstieg | TF.js (Autodiff) oder eigener Optimierer | keines | synthetische verrauschte Fallzahlen (seeded) | lokal | S–M |
| Informatik | „Der Roboter lernt durch Belohnung“ | Reinforcement Learning (tabellarisches Q-Learning, Gridworld) | reines TS, Canvas | keines | keine | lokal | S |
| Mathematik | „Wann lernt ein Modell zu viel?“ | Polynomregression vs. kleines NN; Overfitting; MAE vs. MSE | TF.js 4.22.0, Plot-Lib | im Browser trainiert | synthetisch, seeded | lokal | M |
| Physik | „Formel oder Black Box?“ (+ Modul „Spektrogramm“) | Symbolische Regression vs. NN, Extrapolation; optional Audio-Klassifikation YAMNet | TF.js, eigene SR; optional LiteRT.js / MediaPipe Audio | YAMNet `yamnet.tflite` 4.126.810 B, Apache-2.0 | synthetische Pendeldaten + optional phyphox-CSV | lokal | M |
| Politik | „Wie nah sind sich Reden?“ | Satz-Embeddings + PCA/UMAP; Zero-Shot-Klassifikation mit Bias-Check | Transformers.js v4 | `multilingual-e5-small` (Größe unverifiziert); optional mDeBERTa-XNLI (~359 MB, zu groß als Standard) | Open Discourse, CC0, Teilmenge ~500 Reden | lokal | M |
| Sport | „Kniebeugen zählen: Regel vs. Lernen“ | Pose-Keypoints → Gelenkwinkel (Feature Engineering) → Regel vs. kNN/NN | MediaPipe Pose Landmarker (oder ml5 bodyPose) | `pose_landmarker_lite.task` (Apache-2.0) | eigenes Beispielvideo (selbst aufgenommen, Einwilligung) | lokal | M |
| Technik | „Die Maschine klingt krank“ | Anomalieerkennung: FFT-Features + Autoencoder (unüberwacht) | TF.js, FFT (eigene Implementierung oder `fft.js`) | im Browser trainiert | CWRU-Lagerdaten (Lizenz unklar) oder synthetischer Vibrationsgenerator (Standard) | lokal | M |

Aufwand: S ≈ 1–2 Tage, M ≈ 3–5 Tage, L ≈ 1–2 Wochen (Coding-Agent + Review).

---

## 3. Fachspezifikationen

### 3.1 Alltagskultur und Gesundheit – „Wie verarbeitet ist mein Essen?“

**KI-Grundlagenkonzept:** Datenqualität und Datenbereinigung („Garbage in, garbage out“), interpretierbare Modelle (Entscheidungsbaum), Unterschied zwischen Korrelation und Definition (NOVA ist eine Regel-Klassifikation über Zutaten, nicht über Nährwerte).

**Demo-Ablauf (4 min):**
1. Tabelle mit 20 rohen Open-Food-Facts-Zeilen: fehlende Werte, „Zucker 0 g“ bei Limonade, Salz > 100 g, doppelte Barcodes. Button „Daten prüfen“ markiert Probleme farbig.
2. Bereinigungsschritte als Checkboxen (fehlende Werte entfernen, physikalisch unmögliche Werte filtern, Duplikate entfernen). Zähler zeigt verbleibende Zeilen.
3. Entscheidungsbaum trainieren (Ziel: `nova_group` 1–4 bzw. vereinfacht „stark verarbeitet ja/nein“), Features wählbar: Nährwerte (Fett, Zucker, Salz, Ballaststoffe, Protein) und optional `additives_n`, Anzahl Zutaten.
4. Vergleich: Accuracy mit **rohen** vs. **bereinigten** Daten; Accuracy nur Nährwerte vs. + Zusatzstoffe → Erkenntnis: Das Modell „errät“ NOVA über Proxy-Merkmale.
5. Baum wird als Diagramm angezeigt (Tiefe per Slider 1–6 → Overfitting-Brücke zur Mathematik).

**UI:** Datentabelle (virtuell gescrollt), Checkbox-Leiste, Feature-Auswahl, Slider „max. Tiefe“, Baumdiagramm (SVG), Konfusionsmatrix, Accuracy-Balken roh vs. bereinigt.

**Daten:** Open Food Facts (ODbL; Hugging-Face-Datensatz `openfoodfacts/product-database` mit Lizenzangabe agpl-3.0/odbl; `food.parquet` ca. 4,2 GB, `food_fr.csv` 22,9 MB). Vorverarbeitung **offline** (`scripts/preprocess/off_subset.py` mit DuckDB/pandas): Filter `countries_tags` enthält `en:germany`, `nova_group` nicht leer, Spalten `code, product_name, nutriments (fat, sugars, salt, fiber, proteins, energy-kcal), additives_n, ingredients_n, nova_group, nutriscore_grade`; stratifiziert 5.000 Zeilen ziehen; zusätzlich 300 „schmutzige“ Zeilen absichtlich behalten. Ausgabe `data/aes/off_de_5k.csv` mit ODbL-Hinweis.

**Kernlogik (Pseudocode):**
```ts
function buildTree(rows, depth, maxDepth, minLeaf) {
  if (depth===maxDepth || rows.length<minLeaf || pure(rows)) return leaf(majority(rows));
  const best = argmin over feature f, threshold t of weightedGini(split(rows,f,t));
  return node(best.f, best.t, buildTree(left,depth+1,...), buildTree(right,depth+1,...));
}
```

**Akzeptanzkriterien:** Training < 1 s für 5.000 Zeilen; Baum bis Tiefe 6 lesbar dargestellt; Accuracy-Differenz roh vs. bereinigt sichtbar; keine Kalorien- oder Gewichtsempfehlungen in der UI.

**Risiken/Fallbacks:** Sensibilität Essstörungen → keine Kalorienschätzung, neutrale Sprache („Verarbeitungsgrad“). Optional: Barcode-Scan per ZXing (`@zxing/browser`, Version beim Installieren pinnen) nur gegen die lokale Teilmenge. Optional: Link zum TM-Nachbau („Bild statt Tabelle“).

### 3.2 Biologie – „Wer singt da?“

**KI-Grundlagenkonzept:** Unsicherheit und Konfidenzschwellen, Kontextwissen als Prior (Ort/Jahreszeit), Spektrogramm als Datenrepräsentation, Grenzen bei überlagerten Stimmen.

**Demo-Ablauf (3 min):** Drei vorbereitete Aufnahmen (z. B. Amsel, Kohlmeise, Gemisch mit Straßenlärm) → Live-Spektrogramm läuft mit → Top-5-Arten mit Konfidenz. Slider „Konfidenzschwelle“ zeigt, wie falsch-positive verschwinden und richtig-positive verloren gehen. Schalter „Standortfilter Heidelberg/Monat“ (Location-Modell) verändert Ranking → Diskussion: Prior-Wissen. Optional Mikrofon live.

**Technik:** Basis ist `github.com/birdnet-team/real-time-pwa` (Quellcode MIT, TF.js). Fork in `apps/biologie`, Modell- und Label-Dateien nach `/models/birdnet/` kopieren, alle Remote-Pfade auf lokal umstellen, UI vereinfachen (deutsch, große Schrift).

**Lizenz (offen):** Die PWA nennt für die Modelle **CC BY-SA 4.0**; die BirdNET-Live-App (BirdNET+) nennt **Apache 2.0** für ihre Gewichte; das Python-Paket nennt Apache 2.0 nur für das Akustikmodell V3.0, die übrigen Modelle CC BY-NC-SA 4.0. Für eine interne, nicht-kommerzielle Hochschuldemo sind alle Varianten nutzbar, aber Attribution und ShareAlike beachten; vor Veröffentlichung die exakte Gewichtsversion festlegen.

**Akzeptanzkriterien:** Erkennung auf den drei Beispielclips reproduzierbar (gleiche Top-1 bei jedem Lauf); Spektrogramm flüssig (≥ 20 fps); offline nach erstem Laden.

**Fallback:** Wenn das Mikrofon nicht freigegeben wird → nur Beispielclips; wenn das Modell zu langsam ist → Ergebnisse für Clips vorab berechnen und als JSON mitliefern (Schalter „vorberechnet“).

### 3.3 Chemie – „Löst sich das?“

**KI-Grundlagenkonzept:** Repräsentation (SMILES als „Sprache“ für Moleküle), Regression, **Modellunsicherheit über Ensembles**, Out-of-Distribution-Warnung.

**Demo-Ablauf (4 min):** Molekül-Auswahl (Ethanol, Hexan, Glucose, Koffein, Aspirin, Paracetamol, Naphthalin, ein exotisches Organometall) → RDKit.js zeichnet Struktur und berechnet Deskriptoren (MolLogP, TPSA, H-Donoren/-Akzeptoren) → mol.dev-Ensemble sagt logS voraus, Balken mit Fehlerbalken (Streuung der Ensemble-Mitglieder). Bei exotischen Molekülen wird die Unsicherheit groß → „Das Modell weiß, dass es nichts weiß“. Optional: SMILES-Feld zum Ausprobieren.

**Technik:** `github.com/ur-whitelab/mol.dev` (MIT): Deep Ensemble aus RNNs in TF.js, logS aus SMILES/SELFIES, läuft laut Paper auf einer statischen Website ohne Server (Digital Discovery 2024, arXiv 2307.05318). TF.js-Modelldateien aus dem Repo nach `/models/moldev/` kopieren, Tokenizer-Logik übernehmen. `@rdkit/rdkit` 2026.9.2 für Validierung, Kanonisierung, SVG-Zeichnung und Deskriptoren.

```ts
const RDKit = await initRDKitModule({ locateFile: () => '/wasm/rdkit/RDKit_minimal.wasm' });
const mol = RDKit.get_mol(smiles); if (!mol) return showError('Ungültiges SMILES');
const svg = mol.get_svg(); const desc = JSON.parse(mol.get_descriptors());
const preds = await Promise.all(ensemble.map(m => m.predict(encode(canonical(mol)))));
const mean = avg(preds), std = sd(preds);   // std → Fehlerbalken + Ampel
```

**Akzeptanzkriterien:** Vorhersage < 2 s je Molekül auf CPU; Unsicherheit sichtbar; ungültige SMILES abgefangen.

**Risiken:** Repo zuletzt 2024 aktualisiert → TF.js-Kompatibilität mit 4.22.0 testen; Fallback: vorab berechnete Werte als JSON. Alternative/Ergänzung: Molekül-Editor (JSME/Kekule.js, Lizenz prüfen) – für Fakultätsrat nicht nötig.

### 3.4 Geographie – „Klimazonen selbst entdecken“

**KI-Grundlagenkonzept:** Unüberwachtes Lernen (Clustering) vs. überwachtes Lernen (Entscheidungsbaum) vs. Expertenregel; Wahl von *k* und Features bestimmt das Ergebnis; Datenrepräsentation (Monatswerte vs. Jahresmittel).

**Demo-Ablauf (4 min):**
1. Weltkarte (Canvas, Plattkarte, keine Kacheln nötig) mit der offiziellen Köppen-Geiger-Karte.
2. Button „k-means auf Klimadaten“: Features = 12 Monatstemperaturen + 12 Monatsniederschläge (standardisiert), Slider *k* = 2…30. Karte färbt Cluster ein; Animation der Iterationen.
3. Vergleich: Übereinstimmungsmaß (Adjusted Rand Index) zwischen Clustern und Köppen-Klassen; ab k≈5 tauchen Tropen/Wüsten/Polar „von selbst“ auf.
4. Umschalten auf Entscheidungsbaum (überwacht, Labels = Köppen-Hauptgruppe A–E): Baum lernt fast exakt die Köppen-Schwellenwerte (z. B. „kältester Monat ≥ 18 °C → A“) → Diskussion: KI „entdeckt“ Expertenregeln, aber nur, wenn Labels vorhanden sind.
5. Klick auf Heidelberg zeigt Klimadiagramm + Cluster-Zugehörigkeit.

**Daten:** Beck et al. (2023), Scientific Data 10:724, Download über gloh2o.org/koppen, **CC BY 4.0**; `climate_data_0p5.zip` (83 MB, monatliche Temperatur/Niederschlag 0,5°) plus Köppen-Karte. Offline-Vorverarbeitung: auf 1° aggregieren, Ozeanpixel entfernen → ca. 15.000–20.000 Landpixel × 24 Features, als `Float32Array`-Binärdatei (~2 MB). Alternative: Zenodo „ML Ready Climate Zones Tutorial dataset“ (DOI 10.5281/zenodo.21773439, CC BY 4.0), bereits tabellarisch.

**Akzeptanzkriterien:** k-means mit k=10 auf allen Landpixeln < 2 s; Karte deterministisch (Seed); ARI wird angezeigt.

**Risiken:** Clusterfarben springen zwischen Läufen → Cluster per Hungarian Matching auf Köppen-Farben abbilden. Satellitenbild-Segmentierung (EuroSAT, geoai.js) bewusst **nicht** als Hauptdemo, um Bildklassifikation zu vermeiden; nur als Ausblick erwähnen.

### 3.5 Geschichte – „Vom Frakturdruck zur Karte“

**KI-Grundlagenkonzept:** KI-Pipelines und **Fehlerfortpflanzung** (OCR-Fehler → NER-Fehler → falsche Orte), Zeichenfehlerrate (CER), Quellenkritik an KI-Output.

**Demo-Ablauf (5 min):** Mitgelieferter Scan (gemeinfreie Frakturseite, z. B. Zeitungsausschnitt des 19. Jh. mit vielen Ortsnamen) → OCR mit Standardmodell `deu` vs. `frak2021` nebeneinander, CER gegen mitgelieferte Transkription → NER markiert Personen/Orte/Organisationen → Orte werden über lokalen GeoNames-Auszug geokodiert und auf einer Karte gepunktet → Fehler werden rot markiert (z. B. „Mainz“ als „Mainʒ“ → nicht gefunden; „Paris“ als Personenname).

**Modelle:**
- `frak2021` (Stefan Weil, UB Mannheim; trainiert auf GT4HistOCR, AustrianNewspapers, Fibeln). Dateien: `frak2021-0.905.traineddata` (tessdata_best) bzw. fast-Variante; ein Spiegel nennt 4,8 MB (Stand 9.12.2021) und Apache-Lizenz; das UB-Mannheim-Verzeichnis listet `frak2021-09.traineddata` mit 5,9 MB. Download: `ub-backup.bib.uni-mannheim.de/~stweil/tesstrain/frak2021/`. Laut tesstrain-Wiki „Training Fraktur from GT4HistOCR“ (UB Mannheim) senkten die per Fine-Tuning des Tesseract-Modells script/Fraktur entstandenen besten Modelle die CER von 3,8 % auf 2,4 % (Kombination aller drei besten Modelle: 2,2 %); diese Zahl bezieht sich auf die GT4HistOCR-Fine-Tuning-Modelle, nicht auf das separat 2021 trainierte frak2021.
- NER: `Xenova/bert-base-multilingual-cased-ner-hrl` (Transformers.js, Größe beim Download prüfen).
- Gazetteer: GeoNames `DE.zip` (Lizenz laut GeoNames CC BY 4.0 – unverifiziert), offline gefiltert auf Orte mit Einwohnerzahl > 1.000 plus historische Namensvarianten → JSON ~1–2 MB; Fuzzy-Match (Levenshtein ≤ 1, ſ→s, ʒ→z Normalisierung).

**Kernlogik:**
```ts
const { data } = await worker.recognize(img);           // Tesseract.js, frak2021
const text = normalize(data.text);                       // ſ→s, Silbentrennung ⸗ auflösen
const ents = await ner(text, { aggregation_strategy: 'simple' });
const places = ents.filter(e => e.entity_group==='LOC').map(e => geocode(e.word));
```

**Akzeptanzkriterien:** OCR einer Seite < 20 s auf CPU; CER-Vergleich deu vs. frak2021 angezeigt; ≥ 70 % der Ortsnamen der Beispielseite korrekt auf der Karte (vorher manuell prüfen und Beispielseite entsprechend wählen).

**Risiken:** TrOCR-Kurrent nur PyTorch → nicht verwenden. Karte offline: eigene vereinfachte Deutschlandkarte (Natural Earth, Public Domain) als SVG statt Online-Kacheln. Fallback: vorab berechnete OCR-Ergebnisse.

### 3.6 Gesundheitsförderung – „Modell trifft Wirklichkeit: Epidemie“

**KI-Grundlagenkonzept:** Mechanistische Modelle vs. datengetriebene Modelle, **Parameterschätzung als Lernen** (Gradientenabstieg auf einer Verlustfunktion), Prognoseunsicherheit, Wirkung von Interventionen (Kontaktreduktion, Impfquote) – klar unterschieden von Sport (keine Bewegungsanalyse).

**Demo-Ablauf (4 min):** SIR-Simulation mit Slidern R₀, Genesungsdauer, Kontaktreduktion ab Tag X, Impfquote → Kurven S/I/R. Dann: „verrauschte Meldedaten der ersten 20 Tage“ (synthetisch) → Button „Modell an Daten anpassen“: TF.js schätzt β, γ per Gradientenabstieg, Verlustkurve live. Prognose mit Unsicherheitsband (Bootstrapping über 30 Fits auf Resamples). Erkenntnis: Mit 10 Tagen Daten ist die Prognose extrem unsicher, mit 30 Tagen deutlich weniger.

**Kernlogik:**
```ts
// Euler-Integration differenzierbar in TF.js
function simulate(beta, gamma, days, N, I0) { /* S,I,R als tf.Scalar, Schleife über Tage */ }
const loss = () => tf.losses.meanSquaredError(log1p(observed), log1p(simulate(beta,gamma,...).I));
optimizer.minimize(loss, false, [betaVar, gammaVar]);   // Adam, lr 0.05, 300 Schritte
```

**Daten:** synthetisch, seeded (Poisson-Rauschen, Meldeverzug). Optional didaktische Referenz: „What Happens Next?“ (CC0, deutsche Fassung „Wie geht's weiter?“) als iframe-Link – Lizenz und Self-Hosting vor Einbindung prüfen.

**Akzeptanzkriterien:** Fit < 3 s; Unsicherheitsband schrumpft sichtbar mit mehr Daten; alle Zahlen als „Simulation, keine echten Daten“ gekennzeichnet.

**Optionales Zusatzmodul (nicht im Fakultätsratsablauf):** Bildschirm-Ergonomie mit MediaPipe Face Landmarker (Kopfneigung, Blinzelrate) – nur mit Einwilligung, nichts speichern; rPPG nur als Kritikbeispiel erwähnen.

### 3.7 Informatik – „Der Roboter lernt durch Belohnung“

**KI-Grundlagenkonzept:** Reinforcement Learning, Exploration vs. Exploitation (ε), Belohnungsdesign und **Reward Hacking**, Q-Tabelle als „Gedächtnis“.

**Demo-Ablauf (4 min):** 8×8-Gridworld mit Start, Ziel (+10), Fallen (−10), Wänden, Schritt (−0,1). Agent startet zufällig; Buttons „1 Episode“, „100 Episoden“, „Turbo“. Heatmap der max. Q-Werte und Pfeile der besten Aktion pro Feld. Slider ε, α, γ. Experiment: Schrittstrafe auf 0 setzen → Agent bummelt; Bonus-Feld (+1, wiederholbar) einfügen → Agent sammelt endlos statt zum Ziel zu gehen (Reward Hacking). Lernkurve (Return pro Episode).

**Kernlogik:**
```ts
Q[s][a] += alpha * (r + gamma * Math.max(...Q[s2]) - Q[s][a]);
a = Math.random() < eps ? randomAction() : argmax(Q[s]);
```

**Akzeptanzkriterien:** 500 Episoden < 1 s; seeded reproduzierbar; Level-Editor (Klick setzt Wand/Falle).

**Alternativen/Ergänzung:** SnAIp (FAU Erlangen, Q-Learning in Snap!, Material bei computingeducation.de) für die Lehrveranstaltung empfehlen; ob es offline/self-hosted ohne Login läuft, ist unverifiziert (Snap! selbst ist self-hostbar, die SnAIp-Projekte liegen in der Snap!-Cloud). Optionales zweites Modul: Tokenizer-Playground mit Transformers.js (lokaler Tokenizer, < 5 MB).

### 3.8 Mathematik – „Wann lernt ein Modell zu viel?“ (festgelegt, präzise Spezifikation)

**KI-Grundlagenkonzept:** Modellkomplexität, **Overfitting/Underfitting**, Train/Test-Split, Generalisierungsfehler, Wahl der Verlustfunktion (MAE vs. MSE) und Robustheit gegenüber Ausreißern.

**Datenerzeugung (seeded, `mulberry32(seed)`):**
- Wahre Funktion wählbar: `sin(2πx)` (Standard), `x³ − x`, `|x|` (nicht glatt), Stufenfunktion.
- `n` Punkte (Slider 10–200, Standard 30), x ~ U(−1, 1) (bzw. [0,1] bei Sinus).
- Rauschen: y = f(x) + ε, ε ~ N(0, σ²), σ-Slider 0–0,5 (Standard 0,15); Schalter „Rauschen heavy-tailed“ (Student-t, ν=2).
- Ausreißer: Button „Ausreißer hinzufügen“ (setzt 1–5 Punkte auf y + 3…5) und Drag&Drop von Punkten mit der Maus.
- Split: Slider Testanteil 10–50 % (Standard 30 %), Train-Punkte gefüllt, Test-Punkte als Ringe; Button „neu mischen“.

**Modelle:**
1. Linear (Grad 1).
2. Polynom Grad 0–15 (Slider). Lösung über Least Squares mit Feature-Skalierung auf [−1,1] und Legendre- oder Chebyshev-Basis (numerisch stabil), Lösung via QR oder `tf.linalg`-freiem eigenem Cholesky; optional Ridge-λ-Slider (logarithmisch 0…10) als Regularisierungsausblick.
3. Für **MAE-Verlust** beim Polynom: iterativ reweighted least squares (IRLS, 50 Iterationen) oder Gradientenabstieg in TF.js.
4. Kleines neuronales Netz (TF.js 4.22.0, `tf.sequential`): Dense(1→h, tanh) → Dense(h→h, tanh) → Dense(h→1); h-Slider 2–64, Epochen-Slider bis 2.000, Adam lr 0,01; Verlust umschaltbar `meanSquaredError` / `meanAbsoluteError`; Option „Early Stopping auf Validierungsdaten“. Training in Batches mit `await tf.nextFrame()`, Live-Kurve alle 20 Epochen.

**Metriken (Train und Test getrennt):** MSE, RMSE, MAE; Anzeige als Tabelle und Balken. Formeln in der UI einblendbar.

**Visualisierungen:**
- Hauptplot: Punkte (Train/Test), wahre Funktion (gestrichelt, ein-/ausblendbar), Modellkurve auf 400 x-Werten; y-Achse fixiert (−2…2), damit explodierende Polynome sichtbar „aus dem Bild laufen“.
- Fehlerkurve „Fehler vs. Komplexität“: x = Polynomgrad 0–15, Linien Train- und Test-MSE (log-Skala) → U-Kurve; aktueller Grad markiert.
- NN-Lernkurve: Train- vs. Validierungsverlust über Epochen.
- MAE-vs-MSE-Panel: zwei Polynome gleichen Grades nebeneinander (MSE-Fit vs. MAE-Fit); beim Hinzufügen eines Ausreißers kippt die MSE-Kurve deutlich, die MAE-Kurve kaum. Zusätzlich Residuen-Plot mit Beitragsbalken je Punkt (quadratisch vs. absolut) → der Ausreißer dominiert die MSE.

**Demo-Ablauf (5 min):** Grad 1 (Underfitting) → Grad 3 (passt) → Grad 15 (Train-Fehler ≈ 0, Test-Fehler explodiert) → U-Kurve zeigen → mehr Daten (n=200) → Grad 15 wird „zahmer“ → NN mit h=64 und 2.000 Epochen ohne Early Stopping → Validierungskurve steigt → Early Stopping an → Ausreißer hinzufügen → MSE- vs. MAE-Fit.

**Akzeptanzkriterien:** Polynomfit < 50 ms; Fehlerkurve für Grad 0–15 < 500 ms; NN-Training von 1.000 Epochen bei n=30 < 5 s auf CPU-Backend; identische Ergebnisse bei gleichem Seed (TF.js-Gewichte mit `seed` initialisieren); Numerik bei Grad 15 stabil (keine NaN).

**Referenz-Explorables (zur Orientierung, nicht einbetten):** MLU-Explain „The Bias Variance Tradeoff“ und „Train, Test, and Validation Sets“ (Amazon, mlu-explain.github.io – Inhalte nicht in dieser Recherche verifiziert), TensorFlow Playground (Apache-2.0) als optionaler iframe-Ausblick.

### 3.9 Physik – „Formel oder Black Box?“ (+ Modul „Spektrogramm“)

**KI-Grundlagenkonzept:** Interpolation vs. **Extrapolation**, Interpretierbarkeit, Vorwissen (Physik) als induktive Verzerrung.

**Demo-Ablauf Modul A (4 min):** Simulierte Pendelmessung: Periodendauer T bei Längen L = 0,1–1,0 m (Rauschen 2 %). Zwei Lernverfahren: (a) symbolische Regression sucht Formeln aus Bausteinen {L, g, π, √, ·, /, +, Konstante}; (b) NN (TF.js, 2×16 tanh). Beide passen im Messbereich. Dann Extrapolation auf L = 5 m: Formel `T ≈ 2,01·√L` bleibt korrekt, NN läuft davon. Zweites Beispiel: freier Fall s(t) mit Luftwiderstand – Formel wird komplizierter, NN besser → kein Verfahren ist immer überlegen.

**Symbolische Regression (eigene, kleine Implementierung):** Enumeration aller Ausdrucksbäume bis Tiefe 3 aus dem Baustein-Set, Konstanten per Least Squares angepasst, Bewertung MSE + λ·Komplexität (Pareto-Front Fehler vs. Länge, als Plot). Für Tiefe 3 und ~8 Bausteinen sind das wenige Tausend Ausdrücke → Sekundenbereich. Referenz: „Laboratory Assistant“ (galdeia.github.io) – Lizenz nicht verifiziert, nur als Inspiration.

**Daten:** synthetisch (seeded); optional Import eigener phyphox-CSV-Exporte (Upload, kein Login).

**Modul B (optional, 2 min) „Was hört die KI?“:** Geräuscherkennung mit YAMNet (521 AudioSet-Klassen). Modell: MediaPipe-Audio-Classifier-Variante `yamnet.tflite`, 4.126.810 Byte, Apache-2.0 (laut eingebetteten TFLite-Metadaten), Input fest 15.600 Samples = 0,975 s, 16 kHz mono float32 in [−1, 1], Ausgabe [1, 521]. Download ohne Login: `https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite` bzw. der von Googles Doku (Stand 20.11.2026) genannte byte-identische Spiegel `https://huggingface.co/litert-community/MediaPipe-AudioClassifier-YAMNet/resolve/main/yamnet.tflite` (SHA-256 `4d8b4a53…584faf`) plus `yamnet_label_list.txt`. Laufzeit über `@mediapipe/tasks-audio` (übernimmt Resampling/Framing) oder LiteRT.js (dann Resampling auf 16 kHz selbst). Die TF.js-Variante auf Kaggle Models (variabler Input, 0,96-s-Fenster, zusätzlich Embeddings [N,1024]) bietet das Spektrogramm als Ausgabe, CORS/Login-Freiheit ist aber unbestätigt → einmalig herunterladen und self-hosten. Didaktik: Spektrogramm anzeigen, Klang einer Stimmgabel vs. Rauschen vs. Sprache; Labelnamen stammen aus der AudioSet-Ontologie (CC BY-SA 4.0).

**Akzeptanzkriterien:** SR findet bei 2 % Rauschen `T = c·√L` mit c ∈ [1,95; 2,07] in < 5 s; Extrapolationsplot zeigt beide Modelle; Modul B klassifiziert drei mitgelieferte WAV-Clips reproduzierbar.

### 3.10 Politik – „Wie nah sind sich Reden?“

**KI-Grundlagenkonzept:** **Embeddings** (Bedeutung als Vektor), Dimensionsreduktion, Zero-Shot-Klassifikation und **Bias/Framing** (Ergebnis hängt von Label-Formulierungen ab).

**Demo-Ablauf (5 min):**
1. Karte von ~500 Bundestagsreden-Absätzen (Themen: Klima, Migration, Rente, Digitalisierung; 19./20. WP) im 2D-Embedding-Raum (PCA, optional UMAP), eingefärbt nach Fraktion bzw. Thema. Erkenntnis: Reden clustern stärker nach Thema als nach Partei.
2. Eingabefeld: eigener Satz wird eingebettet und als Stern eingezeichnet; nächste Nachbarn (Kosinus-Ähnlichkeit) werden angezeigt.
3. Zero-Shot: Satz „Wir müssen die Grenzen besser schützen“ mit Labels „Sicherheit“/„Migration“/„Menschenrechte“ → dann Labels umformulieren („Abschottung“) → Scores verschieben sich → Bias/Framing-Diskussion.

**Modelle:**
- Embeddings: `Xenova/multilingual-e5-small` (Transformers.js-kompatibel; Größe quantisiert vor Download prüfen, erwartet deutlich < 150 MB). Präfix `query: ` beachten. Embeddings der 500 Absätze **vorab** (offline, Node + Transformers.js) berechnen und als `Float32Array` mitliefern; im Browser nur die Nutzereingabe einbetten.
- Zero-Shot: `Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7` (279 M Parameter; ein Modellkatalog nennt 359 MB quantisiert – zu groß als Standard, daher nur optional mit Ladebalken) oder kleinere Alternative `MoritzLaurer/multilingual-MiniLMv2-L6-mnli-xnli` (ONNX-Verfügbarkeit prüfen).

**Daten:** Open Discourse (Harvard Dataverse, DOI 10.7910/DVN/FIKIBO, Richter et al., Limebit GmbH, **CC0 1.0**, ohne Login, Gesamtpaket ~5 GB, `speeches.csv` 1,5 GB); Zeitraum laut Dataverse 12.09.1949 bis 06.11.2020 – die ~900.000 Reden nennen nur Sekundärquellen (z. B. bundestag-speech-explorer: „99.7 % coverage since 1949, ~900k speeches“), und die 20. WP ist im offiziellen Dump nicht enthalten, daher für WP 20 die Zenodo-Alternative verwenden. Offline-Skript zieht `speeches`-Tabelle, filtert WP 19/20, Stichwortfilter je Thema, 125 Absätze pro Thema, kürzt auf 512 Token. Alternative: Zenodo „A Parliamentary Discourse Dataset from the German Bundestag“ (CC BY 4.0, `speeches.parquet` 1,1 GB). **Nicht verwenden:** Manifesto Project (Account + API-Key Pflicht), Wahl-O-Mat-Daten (restriktive Lizenz).

**Akzeptanzkriterien:** Einbettung eines Nutzersatzes < 1 s (WASM); Plot mit 500 Punkten interaktiv (Hover zeigt Redner, Fraktion, Datum, Ausschnitt); Hinweis „Nähe im Embedding-Raum ≠ politische Position“.

**Risiken:** Politische Neutralität → ausgewogene Themenauswahl, alle Fraktionen gleich stark vertreten, keine Parteienbewertung; Texte stets mit Quelle.

### 3.11 Sport – „Kniebeugen zählen: Regel vs. Lernen“

**KI-Grundlagenkonzept:** Vortrainierte Modelle als Feature-Extraktoren, **Feature Engineering** (Keypoints → Gelenkwinkel), regelbasiert vs. gelernt, Robustheit (Kamerawinkel, Verdeckung).

**Demo-Ablauf (4 min):** Mitgeliefertes Video (selbst gedreht, Einwilligung, 2 Personen, frontal und seitlich, je 10 Kniebeugen, davon 3 „unsauber“) → Pose-Skelett-Overlay → Live-Plot Kniewinkel über Zeit → regelbasierter Zähler (Hysterese: < 100° = unten, > 160° = oben) → Zähler stimmt seitlich, frontal Fehler → zweiter Ansatz: kNN/kleines NN auf Winkel-Features, mit 20 gelabelten Frames je Klasse „oben/unten/unsauber“ trainiert → auch „Technik-Feedback“ möglich. Optional Webcam.

**Technik:** `@mediapipe/tasks-vision` PoseLandmarker (`pose_landmarker_lite.task`, lokal), `runningMode: 'VIDEO'`; alternativ `ml5` 1.x `bodyPose` + `neuralNetwork`. Winkelberechnung aus Hüfte–Knie–Knöchel (Landmarks 23/25/27 bzw. 24/26/28), Glättung (gleitender Median, 5 Frames).

```ts
const ang = (a,b,c) => { const v1=sub(a,b), v2=sub(c,b); return acos(dot(v1,v2)/(norm(v1)*norm(v2)))*180/PI; };
if (state==='up' && knee<100) state='down';
if (state==='down' && knee>160) { state='up'; reps++; }
```

**Akzeptanzkriterien:** ≥ 25 fps bei 720p auf Präsentationslaptop (sonst Video auf 480p); Regelzähler auf Seitenvideo 10/10; Konfusionsmatrix für gelernten Klassifikator.

**Alternative ohne Kamera:** xG-Modell (logistische Regression auf Schussdistanz/-winkel) mit StatsBomb Open Data – Lizenz: nicht-kommerziell, Attribution inkl. Logo, Nutzungsvereinbarung; die Weitergabe von Rohdaten ist laut Sekundärquellen nicht gestattet → nur als Plan B, Terms vorher lesen.

### 3.12 Technik – „Die Maschine klingt krank“ (Predictive Maintenance)

**KI-Grundlagenkonzept:** **Anomalieerkennung ohne Fehlerbeispiele** (Autoencoder lernt nur „gesund“), Rekonstruktionsfehler und Schwellenwert, Fehlalarm vs. verpasster Schaden (Precision/Recall), Signalverarbeitung (FFT) als Feature Engineering.

**Demo-Ablauf (4 min):** Simuliertes Lager-Vibrationssignal (Zeitreihe + FFT-Spektrum live) → Autoencoder (TF.js, 64→16→4→16→64 auf normierten FFT-Bändern) trainiert 10 s auf „gesund“ → Rekonstruktionsfehler-Kurve läuft mit → Button „Lagerschaden einspielen“ (Impulse bei Außenring-Defektfrequenz) → Fehler steigt, Alarm → Slider Schwellenwert: niedrig = viele Fehlalarme, hoch = Schaden spät erkannt; ROC-Mini-Plot. Optional: Smartphone als Sensor über DeviceMotion API (HTTPS nötig, nicht im Standardablauf).

**Daten:** Standard: **synthetischer Generator** (seeded): Grundschwingung Drehfrequenz + Harmonische + Rauschen; Schaden = periodische abklingende Impulse bei BPFO = 3,053 × Drehfrequenz (Defektfrequenz-Multiplikator des CWRU-Drive-End-Lagers laut Datensatzbeschreibung). Optional: echte CWRU-Daten (Case Western Reserve University Bearing Data Center, 12 kHz/48 kHz, MATLAB-Dateien, offizielle Seite engineering.case.edu/bearingdatacenter) – Lizenz offiziell nicht ausgewiesen (Kaggle-Spiegel nennen CC BY-SA 4.0 bzw. „Unknown“) → nur kurze Ausschnitte, mit Quellenangabe, nach Klärung.

**Akzeptanzkriterien:** Training < 10 s; Anomalie wird bei Standard-Schwelle innerhalb von 2 s nach Einspielen erkannt; keine Hardware nötig.

**Begründung gegen Hardware-Varianten:** micro:bit CreateAI/Calliope (WebUSB/Bluetooth) und Arduino-WebSerial sind didaktisch stark, aber im Fakultätsrat störanfällig → als Ausblick für Lehrveranstaltungen nennen.

---

## 4. Empfehlungen zur Umsetzung

1. **Reihenfolge:** Mathematik → Informatik → Gesundheitsförderung → Geographie → Technik (reine JS/TF.js-Demos, kein externes Modell) → AES → Chemie → Physik → Sport → Politik → Biologie → Geschichte (abhängig von Fremdmodellen).
2. **Gemeinsame Komponenten zuerst** (`packages/ui`, `ml-core`, `runtime`), inkl. Seeded RNG, Plot-Wrapper (eine Plot-Bibliothek für alle, z. B. Observable Plot oder uPlot – Version beim Installieren pinnen) und „vorberechnet“-Fallback-Schalter.
3. **Jede Demo liefert einen „Präsentationsmodus“**: festes Seed, vorausgewählte Beispiele, große Schrift, Schrittfolge per Pfeiltaste.
4. **Smoke-Test-Skript** (Playwright, headless Chrome, Netz deaktiviert): öffnet alle 12 Seiten, führt Standardablauf aus, prüft Akzeptanzkriterien und dass keine Requests außerhalb `self` stattfinden.

---

## 5. Offene Punkte / zu verifizieren

| Punkt | Status | Aktion |
|---|---|---|
| BirdNET-Gewichte: CC BY-SA 4.0 (PWA) vs. Apache 2.0 (BirdNET+/V3.0) vs. CC BY-NC-SA 4.0 (andere Modelle) | widersprüchlich | Exakte Modellversion festlegen, LICENSE im Repo lesen |
| mol.dev: TF.js-Kompatibilität mit 4.22.0, Modellgröße | Lizenz MIT verifiziert; Größe unverifiziert | Repo klonen, laden, messen |
| frak2021: Lizenz (Apache laut Spiegel), Größe 4,8 MB vs. 5,9 MB je Variante | teilweise verifiziert | Lizenz bei UB Mannheim bestätigen; Datei per SHA-256 fixieren |
| GeoNames-Lizenz und Dateigröße DE-Auszug | unverifiziert | vor Download prüfen |
| `multilingual-e5-small` ONNX-Größe (q8), mDeBERTa 359 MB (Sekundärquelle) | unverifiziert | Dateigrößen auf HF prüfen |
| `@mediapipe/tasks-audio` aktuelle Version (1.0.1 vs. 0.10.35) | unbestätigt | `npm view` |
| YAMNet TF.js (Kaggle): Login/CORS, Lizenzfeld | indirekt: „kein Login für nicht-restriktive Modelle“ | einmalig laden, self-hosten |
| Tesseract.js-Version, `ml-cart`, `fft.js`, `@zxing/browser`, Plot-Lib | nicht verifiziert | bei Installation pinnen, Lizenzen in `LICENSES.md` |
| CWRU-Daten-Lizenz | offiziell nicht ausgewiesen | Synthetik als Standard |
| StatsBomb Open Data | nicht-kommerziell, Attribution + Logo, Nutzungsvereinbarung | nur Plan B |
| Open Food Facts: Lizenzangabe agpl-3.0/odbl auf HF | verifiziert (HF-README) | ODbL-Attribution in UI |
| SnAIp offline/self-hosted ohne Login | unverifiziert | optional prüfen |
| MLU-Explain-Inhalte, „Laboratory Assistant“, „What Happens Next?“ | nicht verifiziert | nur verlinken, nicht einbetten |
| WebGPU unter Linux | eingeschränkt | WASM-Fallback ist Pflicht |

## 6. Caveats

- Versionsangaben stammen aus npm-Seiten und Release-Notes zum Recherchezeitpunkt (November 2026); npm-Snippets waren teils unterschiedlich alt (z. B. MediaPipe 1.1.x vs. 1.2.3, ml5 1.3.1 vs. 1.4.0). Der Coding-Agent soll bei Installation die aktuelle Version pinnen und im `package.json` festhalten.
- Leistungsangaben zu LiteRT.js („bis zu 3× schneller“) stammen aus Fachpresse-Darstellungen; für Transformers.js v4 nennen die Hugging-Face-Release-Notes zu 4.0.0 einen „~4x speedup for BERT-based embedding models“ durch den Operator com.microsoft.MultiHeadAttention der zusammen mit dem ONNX-Runtime-Team neu geschriebenen C++-WebGPU-Runtime. Beides ist für diese Demos irrelevant, weil alle Modelle bewusst klein gehalten werden.
- TensorFlow.js ist weiterhin funktionsfähig, erhält aber seit tfjs-v4.22.0 (21.10.2024, laut GitHub-Releases weiterhin „Latest“) kein neues Stable-Release; Google positioniert LiteRT.js als Nachfolger für Inferenz. Für **Training** im Browser (Mathe, Physik, Technik, Gesundheit) gibt es derzeit keinen gleichwertigen Ersatz – daher bewusst TF.js 4.22.0 verwenden.