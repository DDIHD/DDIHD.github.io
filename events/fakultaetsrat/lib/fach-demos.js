/**
 * Single source for the 12 faculty demos: overview cards (slides/fachspezifisch.html) and the demo
 * pages (slides/fach-<key>.html → mountFachDemo(key)).
 *
 * kind 'vue'        -> Vue app from apps.config.js, embedded with embedApp() (deck.config entry needs apps: [name])
 * kind 'standalone' -> own web app under apps/fach-…/ (runtime libraries/models from CDNs), plain iframe
 *
 * traffic: rough download on first visit (browser cache afterwards); trafficExtra: optional, on demand.
 * licenses: models, data, libraries (own code of the demos: project licence).
 * explain: [heading, text] sections for the ⓘ info popover (plain language, for laypeople).
 */
export const FACH_DEMOS = [
  {
    key: 'aes', fach: 'Alltagskultur & Gesundheit', head: 'AES', title: 'Wie verarbeitet ist mein Essen?',
    explain: [
      ["Worum geht's?", "Lebensmittel werden im NOVA-System von 1 (unverarbeitet, z. B. Milch) bis 4 (hochverarbeitet, z. B. Chips) eingeteilt. Der Computer soll diese Einstufung allein aus der Nährwerttabelle lernen – mit 900 echten Produkten aus der Datenbank Open Food Facts."],
      ["So geht's", "Oben steht ein Ausschnitt der Daten: Rot markiert sind unmögliche Werte (z. B. 396 g Fett pro 100 g), blau fehlende Werte, gelb doppelte Einträge. Links lassen sich diese Fehler per Häkchen entfernen. Unten sieht man den gelernten „Entscheidungsbaum“: eine Kette einfacher Ja/Nein-Fragen wie „Zucker ≤ 4,7 g?“."],
      ['Worauf achten?', "Der Baum versteht nicht, was „Verarbeitung“ ist – er findet nur Zahlenmuster, die zufällig dazu passen. Und: Daten zu bereinigen ist kein Selbstzweck. Wer zu viel löscht, hat am Ende weniger zum Lernen. Probieren Sie auch „Anzahl Zusatzstoffe“ als Merkmal aus."]
    ],
    concept: 'Datenqualität („Garbage in, garbage out“) und interpretierbare Modelle: Ein Entscheidungsbaum schätzt den NOVA-Verarbeitungsgrad – über Nährwerte als Ersatzmerkmale.',
    method: 'Datenbereinigung + Entscheidungsbaum (Tabellendaten)', kind: 'vue', app: 'fachaes',
    traffic: '≈ 0,3 MB', licenses: ['Open Food Facts: ODbL 1.0 / DbCL 1.0 (900 Produkte, Snapshot)']
  },
  {
    key: 'biologie', fach: 'Biologie', head: 'Biologie', title: 'Wer singt da?',
    explain: [
      ["Worum geht's?", "BirdNET ist ein neuronales Netz der TU Chemnitz und der Cornell University, das rund 6 500 Vogelarten an ihrem Gesang erkennt. Es läuft hier komplett im Browser – keine Aufnahme verlässt das Gerät."],
      ["So geht's", "Wählen Sie eine Aufnahme. Das Netz „hört“ nicht wie wir, sondern betrachtet ein Bild des Tons: das Spektrogramm (oben, hohe Töne oben, Zeit nach rechts). Unten stehen die wahrscheinlichsten Arten mit Prozentwert. Der Schieberegler „Konfidenzschwelle“ legt fest, ab wann das Ergebnis als Treffer zählt."],
      ['Worauf achten?', "Eine niedrige Schwelle findet mehr – aber auch Falsches. Eine hohe Schwelle ist vorsichtig – und übersieht leise Vögel. Der Standortfilter nutzt Vorwissen („Welche Vögel gibt es im Mai in Heidelberg?“). Beim „Gemisch“ und mit Straßenlärm wird es schwierig – wie für uns auch."]
    ],
    concept: 'Unsicherheit und Konfidenzschwellen, Vorwissen als Prior (Ort, Jahreszeit), das Spektrogramm als Datenrepräsentation, Grenzen bei überlagerten Stimmen.',
    method: 'Audio → Spektrogramm → CNN (BirdNET)', kind: 'standalone', src: 'apps/fach-bio/index.html', allow: 'microphone',
    traffic: '≈ 62 MB', licenses: ['BirdNET-Modelle: CC BY-SA 4.0', 'BirdNET-Live-Code: MIT', 'Aufnahmen (xeno-canto via Commons): CC BY-SA 4.0', 'TensorFlow.js: Apache-2.0']
  },
  {
    key: 'chemie', fach: 'Chemie', head: 'Chemie', title: 'Löst sich das?',
    explain: [
      ["Worum geht's?", "Wie gut löst sich ein Stoff in Wasser? Statt im Labor zu messen, schätzen hier zehn neuronale Netze die Löslichkeit allein aus der chemischen Formel, die als Zeichenkette (SMILES) geschrieben wird – wie ein Satz aus Atomen."],
      ["So geht's", "Wählen Sie links ein Molekül. Oben erscheinen die Strukturformel und einige berechnete Kennzahlen. Unten zeigt jeder Punkt die Schätzung eines der zehn Netze; die Balken darunter fassen sie zusammen. Die gestrichelte Linie ist der Literaturwert, falls bekannt."],
      ['Worauf achten?', "Sind sich die zehn Netze einig, ist die Vorhersage meist verlässlich. Streuen sie stark – wie beim Metall-Molekül Ferrocen –, kannten sie so etwas nicht aus dem Training. Dann „weiß das Modell, dass es nichts weiß“. Diese ehrliche Unsicherheit ist oft wertvoller als eine einzelne Zahl."]
    ],
    concept: 'Repräsentation (SMILES/SELFIES als „Sprache“ der Moleküle), Regression und Modellunsicherheit über ein Ensemble – Warnung bei unbekannten Molekülen.',
    method: 'Regression mit Deep Ensemble (10 LSTMs)', kind: 'standalone', src: 'apps/fach-chemie/index.html',
    traffic: '≈ 16 MB', trafficExtra: '+ 14 MB für eigene SMILES', licenses: ['mol.dev-Modelle + Code: MIT', 'RDKit.js: BSD-3-Clause', 'TensorFlow.js: Apache-2.0', 'Pyodide: MPL-2.0 · selfies: Apache-2.0']
  },
  {
    key: 'geographie', fach: 'Geographie', head: 'Geographie', title: 'Klimazonen selbst entdecken',
    explain: [
      ["Worum geht's?", "Die Erde wird klassisch in Klimazonen eingeteilt (nach Köppen und Geiger). Grundlage sind für jeden Ort die mittleren Temperaturen und Niederschläge der zwölf Monate (1991–2020). Kann ein Computer diese Zonen selbst finden?"],
      ["So geht's", "1 · Die Expertenregel zeigt die bekannte Köppen-Karte. 2 · „k-means“ sortiert alle Orte ohne Vorgaben in k Gruppen ähnlicher Klimadaten – wie Wäsche nach Farbe sortieren, ohne die Farbnamen zu kennen. 3 · Der Entscheidungsbaum lernt aus Beispielen mit bekannter Zone. Ein Klick auf die Karte zeigt das Klimadiagramm des Ortes."],
      ['Worauf achten?', "Ohne Vorgaben entdeckt k-means Wüsten, Tropen und Polargebiete von selbst – aber die Zahl k und die gewählten Merkmale bestimmen das Ergebnis. Der Baum findet mit passenden Merkmalen fast genau die Schwellenwerte, die Köppen vor 100 Jahren festgelegt hat."]
    ],
    concept: 'Unüberwachtes Lernen (Clustering) vs. überwachtes Lernen (Entscheidungsbaum) vs. Expertenregel (Köppen). Wahl von k und der Merkmale bestimmt das Ergebnis.',
    method: 'k-means vs. Köppen-Regel vs. Entscheidungsbaum', kind: 'vue', app: 'fachgeographie',
    traffic: '≈ 1,7 MB', licenses: ['Klimadaten Beck et al. (2023): CC BY 4.0']
  },
  {
    key: 'geschichte', fach: 'Geschichte', head: 'Geschichte', title: 'Vom Frakturdruck zur Karte',
    explain: [
      ["Worum geht's?", "Archive digitalisieren alte Drucke. Eine KI-Kette liest erst den Text (Texterkennung, OCR), sucht dann Namen von Orten und Personen und setzt die Orte auf eine Karte. Jeder Schritt kann Fehler machen – und gibt sie an den nächsten weiter."],
      ["So geht's", "Oben links liegt eine Seite in Frakturschrift (selbst erzeugt, damit der richtige Text bekannt ist). Daneben lesen zwei OCR-Modelle die Seite: ein Standardmodell und eines, das auf Fraktur trainiert wurde. Die Zeichenfehlerrate (CER) zählt falsch gelesene Zeichen. Unten sind erkannte Namen markiert und auf der Karte eingetragen."],
      ['Worauf achten?', "Schieben Sie „Alterung“ nach rechts: Mit schlechterem Druck steigt die Fehlerrate – und Orte fehlen plötzlich auf der Karte. Aus „Cöln“ wird z. B. „Cö rl.“, das kein Ortsverzeichnis kennt. KI-Ergebnisse brauchen deshalb Quellenkritik wie jede andere Quelle."]
    ],
    concept: 'KI-Pipelines und Fehlerfortpflanzung: OCR-Fehler → Namensfehler → falsche oder fehlende Orte. Zeichenfehlerrate (CER) und Quellenkritik an KI-Output.',
    method: 'OCR → Named Entity Recognition → Geokodierung', kind: 'standalone', src: 'apps/fach-text/geschichte.html',
    traffic: '≈ 11 MB', trafficExtra: '+ 135 MB optionales KI-NER', licenses: ['Tesseract.js + deu-Modell: Apache-2.0', 'frak2021 (UB Mannheim): Apache-2.0', 'NER distilbert-ner-hrl: AFL-3.0', 'Natural Earth: gemeinfrei · UnifrakturMaguntia: OFL']
  },
  {
    key: 'gesundheit', fach: 'Gesundheitsförderung', head: 'Gesundheit', title: 'Modell trifft Wirklichkeit: Epidemie',
    explain: [
      ["Worum geht's?", "Wie breitet sich eine Krankheit aus? Das SIR-Modell teilt die Bevölkerung in Anfällige (S), Infizierte (I) und Genesene (R). Es beruht auf einfachen Annahmen über Ansteckung und Genesung – nicht auf Mustern in großen Datenmengen. Alle Zahlen sind simuliert."],
      ["So geht's", "Teil 1: Mit den Reglern verändern Sie Ansteckungsfähigkeit, Kontaktbeschränkungen oder Impfquote und sehen sofort die Folgen für die Kurven. Teil 2: Das Modell bekommt nur die Meldezahlen der ersten Tage und „lernt“ daraus seine Parameter – Schritt für Schritt, indem es den Fehler verkleinert (Kurve unten)."],
      ['Worauf achten?', "Mit wenigen beobachteten Tagen ist die Prognose sehr unsicher: Das Band („Unsicherheit schätzen“) ist breit. Mit mehr Tagen wird es schmaler. Eine Vorhersage ohne Unsicherheitsangabe ist nur die halbe Wahrheit."]
    ],
    concept: 'Mechanistisches Modell (SIR) + Parameterschätzung als „Lernen“ per Gradientenabstieg. Prognoseunsicherheit hängt davon ab, wie viele Tage beobachtet wurden.',
    method: 'Simulation + Parameterschätzung + Bootstrap', kind: 'vue', app: 'fachgesundheit',
    traffic: '≈ 0,2 MB', licenses: ['nur simulierte Daten']
  },
  {
    key: 'informatik', fach: 'Informatik', head: 'Informatik', title: 'Der Roboter lernt durch Belohnung',
    explain: [
      ["Worum geht's?", "Beim „bestärkenden Lernen“ lernt ein Programm durch Ausprobieren: Für gute Aktionen gibt es Belohnung, für schlechte Strafe. So haben Computer z. B. Go und Schach spielen gelernt. Hier lernt ein Roboter, den Weg zum Ziel 🏁 zu finden, ohne in Fallen ⚡ zu tappen."],
      ["So geht's", "Klicken Sie mehrmals auf „100 Episoden“. Die Pfeile zeigen, welche Richtung der Roboter an jeder Stelle für die beste hält; die Farbe zeigt, wie viel Belohnung er dort erwartet. Die Kurve rechts steigt, wenn er besser wird. Mit dem Level-Editor lassen sich Wände, Fallen und Bonusfelder setzen."],
      ['Worauf achten?', "Der Roboter tut genau das, was belohnt wird – nicht unbedingt das, was wir meinen. Legen Sie einen Bonus ⭐ neben den Start: Er sammelt dann endlos Punkte, statt ins Ziel zu gehen („Reward Hacking“). Die Neugier ε regelt, wie oft er Neues ausprobiert statt Bekanntes zu wiederholen."]
    ],
    concept: 'Reinforcement Learning: Exploration vs. Exploitation, die Q-Tabelle als Gedächtnis – und Reward Hacking, wenn die Belohnung schlecht definiert ist.',
    method: 'Tabellarisches Q-Learning (Gridworld)', kind: 'vue', app: 'fachinformatik',
    traffic: '≈ 0,2 MB', licenses: ['keine externen Daten']
  },
  {
    key: 'mathematik', fach: 'Mathematik', head: 'Mathematik', title: 'Wann lernt ein Modell zu viel?',
    explain: [
      ["Worum geht's?", "Ein Modell soll aus Messpunkten den Zusammenhang dahinter lernen – nicht die Punkte auswendig. Lernt es zu wenig, ist es zu grob (Underfitting); lernt es zu viel, folgt es jedem Zufallsrauschen (Overfitting)."],
      ["So geht's", "Gefüllte Punkte dienen zum Lernen (Training), Ringe werden zurückgehalten, um das Modell zu prüfen (Test). Erhöhen Sie den Grad des Polynoms: Bei 1 ist die Kurve zu steif, bei 3 passt sie, bei 15 schlängelt sie sich durch alle Trainingspunkte – und verfehlt die Testpunkte. Die Kurve unten links zeigt das als typische U-Form."],
      ['Worauf achten?', "Ein kleiner Fehler auf den Trainingsdaten beweist nichts – entscheidend ist der Testfehler. Mehr Daten zähmen auch komplexe Modelle. Unter „MSE ↔ MAE“ sieht man, wie stark ein einzelner Ausreißer das Ergebnis verbiegen kann, je nachdem wie man Fehler zählt."]
    ],
    concept: 'Modellkomplexität, Over-/Underfitting, Train/Test-Split, Generalisierungsfehler – und wie die Wahl der Verlustfunktion (MSE vs. MAE) Ausreißer gewichtet.',
    method: 'Polynomregression vs. neuronales Netz', kind: 'vue', app: 'fachmathematik',
    traffic: '≈ 1,6 MB', licenses: ['TensorFlow.js: Apache-2.0', 'synthetische Daten']
  },
  {
    key: 'physik', fach: 'Physik', head: 'Physik', title: 'Formel oder Black Box?',
    explain: [
      ["Worum geht's?", "Zwei Wege, aus Messdaten zu lernen: Die „symbolische Regression“ sucht eine Formel aus Bausteinen wie √, ², + (wie eine Physikerin). Ein neuronales Netz passt sich dagegen ohne Formel als „Black Box“ an die Daten an."],
      ["So geht's", "Simuliert sind Messungen der Schwingungsdauer eines Pendels für Längen bis 1 m (schattierter Bereich). Klicken Sie auf „Formel suchen + Netz trainieren“. Beide treffen die Messpunkte gut. Spannend ist der Bereich rechts davon: Wie lang schwingt ein 5-m-Pendel?"],
      ['Worauf achten?', "Die gefundene Formel T ≈ 2,01·√L gilt auch weit außerhalb der Messung – das Netz liegt dort deutlich daneben. Beim „Fall mit Luftwiderstand“ fehlen der Formelsuche die passenden Bausteine, dann scheitern beide. Vorwissen über die Welt entscheidet mit."]
    ],
    concept: 'Interpolation vs. Extrapolation: Eine gefundene Formel gilt auch außerhalb der Messung, ein neuronales Netz meist nicht. Vorwissen (Bausteine) entscheidet.',
    method: 'Symbolische Regression vs. neuronales Netz', kind: 'vue', app: 'fachphysik',
    traffic: '≈ 1,6 MB', licenses: ['TensorFlow.js: Apache-2.0', 'synthetische Messdaten']
  },
  {
    key: 'politik', fach: 'Politik', head: 'Politik', title: 'Wie nah sind sich Reden?',
    explain: [
      ["Worum geht's?", "Sprachmodelle übersetzen Text in lange Zahlenreihen („Embeddings“). Texte mit ähnlicher Bedeutung bekommen ähnliche Zahlen – Bedeutung wird zu Geometrie. Grundlage sind echte Redeausschnitte aus dem Bundestag."],
      ["So geht's", "Jeder Punkt ist ein Redeausschnitt; nahe Punkte haben ähnliche Bedeutung. Mit der Maus lässt sich jeder Ausschnitt lesen. Ein eigener Satz erscheint als Stern ★, darunter seine nächsten Nachbarn. Rechts bewertet das Modell, welches Etikett am besten zum Satz passt."],
      ['Worauf achten?', "Die Reden ordnen sich eher nach Thema als nach Partei. Nähe bedeutet ähnliche Wortwahl – nicht ähnliche politische Position. Klicken Sie auf „Umformulieren“: Wird aus „Sicherheit“ „Abschottung“, verschiebt sich das Ergebnis. Wer die Etiketten wählt, lenkt die Antwort (Framing)."]
    ],
    concept: 'Embeddings: Bedeutung als Vektor. Reden ordnen sich nach Thema – und Zero-Shot-Etiketten zeigen, wie die Formulierung (Framing) das Ergebnis lenkt.',
    method: 'Satz-Embeddings + PCA + Zero-Shot', kind: 'standalone', src: 'apps/fach-text/politik.html',
    traffic: '≈ 140 MB', licenses: ['Bundestag-v2 (ParlSpeech-Reden): CC0 1.0', 'multilingual-e5-small: MIT', 'Transformers.js: Apache-2.0']
  },
  {
    key: 'sport', fach: 'Sport', head: 'Sport', title: 'Kniebeugen zählen: Regel vs. Lernen',
    explain: [
      ["Worum geht's?", "Ein fertig trainiertes Modell (MediaPipe) erkennt im Video 33 Körperpunkte wie Hüfte, Knie und Knöchel. Daraus berechnen wir Gelenkwinkel – und zählen Kniebeugen auf zwei Arten: mit einer festen Regel und mit einem Verfahren, das aus Beispielen lernt."],
      ["So geht's", "Das Skelett im Video zeigt die erkannten Punkte, die Kurve unten den Kniewinkel. Regel A zählt eine Wiederholung, wenn der Winkel unter die rote und dann über die grüne Linie geht. Für B übernehmen Sie Beispiele von der Regel – die Momente fliegen als „oben“ / „unten“ ins Feld B – und klicken dann auf „Modell trainieren“. Die Karte unten rechts zeigt die Vorhersage des Modells: grün = oben, rot = unten."],
      ['Worauf achten?', "Die feste Regel funktioniert nur, wenn der Blickwinkel stimmt – von vorn gefilmt („Frontal“) sieht der Kniewinkel anders aus. Das gelernte Verfahren nutzt mehrere Merkmale und passt sich an die gegebenen Beispiele an. Die Kamera startet nur nach Klick; nichts wird gespeichert."]
    ],
    concept: 'Vortrainierte Modelle als Merkmalsextraktoren, Feature Engineering (Körperpunkte → Gelenkwinkel), feste Regel vs. Lernen aus Beispielen, Robustheit gegenüber dem Kamerawinkel.',
    method: 'Pose-Keypoints → Winkel → Regel vs. kNN', kind: 'standalone', src: 'apps/fach-sport/index.html', allow: 'camera',
    traffic: '≈ 16 MB', licenses: ['MediaPipe + Pose-Modell: Apache-2.0', 'Beispielvideo (FitnessScape, Commons): CC BY 3.0']
  },
  {
    key: 'technik', fach: 'Technik', head: 'Technik', title: 'Die Maschine klingt krank',
    explain: [
      ["Worum geht's?", "Maschinen kündigen Schäden oft durch veränderte Schwingungen an. Fehlerbeispiele sind aber selten. Deshalb lernt hier ein neuronales Netz („Autoencoder“) nur, wie eine gesunde Maschine klingt – und meldet alles, was davon abweicht."],
      ["So geht's", "Oben laufen das Schwingungssignal und sein Frequenzspektrum. Klicken Sie auf „Autoencoder trainieren“: Das Netz lernt, gesunde Spektren nachzubauen. Spielen Sie dann einen Lagerschaden ein – der „Rekonstruktionsfehler“ unten steigt über die Schwelle, es gibt Alarm."],
      ['Worauf achten?', "Mit der Alarmschwelle wägen Sie ab: niedrig = viele Fehlalarme, hoch = Schäden werden spät oder gar nicht erkannt (Kurve rechts). Stellen Sie die Drehzahl um 15 % höher: Auch ohne Schaden gibt es Alarm – die Maschine verhält sich anders als alles Gelernte."]
    ],
    concept: 'Anomalieerkennung ohne Fehlerbeispiele: Ein Autoencoder lernt nur „gesund“. Die Alarmschwelle wägt Fehlalarme gegen verpasste Schäden ab (ROC).',
    method: 'FFT-Merkmale + Autoencoder (unüberwacht)', kind: 'vue', app: 'fachtechnik',
    traffic: '≈ 1,6 MB', licenses: ['TensorFlow.js: Apache-2.0', 'synthetische Schwingungsdaten']
  }
]

export const fachDemo = (key) => FACH_DEMOS.find((d) => d.key === key)

/** Slide index (0-based) of a demo page in the surrounding deck, or -1. */
export function deckIndexOf(key) {
  try {
    const manifest = JSON.parse(window.parent.document.getElementById('deck-manifest').textContent)
    return manifest.slides.findIndex((s) => s.src === `slides/fach-${key}.html`)
  } catch {
    return -1
  }
}

/** Navigates the deck (or, standalone, this window) to a slide page. */
export function goToSlide(srcKey) {
  const index = srcKey === 'overview'
    ? (() => { try { return JSON.parse(window.parent.document.getElementById('deck-manifest').textContent).slides.findIndex((s) => s.src === 'slides/fachspezifisch.html') } catch { return -1 } })()
    : deckIndexOf(srcKey)
  if (index >= 0 && window.parent !== window) window.parent.location.hash = `#${index + 1}`
  else window.location.href = srcKey === 'overview' ? 'fachspezifisch.html' : `fach-${srcKey}.html`
}
