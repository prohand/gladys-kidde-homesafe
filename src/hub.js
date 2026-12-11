// -----------------------------------------------------------------------------
// The Kidde hub: everything between the Kidde cloud and Gladys.
//
//   - reads every detector of the account on its own timer (one cloud call
//     per home, whatever the number of detectors: Gladys polls per device);
//   - publishes the discovered devices, the changed states and the
//     transport badge (cloud, or unreachable when a detector is offline);
//   - compares each reading with the previous one and fires the scene
//     triggers on the transitions (alarm started/cleared, fault, connection,
//     test done);
//   - sends the commands (test, hush, identify).
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { hasCredentials } from './config.js';
import {
  activeAlarms,
  activeFaults,
  detectorIds,
  detectorName,
  FEATURES,
  isOffline,
  readNumber,
  supportsIdentify,
  supportsTest,
} from './devices/detector.js';
import { buildAllStates, buildDiscoveredDevices } from './devices/index.js';
import { KIDDE_COMMANDS, KiddeAuthError, KiddeClient, createSessionStore } from './kidde.js';
import { LocalizedError, TEXTS, connectionOk } from './i18n.js';

const logger = createLogger({ name: 'kidde' });

export const SCENE_TRIGGERS = {
  ALARM_STARTED: 'alarm_started',
  ALARM_CLEARED: 'alarm_cleared',
  FAULT_DETECTED: 'fault_detected',
  CONNECTION_CHANGED: 'connection_changed',
  TEST_COMPLETED: 'test_completed',
};

// A stable value is re-sent every 30 minutes, so it stays recently dated.
const STATE_HEARTBEAT_MS = 30 * 60 * 1000;

const DATA_DIR = process.env.DATA_DIR ?? '/data';

/** Name of a Kidde home (location). */
function locationName(location) {
  return String(location?.label ?? location?.name ?? '');
}

/** A test time later than the previous one (a reverted value is no new test). */
function isNewerTest(now, before) {
  if (!now || now === before) return false;
  if (!before) return true;
  const [nowMs, beforeMs] = [Date.parse(now), Date.parse(before)];
  return Number.isNaN(nowMs) || Number.isNaN(beforeMs) ? true : nowMs > beforeMs;
}

/**
 * Scene events between two readings of the account (pure). A detector seen
 * for the first time fires nothing: its alarms are already in its states.
 */
export function diffEvents(gladys, previous, current, locations = []) {
  const events = [];
  const homes = new Map(locations.map((location) => [location.id, locationName(location)]));
  for (const data of current) {
    const before = previous.get(data.id);
    if (!before) continue;
    const base = {
      device: detectorIds(gladys, data).device,
      device_name: detectorName(data),
      location: homes.get(data.location_id) ?? '',
    };
    const alarmsBefore = activeAlarms(before);
    const alarmsNow = activeAlarms(data);
    const coLevel = readNumber(data.co_ppm ?? data.co_level);
    for (const alarm of alarmsNow.filter((a) => !alarmsBefore.includes(a))) {
      events.push({
        key: SCENE_TRIGGERS.ALARM_STARTED,
        data: { ...base, alarm, co_level: coLevel },
      });
    }
    for (const alarm of alarmsBefore.filter((a) => !alarmsNow.includes(a))) {
      events.push({ key: SCENE_TRIGGERS.ALARM_CLEARED, data: { ...base, alarm } });
    }
    const faultsBefore = activeFaults(before);
    for (const fault of activeFaults(data).filter((f) => !faultsBefore.includes(f))) {
      events.push({ key: SCENE_TRIGGERS.FAULT_DETECTED, data: { ...base, fault } });
    }
    if (isOffline(before) !== isOffline(data)) {
      events.push({
        key: SCENE_TRIGGERS.CONNECTION_CHANGED,
        data: { ...base, status: isOffline(data) ? 'offline' : 'online' },
      });
    }
    if (isNewerTest(data.last_test_time, before.last_test_time)) {
      events.push({
        key: SCENE_TRIGGERS.TEST_COMPLETED,
        data: { ...base, test_time: String(data.last_test_time) },
      });
    }
  }
  return events;
}

