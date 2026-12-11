// -----------------------------------------------------------------------------
// Device registry.
//
// Kidde HomeSafe has one device type, the detector (src/devices/detector.js):
// smoke, CO, smoke + CO, indoor air quality and water leak models share the
// same data format, and the features follow what each detector reports.
// -----------------------------------------------------------------------------

import { detector } from './detector.js';

export const DEVICE_BLUEPRINTS = [detector];

// Every scene trigger key the code fires: each one must be declared in the
// manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = DEVICE_BLUEPRINTS.flatMap((bp) => bp.sceneTriggers ?? []);

/** Discovery payload of every detector of the account. */
export function buildDiscoveredDevices(gladys, kiddeDevices) {
  return kiddeDevices.map((data) => detector.buildDevice(gladys, data));
}

/** States of every detector of the account. */
export function buildAllStates(gladys, kiddeDevices) {
  return kiddeDevices.flatMap((data) => detector.buildStates(gladys, data));
}
