# Kidde HomeSafe

Kidde HomeSafe connected smoke and CO detectors in Gladys: alarms, battery, end of life, self-tests, hush and identify — plus scene triggers, scene actions and a dashboard widget.

_Détecteurs de fumée et de CO connectés Kidde HomeSafe dans Gladys : alarmes, piles, tests._

The detectors are read from the Kidde HomeSafe cloud (the detectors have no local API), the same way as the Home Assistant integration [Kidde-HomeSafe](https://github.com/snell-evan-itt/Kidde-HomeSafe). Kidde HomeSafe is sold in the United States and Canada.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: first version. Follow the progress in the [issues](https://github.com/prohand/gladys-kidde-homesafe/issues).

## Install

From Gladys: **Integrations** → external integrations store → **Kidde HomeSafe** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-kidde-homesafe · Open in a codespace: https://codespaces.new/prohand/gladys-kidde-homesafe

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-kidde-homesafe:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
