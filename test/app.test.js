// -----------------------------------------------------------------------------
// The integration end to end: src/app.js wired on the SDK's fake Gladys, the
// Kidde cloud served in memory (test/fixtures.js).
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../src/app.js';
import { FEATURES } from '../src/devices/detector.js';
import { diffEvents, SCENE_TRIGGERS } from '../src/hub.js';
import { KiddeClient } from '../src/kidde.js';
import { TEXTS } from '../src/i18n.js';
import { CONFIG, HOME, createFakeCloud, smokeDetector, waterDetector } from './fixtures.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

async function setup(t, { devices, config = CONFIG } = {}) {
  const cloud = createFakeCloud({ devices });
  const gladys = createFakeGladys({ config });
  const hub = registerHandlers(gladys, {
    createClient: (cfg) =>
      new KiddeClient({ email: cfg.email, password: cfg.password, fetch: cloud.fetch }),
  });
  await gladys.connect();
  // Stops the refresh timer of the hub.
  t.after(() => gladys.disconnect());
  const ids = (data) => gladys.externalIds('detector', String(data.id));
  return { cloud, gladys, hub, ids };
}

test('on connection, the detectors, their states and their badge are published', async (t) => {
  const { gladys, ids } = await setup(t, { devices: [smokeDetector(), waterDetector()] });
  assert.equal(gladys.fake.discoveredDevices.length, 2);
  assert.equal(gladys.fake.lastState(ids(smokeDetector()).feature(FEATURES.SMOKE)), 0);
  assert.equal(gladys.fake.lastState(ids(waterDetector()).feature(FEATURES.BATTERY)), 90);
  assert.deepEqual(
    gladys.fake.transports.map((entry) => entry.transport),
    [DEVICE_TRANSPORTS.CLOUD, DEVICE_TRANSPORTS.CLOUD],
  );
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first reading fires no event');
});

test('the transitions fire the scene triggers, with declared keys only', async (t) => {
  const { cloud, gladys, hub, ids } = await setup(t, {
    devices: [smokeDetector(), waterDetector()],
  });
  cloud.devices = [
    smokeDetector({ smoke_alarm: true, co_ppm: 12, last_test_time: '2026-12-11T11:00:00Z' }),
    waterDetector({ offline: true, low_battery_alarm: true }),
  ];
  await hub.refresh();
  const byKey = (key) => gladys.fake.sceneEvents.filter((event) => event.key === key);

  const [alarm] = byKey(SCENE_TRIGGERS.ALARM_STARTED);
  assert.deepEqual(alarm.data, {
    device: ids(smokeDetector()).device,
    device_name: 'Hallway',
    location: 'Home',
    alarm: 'smoke',
    co_level: 12,
  });
  assert.equal(byKey(SCENE_TRIGGERS.TEST_COMPLETED).length, 1);
  assert.equal(byKey(SCENE_TRIGGERS.CONNECTION_CHANGED)[0].data.status, 'offline');
  assert.equal(byKey(SCENE_TRIGGERS.FAULT_DETECTED)[0].data.fault, 'low_battery');
  assert.equal(gladys.fake.lastState(ids(smokeDetector()).feature(FEATURES.SMOKE)), 1);
  assert.equal(gladys.fake.transports.at(-1).transport, DEVICE_TRANSPORTS.UNREACHABLE);

  // The core keeps the `fields` (filters) and `variables` keys only.
  for (const event of gladys.fake.sceneEvents) {
    const trigger = manifest.scene_triggers.find((entry) => entry.key === event.key);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [key, value] of Object.entries(event.data)) {
      assert.ok(declared.includes(key), `${event.key}: data.${key} is not declared`);
      assert.ok(value === null || typeof value !== 'object', `data.${key} must be a primitive`);
    }
  }

  // Nothing changed: no new event.
  const count = gladys.fake.sceneEvents.length;
  await hub.refresh();
  assert.equal(gladys.fake.sceneEvents.length, count);

  cloud.devices = [smokeDetector(), waterDetector()];
  await hub.refresh();
  assert.equal(byKey(SCENE_TRIGGERS.ALARM_CLEARED)[0].data.alarm, 'smoke');
  assert.equal(byKey(SCENE_TRIGGERS.CONNECTION_CHANGED)[1].data.status, 'online');
});

test('diffEvents reports every alarm kind, and ignores new detectors', () => {
  const gladys = createFakeGladys();
  const before = new Map([[5003, waterDetector()]]);
  const events = diffEvents(
    gladys,
    before,
    [
      waterDetector({ water_alarm: true, low_temp_alarm: true }),
      smokeDetector({ smoke_alarm: true }),
    ],
    [HOME],
  );
  assert.deepEqual(
    events.map((event) => event.data.alarm),
    ['water', 'freeze'],
  );
});

