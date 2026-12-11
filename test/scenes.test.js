import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../src/app.js';
import { KiddeClient } from '../src/kidde.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { CONFIG, HOME, createFakeCloud, smokeDetector, waterDetector } from './fixtures.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

async function setup(t, devices = [smokeDetector(), waterDetector()]) {
  const cloud = createFakeCloud({ devices });
  const gladys = createFakeGladys({ config: CONFIG });
  registerHandlers(gladys, {
    createClient: (cfg) =>
      new KiddeClient({ email: cfg.email, password: cfg.password, fetch: cloud.fetch }),
  });
  await gladys.connect();
  t.after(() => gladys.disconnect());
  const deviceId = (data) => gladys.externalIds('detector', String(data.id)).device;
  return { cloud, gladys, deviceId };
}

const posts = (cloud) =>
  cloud.calls.filter((call) => call.method === 'POST' && call.path !== 'auth/login');

test('test_detector starts the self-test of the chosen detector', async (t) => {
  const { cloud, gladys, deviceId } = await setup(t);
  const ack = await gladys.fake.sceneAction('test_detector', { device: deviceId(smokeDetector()) });
  assert.deepEqual(ack, { success: true, data: { outputs: { sent: true } } });
  assert.deepEqual(
    posts(cloud).map((call) => call.path),
    [`location/${HOME.id}/device/5001/test`],
  );
});

test('test_detector fails on a detector without a siren test', async (t) => {
  const { cloud, gladys, deviceId } = await setup(t);
  const ack = await gladys.fake.sceneAction('test_detector', { device: deviceId(waterDetector()) });
  assert.equal(ack.success, false);
  assert.equal(posts(cloud).length, 0);
});

test('test_detector fails on a detector unknown to the account', async (t) => {
  const { gladys } = await setup(t);
  const ack = await gladys.fake.sceneAction('test_detector', {
    device: gladys.externalIds('detector', '999').device,
  });
  assert.equal(ack.success, false);
  assert.match(ack.error, /unknown/);
});

test('hush_alarm without a detector hushes every detector sounding a smoke alarm', async (t) => {
  const { cloud, gladys } = await setup(t, [
    smokeDetector({ smoke_alarm: true }),
    smokeDetector({ id: 5009, label: 'Kitchen' }),
    waterDetector({ water_alarm: true }),
  ]);
  const ack = await gladys.fake.sceneAction('hush_alarm', {});
  assert.deepEqual(ack.data.outputs, { hushed_count: 1 });
  assert.deepEqual(
    posts(cloud).map((call) => call.path),
    [`location/${HOME.id}/device/5001/hush`],
  );
});

test('hush_alarm with a detector hushes that one', async (t) => {
  const { cloud, gladys, deviceId } = await setup(t);
  const ack = await gladys.fake.sceneAction('hush_alarm', { device: deviceId(smokeDetector()) });
  assert.deepEqual(ack.data.outputs, { hushed_count: 1 });
  assert.equal(posts(cloud).at(-1).path, `location/${HOME.id}/device/5001/hush`);
});

test('identify_detector starts, or stops, the beep', async (t) => {
  const { cloud, gladys, deviceId } = await setup(t);
  const device = deviceId(smokeDetector());
  await gladys.fake.sceneAction('identify_detector', { device, mode: 'start' });
  await gladys.fake.sceneAction('identify_detector', { device, mode: 'stop' });
  assert.deepEqual(
    posts(cloud).map((call) => call.path.split('/').at(-1)),
    ['identify', 'identifycancel'],
  );
});

test('refresh_detectors returns the counters of the account', async (t) => {
  const { gladys } = await setup(t, [
    smokeDetector({ co_alarm: true }),
    waterDetector({ offline: true, low_battery_alarm: true }),
  ]);
  const ack = await gladys.fake.sceneAction('refresh_detectors', {});
  assert.deepEqual(ack.data.outputs, {
    detector_count: 2,
    alarm_count: 1,
    offline_count: 1,
    low_battery_count: 1,
  });
});

test('the outputs of every scene action are declared in the manifest', async (t) => {
  const { gladys, deviceId } = await setup(t);
  const fields = {
    test_detector: { device: deviceId(smokeDetector()) },
    hush_alarm: {},
    identify_detector: { device: deviceId(smokeDetector()), mode: 'start' },
    refresh_detectors: {},
  };
  for (const key of Object.keys(SCENE_ACTIONS)) {
    const ack = await gladys.fake.sceneAction(key, fields[key]);
    assert.equal(ack.success, true, key);
    const declared = keysOf(manifest.scene_actions.find((entry) => entry.key === key).outputs);
    for (const [output, value] of Object.entries(ack.data.outputs)) {
      assert.ok(declared.includes(output), `${key}: output ${output} is not declared`);
      assert.ok(typeof value !== 'object', `${key}: output ${output} must be a scalar`);
    }
  }
});