export class KiddeHub {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {object} [options]
   * @param {(config: object) => KiddeClient} [options.createClient] injected in the tests
   */
  constructor(gladys, { createClient } = {}) {
    this.gladys = gladys;
    this.createClient =
      createClient ??
      ((config) =>
        new KiddeClient({
          email: config.email,
          password: config.password,
          sessionStore: createSessionStore(DATA_DIR),
          onWarning: (message, err) => logger.warn(message, err?.message ?? ''),
        }));
    this.config = null;
    this.client = null;
    this.authFailed = false;
    this.locations = [];
    this.devices = [];
    this.previous = null;
    this.lastRefresh = null;
    this.signatures = { discovered: null, transports: null, widget: null, status: null };
    this.timer = null;
    this.running = null;
  }

  /** Apply a (new) configuration. Changed credentials start a new session. */
  configure(config) {
    const credentialsChanged =
      !this.config ||
      this.config.email !== config.email ||
      this.config.password !== config.password;
    this.config = config;
    if (credentialsChanged) {
      this.client = null;
      this.authFailed = false;
      this.previous = null;
      this.signatures.discovered = null;
    }
  }

  get configured() {
    return Boolean(this.config) && hasCredentials(this.config);
  }

  getClient() {
    if (!this.client) {
      this.client = this.createClient(this.config);
    }
    return this.client;
  }

  /** Report the link with the Kidde cloud in the Configuration screen, on change only. */
  async setStatus(connected, message) {
    const signature = JSON.stringify([connected, message?.en ?? null]);
    if (signature === this.signatures.status) return;
    this.signatures.status = signature;
    await this.gladys.setConnectionStatus(connected, message);
  }

  /**
   * Read the account and publish everything. Concurrent calls share the same
   * reading. `publishDevices` forces the discovery publication (scan request,
   * reconnection).
   */
  refresh({ publishDevices = false } = {}) {
    if (!this.running) {
      this.running = this.doRefresh({ publishDevices }).finally(() => {
        this.running = null;
      });
    }
    return this.running;
  }

  async doRefresh({ publishDevices }) {
    if (!this.configured) {
      await this.setStatus(false, TEXTS.missingCredentials);
      return null;
    }
    if (this.authFailed) {
      // Never retry refused credentials in a loop: Kidde could lock the
      // account. A new configuration clears the flag.
      throw new LocalizedError(TEXTS.invalidCredentials);
    }
    let data;
    try {
      data = await this.getClient().getData();
    } catch (err) {
      await this.handleCloudError(err);
      throw err;
    }
    this.locations = data.locations;
    this.devices = data.devices;
    this.lastRefresh = new Date();

    const discovered = buildDiscoveredDevices(this.gladys, this.devices);
    const discoveredSignature = JSON.stringify(discovered);
    if (publishDevices || discoveredSignature !== this.signatures.discovered) {
      await this.gladys.publishDiscoveredDevices(discovered);
      this.signatures.discovered = discoveredSignature;
    }

    await this.gladys.publishChangedStates(buildAllStates(this.gladys, this.devices), {
      heartbeat: STATE_HEARTBEAT_MS,
    });
    await this.publishTransports();

    if (this.previous) {
      for (const event of diffEvents(this.gladys, this.previous, this.devices, this.locations)) {
        logger.info(`Scene event ${event.key} for ${event.data.device_name}`);
        await this.gladys.publishSceneEvent(event.key, event.data);
      }
    }
    this.previous = new Map(this.devices.map((device) => [device.id, device]));

    await this.setStatus(true);
    this.nudgeWidget();
    return data;
  }

  async handleCloudError(err) {
    if (err instanceof KiddeAuthError) {
      this.authFailed = true;
      logger.error('Kidde refused the credentials: fix them in the configuration');
      await this.setStatus(false, TEXTS.invalidCredentials);
      return;
    }
    logger.warn(`Kidde cloud unreachable: ${err.message}`);
    await this.setStatus(false, TEXTS.cloudUnreachable);
    await this.publishTransports({ unreachable: true });
  }

  /** Transport badge: cloud, or unreachable when the detector (or the cloud) is out. */
  async publishTransports({ unreachable = false } = {}) {
    const entries = this.devices.map((data) => ({
      external_id: detectorIds(this.gladys, data).device,
      transport:
        unreachable || isOffline(data) ? DEVICE_TRANSPORTS.UNREACHABLE : DEVICE_TRANSPORTS.CLOUD,
    }));
    const signature = JSON.stringify(entries);
    if (entries.length === 0 || signature === this.signatures.transports) return;
    await this.gladys.publishTransports(entries);
    this.signatures.transports = signature;
  }

