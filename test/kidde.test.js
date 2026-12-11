import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  KIDDE_COMMANDS,
  KiddeApiError,
  KiddeAuthError,
  KiddeClient,
  createSessionStore,
  parseSetCookies,
} from '../src/kidde.js';
import { HOME, createFakeCloud, iaqDetector, smokeDetector } from './fixtures.js';

const clientFor = (cloud, options = {}) =>
  new KiddeClient({ email: 'me@example.com', password: 'secret', fetch: cloud.fetch, ...options });

test('parseSetCookies keeps the name and value of every cookie', () => {
  const headers = new Headers([
    ['set-cookie', 'a=1; Path=/; HttpOnly'],
    ['set-cookie', 'b=x=y; Secure'],
  ]);
  assert.deepEqual(parseSetCookies(headers), { a: '1', b: 'x=y' });
});

test('getData logs in, then reads every home and its detectors', async () => {
  const cloud = createFakeCloud({ devices: [smokeDetector(), iaqDetector()] });
  const client = clientFor(cloud);
  const data = await client.getData();
  assert.equal(cloud.logins, 1);
  assert.deepEqual(
    cloud.calls.map((call) => call.path),
    ['auth/login', 'location', `location/${HOME.id}/device`],
  );
  assert.equal(data.locations.length, 1);
  assert.equal(data.devices.length, 2);
  assert.ok(data.devices.every((device) => device.location_id === HOME.id));
  assert.match(cloud.calls[1].cookie, /access_token=token-1/);
});

test('a detector without location_id inherits the id of its home', async () => {
  const cloud = createFakeCloud();
  const fetch = async (url, init) => {
    if (url.endsWith(`location/${HOME.id}/device`)) {
      return new Response(JSON.stringify([{ id: 9, label: 'Attic' }]), { status: 200 });
    }
    return cloud.fetch(url, init);
  };
  const data = await clientFor(cloud, { fetch }).getData();
  assert.equal(data.devices[0].location_id, HOME.id);
});

test('an expired session logs in again once, transparently', async () => {
  const cloud = createFakeCloud();
  const client = clientFor(cloud);
  await client.getData();
  cloud.expireSession = true;
  const data = await client.getData();
  assert.equal(data.devices.length, 1);
  assert.equal(cloud.logins, 2);
});

test('a wrong password is a KiddeAuthError', async () => {
  const cloud = createFakeCloud();
  const client = clientFor(cloud, { password: 'wrong' });
  await assert.rejects(client.getData(), KiddeAuthError);
});

test('an HTTP error of the cloud is a KiddeApiError carrying the status', async () => {
  const cloud = createFakeCloud();
  const fetch = async (url, init) =>
    url.endsWith('/location') ? new Response('oops', { status: 500 }) : cloud.fetch(url, init);
  await assert.rejects(clientFor(cloud, { fetch }).getData(), (err) => {
    assert.ok(err instanceof KiddeApiError);
    assert.equal(err.status, 500);
    return true;
  });
});

test('command posts to the detector of its home', async () => {
  const cloud = createFakeCloud();
  await clientFor(cloud).command(HOME.id, 5001, KIDDE_COMMANDS.TEST);
  assert.deepEqual(cloud.calls.at(-1), {
    method: 'POST',
    path: `location/${HOME.id}/device/5001/test`,
    cookie: 'access_token=token-1; id_token=id',
  });
});

test('command refuses an unknown command before any request', async () => {
  const cloud = createFakeCloud();
  await assert.rejects(clientFor(cloud).command(HOME.id, 5001, 'explode'), /Unknown Kidde command/);
  assert.equal(cloud.calls.length, 0);
});

test('the session is kept on disk and reused after a restart, per account', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'kidde-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cloud = createFakeCloud();
  const store = createSessionStore(dir);

  await clientFor(cloud, { sessionStore: store }).getData();
  const saved = await readFile(path.join(dir, 'kidde-session.json'), 'utf8');
  assert.ok(!saved.includes('me@example.com'), 'the e-mail is never written');
  assert.ok(!saved.includes('secret'), 'the password is never written');

  await clientFor(cloud, { sessionStore: store }).getData();
  assert.equal(cloud.logins, 1, 'the restarted client reused the session');

  const other = new KiddeClient({
    email: 'other@example.com',
    password: 'secret',
    fetch: cloud.fetch,
    sessionStore: store,
  });
  await other.getData();
  assert.equal(cloud.logins, 2, 'another account logs in');
});

test('a session that cannot be written does not break the login', async () => {
  const cloud = createFakeCloud();
  const warnings = [];
  const client = clientFor(cloud, {
    sessionStore: {
      load: async () => null,
      save: async () => {
        throw new Error('read-only');
      },
    },
    onWarning: (message) => warnings.push(message),
  });
  await client.getData();
  assert.equal(warnings.length, 1);
});
