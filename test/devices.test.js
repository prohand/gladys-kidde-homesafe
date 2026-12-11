import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  FEATURES,
  activeAlarms,
  activeFaults,
  buildDevice,
  buildStates,
  commandFor,
  featureKeys,
  isBatteryLow,
  isOffline,
  readLifeDays,
  readNumber,
  readTemperature,
  supportsTest,
} from '../src/devices/detector.js';
import { buildAllStates, buildDiscoveredDevices } from '../src/devices/index.js';
import { KIDDE_COMMANDS } from '../src/kidde.js';
import { iaqDetector, smokeDetector, waterDetector } from './fixtures.js';

const gladys = createFakeGladys();
const ALL = [smokeDetector(), iaqDetector(), waterDetector()];

const stateOf = (states, data, key) =>
  states.find(
    (state) =>
      state.device_feature_external_id ===
      gladys.externalIds('detector', String(data.id)).feature(key),
  )?.state;

test('Gladys accepts the discovery payload of every detector model', async () => {
  // The SDK fake checks the payload like the host API: external_id prefix,
  // known category/type/unit, and the NOT NULL columns of every feature.
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, ALL));
  assert.equal(fresh.fake.discoveredDevices.length, 3);
});

test('every feature carries the columns Gladys needs to create it', () => {
  for (const device of buildDiscoveredDevices(gladys, ALL)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name ?? feature.external_id}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min must be a finite number`);
      assert.ok(Number.isFinite(feature.max), `${where}: max must be a finite number`);
      assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('the external ids are built from the Kidde device id, never the label', () => {
  const device = buildDevice(gladys, smokeDetector({ label: 'Renamed' }));
  assert.equal(device.external_id, gladys.externalIds('detector', '5001').device);
  assert.equal(device.name, 'Renamed');
  assert.equal(buildDevice(gladys, smokeDetector({ label: '' })).name, 'Kidde 5001');
});

test('the detectors are read by the integration timer, not polled by Gladys', () => {
  for (const device of buildDiscoveredDevices(gladys, ALL)) {
    assert.equal(device.should_poll, false);
    assert.equal(device.poll_frequency, undefined);
  }
});

test('a smoke detector exposes its alarms, battery, life and commands', () => {
  const keys = featureKeys(smokeDetector());
  for (const key of [
    FEATURES.SMOKE,
    FEATURES.SMOKE_HUSHED,
    FEATURES.CO,
    FEATURES.CO_LEVEL,
    FEATURES.BATTERY_LOW,
    FEATURES.TEMPERATURE,
    FEATURES.LIFE,
    FEATURES.TEST,
    FEATURES.HUSH,
    FEATURES.IDENTIFY,
  ]) {
    assert.ok(keys.includes(key), `missing ${key}`);
  }
  assert.ok(!keys.includes(FEATURES.WATER));
  const smoke = buildDevice(gladys, smokeDetector()).features[0];
  assert.equal(smoke.category, DEVICE_FEATURE_CATEGORIES.SMOKE_SENSOR);
  assert.equal(smoke.type, DEVICE_FEATURE_TYPES.SENSOR.BINARY);
});

test('an air quality detector exposes its measurements with SDK units', () => {
  const device = buildDevice(gladys, iaqDetector());
  const byKey = (key) => device.features.find((f) => f.external_id.endsWith(`:${key}`));
  assert.equal(byKey(FEATURES.TEMPERATURE).unit, DEVICE_FEATURE_UNITS.CELSIUS);
  assert.equal(byKey(FEATURES.HUMIDITY).unit, DEVICE_FEATURE_UNITS.PERCENT);
  assert.equal(byKey(FEATURES.PRESSURE).unit, DEVICE_FEATURE_UNITS.HECTO_PASCAL);
  assert.equal(byKey(FEATURES.CO2).category, DEVICE_FEATURE_CATEGORIES.CO2_SENSOR);
  assert.equal(byKey(FEATURES.VOC).unit, DEVICE_FEATURE_UNITS.PPB);
  assert.equal(byKey(FEATURES.AIR_QUALITY).type, DEVICE_FEATURE_TYPES.AIRQUALITY_SENSOR.AQI);
});

test('a water leak detector has no test nor hush, but a leak sensor and a battery', () => {
  const keys = featureKeys(waterDetector());
  assert.ok(keys.includes(FEATURES.WATER));
  assert.ok(keys.includes(FEATURES.BATTERY));
  assert.ok(!keys.includes(FEATURES.TEST));
  assert.ok(!keys.includes(FEATURES.HUSH));
  assert.equal(supportsTest(waterDetector()), false);
  assert.equal(supportsTest({ model: 'cowifidetector', smoke_alarm: false }), false);
  assert.equal(supportsTest({ model: 'detect-unknown', smoke_alarm: false }), true);
});

test('the states follow the detector data', () => {
  const alarm = smokeDetector({ smoke_alarm: true, co_ppm: 42, battery_state: 'Low' });
  const states = buildStates(gladys, alarm);
  assert.equal(stateOf(states, alarm, FEATURES.SMOKE), 1);
  assert.equal(stateOf(states, alarm, FEATURES.CO), 0);
  assert.equal(stateOf(states, alarm, FEATURES.CO_LEVEL), 42);
  assert.equal(stateOf(states, alarm, FEATURES.BATTERY_LOW), 1);
  assert.equal(stateOf(states, alarm, FEATURES.TEMPERATURE), 20, '68 °F is 20 °C');
  assert.equal(stateOf(states, alarm, FEATURES.LIFE), 400 * 7, 'weeks become days');
  assert.equal(stateOf(states, alarm, FEATURES.TEST), undefined, 'momentary: not published');

  const iaq = iaqDetector();
  const iaqStates = buildAllStates(gladys, [iaq]);
  assert.equal(stateOf(iaqStates, iaq, FEATURES.TEMPERATURE), 21.5);
  assert.equal(stateOf(iaqStates, iaq, FEATURES.CO2), 650);
  assert.equal(stateOf(iaqStates, iaq, FEATURES.LIFE), 3000, 'DETECT series counts days');
});

test('readers tolerate missing and odd values', () => {
  assert.equal(readNumber(null), null);
  assert.equal(readNumber({ value: 'n/a' }), null);
  assert.equal(readNumber('12'), 12);
  assert.equal(readTemperature({ iaq_temperature: { value: 77, Unit: 'F' } }), 25);
  assert.equal(readTemperature({ iaq_temperature: { value: null } }), null);
  assert.equal(readLifeDays({}), null);
  const states = buildStates(gladys, smokeDetector({ co_ppm: null, temperature: null }));
  assert.ok(states.every((state) => Number.isFinite(state.state)));
});

test('alarms, faults and connection are read from every Kidde flag', () => {
  assert.deepEqual(activeAlarms(smokeDetector()), []);
  assert.deepEqual(activeAlarms(smokeDetector({ smoke_alarm: true, co_alarm: true })), [
    'smoke',
    'co',
  ]);
  assert.deepEqual(activeAlarms(waterDetector({ water_alarm: true, low_temp_alarm: true })), [
    'water',
    'freeze',
  ]);
  assert.deepEqual(activeFaults(smokeDetector({ flt_eol: true, flt_pho: true })), [
    'end_of_life',
    'sensor_fault',
  ]);
  assert.equal(isBatteryLow(smokeDetector({ battery_state: 'ok' })), false);
  assert.equal(isBatteryLow(smokeDetector({ battery_state: 'Very low' })), true);
  assert.equal(isOffline(smokeDetector({ offline: true })), true);
  assert.equal(isOffline(smokeDetector({ contact_lost: true })), true);
});

test('commandFor maps the switches to Kidde commands', () => {
  assert.equal(commandFor(FEATURES.TEST, 1), KIDDE_COMMANDS.TEST);
  assert.equal(commandFor(FEATURES.TEST, 0), null);
  assert.equal(commandFor(FEATURES.HUSH, 1), KIDDE_COMMANDS.HUSH);
  assert.equal(commandFor(FEATURES.IDENTIFY, 1), KIDDE_COMMANDS.IDENTIFY);
  assert.equal(commandFor(FEATURES.IDENTIFY, 0), KIDDE_COMMANDS.IDENTIFY_CANCEL);
  assert.throws(() => commandFor(FEATURES.SMOKE, 1), /read-only/);
});
