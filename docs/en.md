# Kidde HomeSafe

Brings your Kidde HomeSafe connected detectors into Gladys: smoke, carbon monoxide (CO), smoke + CO, indoor air quality and water leak + freeze detectors. Alarms, battery, end of life and tests show up in Gladys, and you can test, hush or identify a detector from Gladys.

The detectors are read from the **Kidde cloud** (the service the Kidde app uses): they have no local API. Kidde HomeSafe is sold in the United States and Canada.

## Before you start

- Install your detectors with the **Kidde** app and check they show up there.
- Keep the e-mail and the password of your Kidde account at hand.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Kidde HomeSafe** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration:

| Field                | What to enter                                                      |
| -------------------- | ------------------------------------------------------------------ |
| E-mail               | The e-mail of your Kidde app account.                              |
| Password             | Its password. Kept in Gladys, sent only to Kidde.                  |
| Refresh interval (s) | How often the Kidde cloud is read (30 s by default, 15 s minimum). |

Save, then click **Test the connection**: the integration logs in and counts your detectors.

On the first login, Kidde may send a notification to the Kidde app asking to allow the new connection: **accept it**, otherwise the readings stop. The session is kept in the integration's data volume, so a restart does not log in again.

## Devices

Open the **Discovery** tab and add your detectors. Each detector gets the features it reports:

- **Smoke**, **Carbon monoxide**, **Water leak**: the alarms (0 = OK, 1 = alarm);
- **Smoke alarm hushed**, **CO level** (ppm);
- **Battery low**, **Battery** (%), **Days before replacement**;
- **Temperature** (°C), and on the air quality models **Humidity**, **Air pressure**, **CO2**, **Total VOC** and **Air quality index**;
- the **Test**, **Hush** and **Identify (beep)** switches. Test and hush fall back to off once the command is sent; test and hush only exist on smoke detectors.

When the Kidde cloud loses contact with a detector, its badge shows **unreachable**.

## Scenes and dashboards

**Scene triggers** (optional filters on the detector and the kind of event):

- **Kidde alarm started**: smoke, CO, water leak or freeze. Variables: alarm type, detector name, home, CO level.
- **Kidde alarm cleared**: the detector is no longer in alarm.
- **Kidde detector fault**: low battery, end of life or sensor fault.
- **Kidde detector online/offline**: the cloud lost or found again a detector.
- **Kidde detector tested**: a self-test ran (from the test button or from the app).

**Scene actions**:

- **Test a Kidde detector**: starts the self-test (the siren sounds briefly). Output: test sent.
- **Hush Kidde alarms**: hushes one detector, or every detector sounding a smoke alarm when none is chosen. Output: number of detectors hushed.
- **Identify a Kidde detector**: starts or stops the beep that helps find a detector.
- **Refresh Kidde detectors**: reads the cloud now. Outputs: detectors, detectors in alarm, offline detectors, low batteries — useful in a condition.

**Dashboard widget** — **Kidde detectors**: the number of alarms, low batteries and offline detectors, one line per detector (alarms first, in red), a **Refresh** button and, during a smoke alarm, a **Hush alarms** button (asks for confirmation).

## Good to know

- Gladys does not replace the siren of your detectors nor the Kidde app notifications: keep them.
- If the configuration screen shows "Kidde refused the e-mail or the password", fix them and save: the integration does not retry wrong credentials on its own.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-kidde-homesafe/issues).
