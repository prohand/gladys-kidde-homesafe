// -----------------------------------------------------------------------------
// SDK wiring: every handler is registered here, before `connect()`. Kept out
// of index.js so the tests drive it with the SDK's fake Gladys.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { ACTIONS } from './actions.js';
import { commandFor, FEATURES } from './devices/detector.js';
import { KiddeHub } from './hub.js';
import { LocalizedError } from './i18n.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS } from './widgets.js';

const logger = createLogger({ name: 'app' });

/** A multi-language error becomes a message shown under the action button. */
const asMessage =
  (handler) =>
  async (...args) => {
    try {
      return await handler(...args);
    } catch (err) {
      if (err instanceof LocalizedError) return err.text;
      throw err;
    }
  };

/**
 * Register every handler on `gladys` and return the hub.
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ createClient?: Function }} [options] injected in the tests
 */
export function registerHandlers(gladys, options = {}) {
  const hub = new KiddeHub(gladys, options);

  // Discovery: read the account now and publish every detector.
  gladys.onScanRequest(async () => {
    await hub.refresh({ publishDevices: true });
  });

  // A switch of a detector: test, hush or identify.
  gladys.onSetValue(async (device, feature, value) => {
    const featureKey = feature.external_id.slice(device.external_id.length + 1);
    const command = commandFor(featureKey, value);
    if (command) {
      // A LocalizedError carries its English text as `message`: the SDK
      // acks the failure with it.
      await hub.sendCommand(device.external_id, command);
    }
    // Test and hush are momentary: the switch falls back to off.
    if (featureKey === FEATURES.TEST || featureKey === FEATURES.HUSH) {
      await gladys.publishState(feature.external_id, 0);
    }
  });

  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(
      key,
      asMessage(() => handler(hub, { config: gladys.config })),
    );
  }

  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(hub, { fields }));
  }

  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, () => widget.get(hub));
    gladys.onWidgetAction(
      key,
      asMessage((actionKey) => widget.action(hub, { actionKey })),
    );
  }

  gladys.onConfigUpdated(async (config) => {
    logger.info('Configuration updated');
    hub.configure(normalizeConfig(config));
    await hub.refresh({ publishDevices: true }).catch((err) => {
      logger.warn(`Refresh after the configuration update failed: ${err.message}`);
    });
    hub.start();
  });

  // Nobody awaits this listener: an error escaping it would stop the container.
  // When Gladys refuses the read, the SDK still holds the configuration it read
  // just before emitting 'connected'.
  const onConnected = async () => {
    hub.configure(normalizeConfig(await gladys.getConfig().catch(() => gladys.config)));
    // The nudges and badges sent while disconnected were lost: send again.
    hub.signatures.transports = null;
    hub.signatures.widget = null;
    await hub.refresh({ publishDevices: true }).catch((err) => {
      logger.warn(`First reading of the Kidde account failed: ${err.message}`);
    });
    hub.start();
  };
  gladys.on('connected', () =>
    onConnected().catch((err) => logger.error(`Start failed: ${err.message}`)),
  );

  gladys.on('disconnected', () => hub.stop());

  return hub;
}