test('the test switch sends the test command, then falls back to off', async (t) => {
  const { cloud, gladys, ids } = await setup(t);
  const device = { external_id: ids(smokeDetector()).device };
  const feature = { external_id: ids(smokeDetector()).feature(FEATURES.TEST) };
  assert.deepEqual(await gladys.fake.setValue(device, feature, 1), { success: true });
  assert.equal(cloud.calls.at(-1).path, `location/${HOME.id}/device/5001/test`);
  assert.equal(gladys.fake.lastState(feature.external_id), 0);
});

test('the identify switch starts and stops the beep', async (t) => {
  const { cloud, gladys, ids } = await setup(t);
  const device = { external_id: ids(smokeDetector()).device };
  const feature = { external_id: ids(smokeDetector()).feature(FEATURES.IDENTIFY) };
  await gladys.fake.setValue(device, feature, 1);
  assert.equal(cloud.calls.at(-1).path, `location/${HOME.id}/device/5001/identify`);
  assert.equal(gladys.fake.lastState(feature.external_id), 1);
  await gladys.fake.setValue(device, feature, 0);
  assert.equal(cloud.calls.at(-1).path, `location/${HOME.id}/device/5001/identifycancel`);
});

test('a command a detector does not support fails without reaching Kidde', async (t) => {
  const { cloud, gladys, ids } = await setup(t, { devices: [waterDetector()] });
  const before = cloud.calls.length;
  const ack = await gladys.fake.setValue(
    { external_id: ids(waterDetector()).device },
    { external_id: ids(waterDetector()).feature(FEATURES.TEST) },
    1,
  );
  assert.equal(ack.success, false);
  assert.equal(ack.error, TEXTS.unsupportedCommand.en);
  assert.equal(cloud.calls.length, before);
});

test('refused credentials are reported once and never retried in a loop', async (t) => {
  const { cloud, gladys, hub } = await setup(t, { config: { ...CONFIG, password: 'wrong' } });
  assert.deepEqual(gladys.fake.connectionStatus, {
    connected: false,
    message: TEXTS.invalidCredentials,
  });
  const calls = cloud.calls.length;
  await assert.rejects(hub.refresh());
  assert.equal(cloud.calls.length, calls, 'no new login attempt');

  // The user fixes the password: a new session starts.
  await gladys.fake.configUpdated(CONFIG);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('an empty configuration asks for the Kidde account', async (t) => {
  const { cloud, gladys } = await setup(t, { config: {} });
  assert.deepEqual(gladys.fake.connectionStatus, {
    connected: false,
    message: TEXTS.missingCredentials,
  });
  assert.equal(cloud.calls.length, 0);
});

test('a cloud outage marks the detectors unreachable, then recovers', async (t) => {
  const { cloud, gladys, hub } = await setup(t);
  cloud.down = true;
  await assert.rejects(hub.refresh(), /fetch failed/);
  assert.equal(gladys.fake.transports.at(-1).transport, DEVICE_TRANSPORTS.UNREACHABLE);
  assert.deepEqual(gladys.fake.connectionStatus.message, TEXTS.cloudUnreachable);
  cloud.down = false;
  await hub.refresh();
  assert.equal(gladys.fake.transports.at(-1).transport, DEVICE_TRANSPORTS.CLOUD);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
});

test('the refresh loop reads the cloud at the configured interval', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { cloud, hub } = await setup(t);
  const reads = () => cloud.calls.filter((call) => call.path === 'location').length;
  const first = reads();
  hub.start();
  t.mock.timers.tick(CONFIG.poll_frequency * 1000);
  await new Promise((resolve) => setImmediate(resolve));
  await hub.running;
  assert.equal(reads(), first + 1);
  hub.stop();
});

test('a scan request reads the account and publishes the detectors again', async (t) => {
  const { cloud, gladys } = await setup(t);
  cloud.devices = [smokeDetector(), waterDetector()];
  await gladys.fake.scanRequest();
  assert.equal(gladys.fake.discoveredDevices.length, 2);
});

test('the test_connection action counts the detectors', async (t) => {
  const { gladys } = await setup(t, { devices: [smokeDetector(), waterDetector()] });
  const ack = await gladys.fake.action('test_connection');
  assert.equal(ack.success, true);
  assert.match(ack.data.message.en, /2 detector\(s\) found in 1 home/);
  assert.ok(ack.data.message.fr && ack.data.message.de && ack.data.message.es);
});

test('the test_connection action explains refused credentials', async (t) => {
  const { gladys } = await setup(t, { config: { ...CONFIG, password: 'wrong' } });
  const ack = await gladys.fake.action('test_connection');
  assert.deepEqual(ack.data.message, TEXTS.invalidCredentials);
});
