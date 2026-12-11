// -----------------------------------------------------------------------------
// Kidde HomeSafe cloud client.
//
// Kidde detectors have no local API: they report to the Kidde HomeSafe cloud,
// the one the Kidde app uses. This client reproduces the calls of the Python
// library `kidde-homesafe` used by the Home Assistant integration:
//
//   POST /auth/login                                 {email, password} -> cookies
//   GET  /location                                   the user's homes
//   GET  /location/<id>/device                       the detectors of one home
//   POST /location/<id>/device/<id>/<command>        test, hush, identify...
//
// The session lives in cookies. They are kept in /data (the one writable
// volume) so a restart reuses them: every new login may send a notification
// to the Kidde app of the account owner.
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const KIDDE_API_URL = 'https://api.homesafe.kidde.com/api/v4';

// Commands understood by the Kidde cloud (KiddeCommand of the Python library).
export const KIDDE_COMMANDS = {
  TEST: 'test',
  HUSH: 'hush',
  IDENTIFY: 'identify',
  IDENTIFY_CANCEL: 'identifycancel',
};

const REQUEST_TIMEOUT_MS = 15_000;

/** The Kidde cloud refused the e-mail / password, or the session expired. */
export class KiddeAuthError extends Error {
  constructor(message = 'Kidde refused the e-mail or the password') {
    super(message);
    this.name = 'KiddeAuthError';
  }
}

/** Any other answer of the Kidde cloud that is not a success. */
export class KiddeApiError extends Error {
  constructor(status, message) {
    super(message ?? `Kidde cloud answered HTTP ${status}`);
    this.name = 'KiddeApiError';
    this.status = status;
  }
}

const isAuthStatus = (status) => status === 401 || status === 403;

/** `Set-Cookie` headers -> `{ name: value }` (attributes dropped). */
export function parseSetCookies(headers) {
  const lines = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
  const cookies = {};
  for (const line of lines) {
    const pair = line.split(';')[0];
    const index = pair.indexOf('=');
    if (index > 0) {
      cookies[pair.slice(0, index).trim()] = pair.slice(index + 1).trim();
    }
  }
  return cookies;
}

function cookieHeader(cookies) {
  return Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

/**
 * Session store on disk: one file holding the cookies of ONE account,
 * identified by a hash of its e-mail (never the e-mail itself, never the
 * password). `dir` null disables it (tests).
 */
export function createSessionStore(dir) {
  const file = dir ? path.join(dir, 'kidde-session.json') : null;
  const accountOf = (email) => createHash('sha256').update(email.toLowerCase()).digest('hex');
  return {
    async load(email) {
      if (!file) return null;
      try {
        const saved = JSON.parse(await readFile(file, 'utf8'));
        return saved.account === accountOf(email) ? saved.cookies : null;
      } catch {
        return null;
      }
    },
    async save(email, cookies) {
      if (!file) return;
      await mkdir(dir, { recursive: true });
      await writeFile(file, JSON.stringify({ account: accountOf(email), cookies }), {
        mode: 0o600,
      });
    },
  };
}

export class KiddeClient {
  /**
   * @param {object} options
   * @param {string} options.email
   * @param {string} options.password
   * @param {typeof fetch} [options.fetch] injected in the tests
   * @param {ReturnType<typeof createSessionStore>} [options.sessionStore]
   * @param {(message: string, err?: unknown) => void} [options.onWarning]
   */
  constructor({ email, password, fetch: fetchImpl, sessionStore, onWarning } = {}) {
    this.email = email;
    this.password = password;
    this.fetch = fetchImpl ?? globalThis.fetch;
    this.sessionStore = sessionStore ?? createSessionStore(null);
    this.onWarning = onWarning ?? (() => {});
    this.cookies = null;
    this.sessionLoaded = false;
  }

  async send(method, pathname, { body, cookies } = {}) {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookies) headers.Cookie = cookieHeader(cookies);
    return this.fetch(`${KIDDE_API_URL}/${pathname}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }

  /** Log in with the e-mail and the password, and keep the session cookies. */
  async login() {
    const response = await this.send('POST', 'auth/login', {
      body: { email: this.email, password: this.password },
    });
    if (isAuthStatus(response.status)) {
      throw new KiddeAuthError();
    }
    if (!response.ok) {
      throw new KiddeApiError(response.status);
    }
    this.cookies = parseSetCookies(response.headers);
    try {
      await this.sessionStore.save(this.email, this.cookies);
    } catch (err) {
      this.onWarning('Could not keep the Kidde session in /data', err);
    }
    return this.cookies;
  }

  async ensureSession() {
    if (!this.cookies && !this.sessionLoaded) {
      this.sessionLoaded = true;
      this.cookies = await this.sessionStore.load(this.email);
    }
    if (!this.cookies) {
      await this.login();
    }
  }

  /**
   * Authenticated request. An expired session (401/403) logs in again ONCE;
   * a second refusal means the credentials are wrong.
   */
  async request(pathname, method = 'GET') {
    await this.ensureSession();
    let response = await this.send(method, pathname, { cookies: this.cookies });
    if (isAuthStatus(response.status)) {
      await this.login();
      response = await this.send(method, pathname, { cookies: this.cookies });
      if (isAuthStatus(response.status)) {
        throw new KiddeAuthError('Kidde refused the session');
      }
    }
    if (!response.ok) {
      throw new KiddeApiError(response.status);
    }
    if (response.status === 204) {
      return null;
    }
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  /**
   * Every home of the account and every detector in them. Each detector
   * carries its `location_id`, needed to send it a command.
   * @returns {Promise<{ locations: object[], devices: object[] }>}
   */
  async getData() {
    const locations = (await this.request('location')) ?? [];
    const devices = [];
    for (const location of locations) {
      const list = (await this.request(`location/${location.id}/device`)) ?? [];
      for (const device of list) {
        devices.push({ ...device, location_id: device.location_id ?? location.id });
      }
    }
    return { locations, devices };
  }

  /** Send a command (KIDDE_COMMANDS) to one detector. */
  async command(locationId, deviceId, command) {
    if (!Object.values(KIDDE_COMMANDS).includes(command)) {
      throw new Error(`Unknown Kidde command: ${command}`);
    }
    await this.request(`location/${locationId}/device/${deviceId}/${command}`, 'POST');
  }
}
