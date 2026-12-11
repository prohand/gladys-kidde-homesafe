// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), registered by index.js with
// `gladys.onSceneAction(key, ...)`.
//
// `fields` arrive RESOLVED by the core (variables substituted, defaults
// applied); a `"source": "devices"` field is the chosen device external_id.
// Each handler resolves the declared `outputs` (scalars). Throwing fails this
// action only, the scene continues.
//
// The scene TRIGGERS are fired by the hub on the transitions it sees in the
// Kidde data (src/hub.js), never as a consequence of these actions.
// -----------------------------------------------------------------------------

import { KIDDE_COMMANDS } from './kidde.js';

export const SCENE_ACTIONS = {
  // Start the self-test of a smoke detector: its siren sounds briefly.
  async test_detector(hub, { fields }) {
    await hub.sendCommand(fields.device, KIDDE_COMMANDS.TEST);
    return { sent: true };
  },

  // Hush one detector, or every detector sounding a smoke alarm when no
  // detector is chosen.
  async hush_alarm(hub, { fields }) {
    if (fields.device) {
      await hub.sendCommand(fields.device, KIDDE_COMMANDS.HUSH);
      return { hushed_count: 1 };
    }
    await hub.refresh();
    return { hushed_count: await hub.hushAlarms() };
  },

  // Make a detector beep so it can be found, or stop it.
  async identify_detector(hub, { fields }) {
    const command =
      fields.mode === 'stop' ? KIDDE_COMMANDS.IDENTIFY_CANCEL : KIDDE_COMMANDS.IDENTIFY;
    await hub.sendCommand(fields.device, command);
    return { sent: true };
  },

  // Read the Kidde cloud now, and give the counts to the following actions.
  async refresh_detectors(hub) {
    await hub.refresh();
    const summary = hub.summary();
    return {
      detector_count: summary.detector_count,
      alarm_count: summary.alarm_count,
      offline_count: summary.offline_count,
      low_battery_count: summary.low_battery_count,
    };
  },
};
