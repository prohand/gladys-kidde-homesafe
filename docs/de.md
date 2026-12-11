# Kidde HomeSafe

Bringt Ihre vernetzten Kidde HomeSafe-Melder in Gladys: Rauch-, Kohlenmonoxid- (CO), Rauch- + CO-, Raumluftqualitäts- und Wasserleck- + Frostmelder. Alarme, Batterie, Lebensende und Tests erscheinen in Gladys, und Sie können einen Melder aus Gladys testen, stummschalten oder identifizieren.

Die Melder werden aus der **Kidde-Cloud** gelesen (dem Dienst der Kidde-App): Sie haben keine lokale API. Kidde HomeSafe wird in den USA und in Kanada verkauft.

## Bevor Sie beginnen

- Richten Sie Ihre Melder mit der **Kidde**-App ein und prüfen Sie, dass sie dort erscheinen.
- Halten Sie die E-Mail und das Passwort Ihres Kidde-Kontos bereit.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **Kidde HomeSafe** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container startet: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** der Integration:

| Feld                         | Eingabe                                                                     |
| ---------------------------- | --------------------------------------------------------------------------- |
| E-Mail                       | Die E-Mail Ihres Kontos der Kidde-App.                                      |
| Passwort                     | Das Passwort. Bleibt in Gladys, wird nur an Kidde gesendet.                 |
| Aktualisierungsintervall (s) | Wie oft die Kidde-Cloud gelesen wird (standardmäßig 30 s, mindestens 15 s). |

Speichern Sie und klicken Sie dann auf **Verbindung testen**: Die Integration meldet sich an und zählt Ihre Melder.

Bei der ersten Anmeldung sendet Kidde eventuell eine Benachrichtigung an die Kidde-App, um die neue Verbindung zu erlauben: **Bestätigen Sie sie**, sonst werden keine Daten mehr gelesen. Die Sitzung wird im Datenvolume der Integration gespeichert, ein Neustart meldet sich nicht erneut an.

## Geräte

Öffnen Sie den Reiter **Erkennung** und fügen Sie Ihre Melder hinzu. Jeder Melder erhält die Funktionen, die er meldet:

- **Smoke** (Rauch), **Carbon monoxide** (CO), **Water leak** (Wasserleck): die Alarme (0 = normal, 1 = Alarm);
- **Smoke alarm hushed** (Rauchalarm stummgeschaltet), **CO level** (CO-Wert in ppm);
- **Battery low** (Batterie schwach), **Battery** (%), **Days before replacement** (Tage bis zum Austausch);
- **Temperature** (°C) und bei den Luftqualitätsmodellen **Humidity**, **Air pressure**, **CO2**, **Total VOC** und **Air quality index**;
- die Schalter **Test**, **Hush** (stummschalten) und **Identify (beep)** (identifizieren). Test und Hush gehen nach dem Senden wieder aus; es gibt sie nur bei Rauchmeldern.

Verliert die Kidde-Cloud den Kontakt zu einem Melder, zeigt sein Badge **nicht erreichbar**.

## Szenen und Dashboards

**Szenenauslöser** (optionale Filter nach Melder und Ereignisart):

- **Kidde-Alarm ausgelöst**: Rauch, CO, Wasserleck oder Frost. Variablen: Alarmtyp, Name des Melders, Zuhause, CO-Wert.
- **Kidde-Alarm beendet**: Der Melder ist nicht mehr im Alarm.
- **Kidde-Melderstörung**: schwache Batterie, Lebensende oder Sensorfehler.
- **Kidde-Melder online/offline**: Die Cloud hat einen Melder verloren oder wiedergefunden.
- **Kidde-Melder getestet**: Ein Selbsttest wurde ausgeführt (Testtaste oder App).

**Szenenaktionen**:

- **Kidde-Melder testen**: startet den Selbsttest (die Sirene ertönt kurz). Ausgabe: Test gesendet.
- **Kidde-Alarme stummschalten**: schaltet einen Melder stumm, oder alle mit Rauchalarm, wenn keiner gewählt ist. Ausgabe: Anzahl stummgeschalteter Melder.
- **Kidde-Melder identifizieren**: startet oder stoppt das Piepen, mit dem man einen Melder findet.
- **Kidde-Melder aktualisieren**: liest die Cloud sofort. Ausgaben: Melder, Melder im Alarm, Offline-Melder, schwache Batterien — nützlich in einer Bedingung.

**Dashboard-Widget** — **Kidde-Melder**: Anzahl der Alarme, schwachen Batterien und Offline-Melder, eine Zeile pro Melder (Alarme zuerst, in Rot), eine Taste **Aktualisieren** und während eines Rauchalarms eine Taste **Stummschalten** (mit Bestätigung).

## Gut zu wissen

- Gladys ersetzt weder die Sirene Ihrer Melder noch die Benachrichtigungen der Kidde-App: Behalten Sie sie.
- Zeigt die Konfiguration „Kidde hat die E-Mail oder das Passwort abgelehnt“, korrigieren und speichern Sie sie: Die Integration versucht abgelehnte Zugangsdaten nicht selbst erneut.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Forum der Gladys-Community](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-kidde-homesafe/issues).
