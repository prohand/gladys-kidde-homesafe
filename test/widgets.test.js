import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../src/app.js';
import { KiddeClient } from '../src/kidde.js';
import { OVERVIEW_WIDGET, WIDGET_ACTIONS, buildOverviewContent } from '../src/widgets.js';
import { CONFIG, HOME, createFakeCloud, smokeDetector, waterDetector } from './fixtures.js';

async function setup(t, devices, config = CONFIG) {
  const cloud = createFakeCloud({ devices });
  const gladys = createFakeGladys({ config });
  const hub = registerHandlers(gladys, {
    createClient: (cfg) =>
      new KiddeClient({ email: cfg.email, password: cfg.password, fetch: cloud.fetch }),
  });
  await gladys.connect();
  t.after(() => gladys.disconnect());
  return { cloud, gladys, hub };
}

const contentOf = async (gladys, language = 'en') => {
  const ack = await gladys.fake.widgetGet(OVERVIEW_WIDGET, { language });
  assert.equal(ack.success, true);
  return ack.data.content;
};

test('the overview is rendered exactly as sent, all clear', async (t) => {
  const { gladys } = await setup(t, [smokeDetector(), waterDetector()]);
  const content = await contentOf(gladys);
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((component) => component.type === 'status');
  assert.deepEqual(
    status.items.map((item) => item.color),
    [WIDGET_COLORS.SUCCESS, WIDGET_COLORS.SUCCESS],
  );
  assert.ok(!content.components.some((c) => c.action?.key === WIDGET_ACTIONS.HUSH));
});

test('an alarm comes first, in red, with a hush button', async (t) => {
  const { gladys } = await setup(t, [
    waterDetector({ low_battery_alarm: true }),
    smokeDetector({ smoke_alarm: true }),
    smokeDetector({ id: 5010, label: 'Garage', offline: true }),
  ]);
  const content = await contentOf(gladys);
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((component) => component.type === 'status');
  assert.equal(status.items[0].label, 'Hallway');
  assert.equal(status.items[0].color, WIDGET_COLORS.DANGER);
  assert.equal(status.items[0].value.fr, 'Fumée !');
  assert.ok(status.items.some((item) => item.color === WIDGET_COLORS.WARNING));
  assert.ok(status.items.some((item) => item.color === WIDGET_COLORS.NEUTRAL));
  const hush = content.components.find((c) => c.action?.key === WIDGET_ACTIONS.HUSH);
  assert.equal(hush.action.confirm, true);
  assert.equal(content.ttl_seconds, 15);
});

test('the hush button hushes the sounding detectors', async (t) => {
  const { cloud, gladys } = await setup(t, [smokeDetector({ smoke_alarm: true })]);
  const ack = await gladys.fake.widgetAction(OVERVIEW_WIDGET, WIDGET_ACTIONS.HUSH);
  assert.equal(ack.success, true);
  assert.equal(ack.data.message.en, '1 detector(s) hushed');
  assert.equal(cloud.calls.at(-1).path, `location/${HOME.id}/device/5001/hush`);
});

test('the refresh button reads the cloud again', async (t) => {
  const { cloud, gladys } = await setup(t, [smokeDetector()]);
  const before = cloud.calls.length;
  const ack = await gladys.fake.widgetAction(OVERVIEW_WIDGET, WIDGET_ACTIONS.REFRESH);
  assert.equal(ack.success, true);
  assert.ok(cloud.calls.length > before);
});

test('a change of a detector nudges the open dashboards', async (t) => {
  const { cloud, gladys, hub } = await setup(t, [smokeDetector()]);
  const nudges = gladys.fake.widgetRefreshes.length;
  await hub.refresh();
  assert.equal(gladys.fake.widgetRefreshes.length, nudges, 'nothing changed, no nudge');
  cloud.devices = [smokeDetector({ co_alarm: true })];
  await hub.refresh();
  assert.equal(gladys.fake.widgetRefreshes.at(-1), OVERVIEW_WIDGET);
});

test('without an account or a detector, the widget says what to do', async (t) => {
  const { gladys } = await setup(t, [smokeDetector()], {});
  const content = await contentOf(gladys);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components.length, 1);

  const empty = buildOverviewContent({ detector_count: 0, items: [] });
  assert.deepEqual(validateWidgetContent(empty), []);
  assert.equal(empty.components[0].type, 'text');
});

test('more than 10 detectors stay within the status budget', () => {
  const items = Array.from({ length: 14 }, (_, i) => ({
    name: `Detector ${i}`,
    alarms: [],
    faults: [],
    offline: false,
  }));
  const content = buildOverviewContent({
    items,
    detector_count: 14,
    alarm_count: 0,
    low_battery_count: 0,
    offline_count: 0,
  });
  assert.deepEqual(validateWidgetContent(content), []);
});

test('an unknown widget action fails', async (t) => {
  const { gladys } = await setup(t, [smokeDetector()]);
  const ack = await gladys.fake.widgetAction(OVERVIEW_WIDGET, 'explode');
  assert.equal(ack.success, false);
});
