// -----------------------------------------------------------------------------
// Test fixtures: Kidde detectors as the cloud returns them (keys taken from
// the Home Assistant integration), and an in-memory Kidde cloud served
// through an injected `fetch`. No test touches the network.
// -----------------------------------------------------------------------------

import { KIDDE_API_URL } from '../src/kidde.js';

export const HOME = { id: 101, label: 'Home' };

export function smokeDetector(overrides = {}) {
  return {
    id: 5001,
    label: 'Hallway',
    location_id: HOME.id,
    model: 'wifidetector',
    mb_model: 18,
    serial_number: 'KD-0001',
    fwrev: 112,
    smoke_alarm: false,
    smoke_hushed: false,
    co_alarm: false,
    co_ppm: 0,
    low_battery_alarm: false,
    battery_state: 'Good',
    offline: false,
    life: 400,
    last_seen: '2026-12-11T10:00:00.000Z',
    last_test_time: '2026-12-01T09:00:00.000Z',
    identifying: false,
    temperature: 68,
    flt_eol: false,
    flt_pho: false,
    ...overrides,
  };
}

export function iaqDetector(overrides = {}) {
  return {
    id: 5002,
    label: 'Bedroom',
    location_id: HOME.id,
    model: 'wifiiaqdetector',
    mb_model: 48,
    smoke_alarm: false,
    co_alarm: false,
    battery_state: 'ok',
    offline: false,
    life: 3000,
    identifying: false,
    iaq_temperature: { value: 21.5, Unit: 'C', status: 'Good' },
    humidity: { value: 45, Unit: '%RH', status: 'Good' },
    hpa: { value: 1013, Unit: 'hPa', status: 'Good' },
    tvoc: { value: 120, Unit: 'ppb', status: 'Good' },
    iaq: { value: 35, Unit: '', status: 'Good' },
    co2: { value: 650, Unit: 'ppm', status: 'Good' },
    overall_iaq_status: 'Good',
    ...overrides,
  };
}

export function waterDetector(overrides = {}) {
  return {
    id: 5003,
    label: 'Basement',
    location_id: HOME.id,
    model: 'waterleakdetector',
    water_alarm: false,
    low_temp_alarm: false,
    battery_level: 90,
    low_battery_alarm: false,
    offline: false,
    temperature: 50,
    ...overrides,
  };
}

/**
 * In-memory Kidde cloud. `cloud.devices` can be edited between two reads;
 * `cloud.calls` records every request; `cloud.password` is the right one.
 */
export function createFakeCloud({ devices = [smokeDetector()], locations = [HOME] } = {}) {
  const cloud = {
    devices,
    locations,
    password: 'secret',
    calls: [],
    logins: 0,
    expireSession: false,
    down: false,
  };
  const json = (body, status = 200, headers = []) =>
    new Response(body === null ? null : JSON.stringify(body), { status, headers });

  cloud.fetch = async (url, init = {}) => {
    const path = url.slice(KIDDE_API_URL.length + 1);
    const method = init.method ?? 'GET';
    cloud.calls.push({ method, path, cookie: init.headers?.Cookie ?? null });
    if (cloud.down) throw new TypeError('fetch failed');
    if (path === 'auth/login') {
      const body = JSON.parse(init.body);
      if (body.password !== cloud.password) return json({ message: 'forbidden' }, 403);
      cloud.logins += 1;
      cloud.expireSession = false;
      return json({}, 200, [
        ['set-cookie', `access_token=token-${cloud.logins}; Path=/; HttpOnly`],
        ['set-cookie', 'id_token=id; Path=/'],
      ]);
    }
    if (!init.headers?.Cookie?.includes('access_token=') || cloud.expireSession) {
      return json({ message: 'forbidden' }, 403);
    }
    if (path === 'location') return json(cloud.locations);
    const devicesMatch = path.match(/^location\/(\d+)\/device$/);
    if (devicesMatch) {
      const locationId = Number(devicesMatch[1]);
      return json(cloud.devices.filter((device) => device.location_id === locationId));
    }
    if (/^location\/\d+\/device\/\d+\/[a-z]+$/.test(path) && method === 'POST') {
      return json(null, 204);
    }
    return json({ message: 'not found' }, 404);
  };
  return cloud;
}

export const CONFIG = { email: 'me@example.com', password: 'secret', poll_frequency: 30 };

export const BASE_URL = KIDDE_API_URL;
