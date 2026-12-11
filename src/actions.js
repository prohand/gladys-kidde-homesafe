// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen (manifest
// `actions`), registered by src/app.js with `gladys.onAction(key, ...)`. The
// resolved multi-language message is shown under the button.
// -----------------------------------------------------------------------------

import { normalizeConfig } from './config.js';

export const ACTIONS = {
  // Log in with the credentials of the form and count the detectors.
  async test_connection(hub, { config }) {
    return hub.testConnection(normalizeConfig(config));
  },
};