  /** Ask open dashboards to re-pull the widget when what it shows changed. */
  nudgeWidget() {
    const signature = JSON.stringify(this.summary().items);
    if (signature === this.signatures.widget) return;
    this.signatures.widget = signature;
    this.gladys.requestWidgetRefresh('detectors_overview');
  }

  /** Start the refresh loop, at the interval of the configuration. */
  start() {
    this.stop();
    const loop = async () => {
      try {
        await this.refresh();
      } catch (err) {
        logger.debug(`Refresh failed: ${err.message}`);
      }
      this.timer = setTimeout(loop, (this.config?.poll_frequency ?? 30) * 1000);
    };
    this.timer = setTimeout(loop, (this.config?.poll_frequency ?? 30) * 1000);
  }

  stop() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /** Kidde data of a detector, from its Gladys external_id. */
  findDetector(externalId) {
    return this.devices.find((data) => detectorIds(this.gladys, data).device === externalId);
  }

  /** Same, reading the account first when the detector is not known yet. */
  async getDetector(externalId) {
    let data = this.findDetector(externalId);
    if (!data) {
      await this.refresh();
      data = this.findDetector(externalId);
    }
    if (!data) {
      throw new LocalizedError(TEXTS.unknownDetector);
    }
    return data;
  }

  /** Send a command (KIDDE_COMMANDS) to the detector `externalId`. */
  async sendCommand(externalId, command) {
    if (!this.configured) {
      throw new LocalizedError(TEXTS.missingCredentials);
    }
    const data = await this.getDetector(externalId);
    const isIdentify =
      command === KIDDE_COMMANDS.IDENTIFY || command === KIDDE_COMMANDS.IDENTIFY_CANCEL;
    if (isIdentify ? !supportsIdentify(data) : !supportsTest(data)) {
      throw new LocalizedError(TEXTS.unsupportedCommand);
    }
    logger.info(`Command ${command} -> ${detectorName(data)}`);
    await this.getClient().command(data.location_id, data.id, command);
    if (isIdentify) {
      const state = command === KIDDE_COMMANDS.IDENTIFY ? 1 : 0;
      await this.gladys.publishState(
        detectorIds(this.gladys, data).feature(FEATURES.IDENTIFY),
        state,
      );
    }
    return data;
  }

  /** Hush every detector currently sounding a smoke alarm. Resolves the count. */
  async hushAlarms() {
    const sounding = this.devices.filter(
      (data) => activeAlarms(data).includes('smoke') && supportsTest(data),
    );
    for (const data of sounding) {
      await this.sendCommand(detectorIds(this.gladys, data).device, KIDDE_COMMANDS.HUSH);
    }
    return sounding.length;
  }

  /**
   * Connection test of the Configuration screen: a fresh login with the
   * given credentials, then a reading of the account.
   */
  async testConnection(config) {
    if (!hasCredentials(config)) {
      throw new LocalizedError(TEXTS.missingCredentials);
    }
    const client = this.createClient(config);
    try {
      await client.login();
      const data = await client.getData();
      return connectionOk(data.devices.length, data.locations.length);
    } catch (err) {
      if (err instanceof KiddeAuthError) {
        throw new LocalizedError(TEXTS.invalidCredentials);
      }
      throw err;
    }
  }

  /** What the widget and the `refresh_detectors` scene action show. */
  summary() {
    const homes = new Map(this.locations.map((location) => [location.id, locationName(location)]));
    const items = this.devices.map((data) => ({
      external_id: detectorIds(this.gladys, data).device,
      name: detectorName(data),
      location: homes.get(data.location_id) ?? '',
      alarms: activeAlarms(data),
      faults: activeFaults(data),
      offline: isOffline(data),
    }));
    return {
      items,
      detector_count: items.length,
      alarm_count: items.filter((item) => item.alarms.length > 0).length,
      offline_count: items.filter((item) => item.offline).length,
      low_battery_count: items.filter((item) => item.faults.includes('low_battery')).length,
      fault_count: items.filter((item) => item.faults.length > 0).length,
      last_refresh: this.lastRefresh,
    };
  }
}
