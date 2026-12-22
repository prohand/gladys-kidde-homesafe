# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

### Fixed

- An error of Gladys right after the connection (restart, too many requests) no
  longer stops the integration.

## [1.1.0] - 2026-12-11

### Added

- First version of the Kidde HomeSafe integration, created from the Gladys JavaScript template.
- Kidde HomeSafe cloud client: login with the Kidde app account, session kept in `/data`, automatic re-login when it expires.
- Kidde detectors as Gladys devices: smoke, CO, CO level, water leak, battery, days before replacement, temperature and indoor air quality (humidity, pressure, CO2, VOC, AQI), with the test, hush and identify switches.
- Scene triggers: alarm started, alarm cleared, detector fault, detector online/offline, detector tested.
- Scene actions: test a detector, hush alarms, identify a detector, refresh the detectors.
- "Kidde detectors" dashboard widget: alarms, low batteries, offline detectors, refresh and hush buttons.
- "Test the connection" button in the configuration screen.
- Documentation in English, French, German and Spanish, and the integration cover.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The example code of the template (demo devices, Open-Meteo weather station).

[Unreleased]: https://github.com/prohand/gladys-kidde-homesafe/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-kidde-homesafe/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-kidde-homesafe/releases/tag/v1.1.0
