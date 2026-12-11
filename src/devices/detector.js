// -----------------------------------------------------------------------------
// Device type: KIDDE DETECTOR
//
// One Gladys device per detector of the Kidde account: smoke, smoke + CO, CO,
// smoke + indoor air quality, water leak + freeze. The features follow what
// the detector reports — the same rule as the Home Assistant integration: a
// feature exists only when its key is present in the detector data.
//
// Everything here is pure: it maps the JSON of the Kidde cloud to the Gladys
// discovery payload, to states, and to the alarm / fault / connection
// conditions the scene triggers and the widget read.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { KIDDE_COMMANDS } from '../kidde.js';

// Type of the external ids: `ext:<selector>:detector:<Kidde device id>`.
export const DEVICE_TYPE = 'detector';

// Feature keys. They end up in the feature external ids: forever.
export const FEATURES = {
  SMOKE: 'smoke',
  SMOKE_HUSHED: 'smoke-hushed',
  CO: 'co',
  CO_LEVEL: 'co-level',
  WATER: 'water',
  BATTERY_LOW: 'battery-low',
  BATTERY: 'battery',
  TEMPERATURE: 'temperature',
  HUMIDITY: 'humidity',
  PRESSURE: 'pressure',
  CO2: 'co2',
  VOC: 'voc',
  AIR_QUALITY: 'air-quality',
  LIFE: 'life',
  TEST: 'test',
  HUSH: 'hush',
  IDENTIFY: 'identify',
};

// Models that accept the test and hush commands (smoke detectors). The Home
// Assistant integration offers them to these models only.
const SMOKE_MODELS = new Set(['wifiiaqdetector', 'wifidetector', 'EssWFAC']);
// Models that never accept them (no siren test from the cloud).
const NO_TEST_MODELS = new Set(['waterleakdetector', 'cowifidetector']);
// Kidde DETECT series (main board models 46 and 48): `life` counts days,
// older models count weeks.
const LIFE_IN_DAYS_MB_MODELS = new Set([46, 48]);

const MODEL_NAMES = {
  wifiiaqdetector: 'Smoke detector with indoor air quality',
  wifidetector: 'Smoke detector',
  cowifidetector: 'Carbon monoxide detector',
  waterleakdetector: 'Water leak + freeze detector',
};

const has = (data, key) => data != null && Object.hasOwn(data, key);
const flag = (value) => (value === true || value === 1 || value === 'true' ? 1 : 0);

/**
 * Numeric value of a Kidde reading: either a plain number, or a measurement
 * object `{ value, Unit, status }` (indoor air quality models).
 */
export function readNumber(raw) {
  const value = raw !== null && typeof raw === 'object' ? raw.value : raw;
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

const unitOf = (raw) =>
  raw !== null && typeof raw === 'object' && typeof raw.Unit === 'string'
    ? raw.Unit.toUpperCase()
    : null;

const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;
const fahrenheitToCelsius = (value) => ((value - 32) * 5) / 9;

/** Temperature in °C: the IAQ reading carries its unit, `temperature` is in °F. */
export function readTemperature(data) {
  if (has(data, 'iaq_temperature')) {
    const value = readNumber(data.iaq_temperature);
    if (value === null) return null;
    return round(unitOf(data.iaq_temperature) === 'F' ? fahrenheitToCelsius(value) : value);
  }
  const value = readNumber(data.temperature);
  return value === null ? null : round(fahrenheitToCelsius(value));
}

/** Total VOC in ppb (the cloud may send ppm). */
function readVoc(raw) {
  const value = readNumber(raw);
  if (value === null) return null;
  return unitOf(raw) === 'PPM' ? round(value * 1000) : value;
}

/** Days before the detector must be replaced. */
export function readLifeDays(data) {
  const value = readNumber(data.life);
  if (value === null) return null;
  return LIFE_IN_DAYS_MB_MODELS.has(Number(data.mb_model)) ? value : value * 7;
}

const coKey = (data) =>
  has(data, 'co_ppm') ? 'co_ppm' : has(data, 'co_level') ? 'co_level' : null;

/** True when the battery is reported low, by the alarm or by its state text. */
export function isBatteryLow(data) {
  if (flag(data.low_battery_alarm)) return true;
  if (has(data, 'battery_state') && data.battery_state !== null) {
    return !['good', 'ok'].includes(String(data.battery_state).toLowerCase());
  }
  return false;
}

/** The detector accepts the test and hush commands. */
export function supportsTest(data) {
  if (SMOKE_MODELS.has(data.model)) return true;
  if (NO_TEST_MODELS.has(data.model)) return false;
  // Unverified models (DETECT series...): a smoke sensor can be tested.
  return has(data, 'smoke_alarm');
}

/** The detector can beep to be found (the `identifying` key). */
export function supportsIdentify(data) {
  return has(data, 'identifying');
}

/** Alarm kinds: the values of the `alarm` filter of the scene triggers. */
export const ALARMS = ['smoke', 'co', 'water', 'freeze'];

/** Active alarms of a detector, among ALARMS. */
export function activeAlarms(data) {
  const alarms = [];
  if (flag(data.smoke_alarm) || flag(data.hardwire_smoke) || flag(data.too_much_smoke)) {
    alarms.push('smoke');
  }
  if (flag(data.co_alarm)) alarms.push('co');
  if (flag(data.water_alarm)) alarms.push('water');
  if (flag(data.low_temp_alarm)) alarms.push('freeze');
  return alarms;
}

/** Fault kinds: the values of the `fault` filter of the scene triggers. */
export const FAULTS = ['low_battery', 'end_of_life', 'sensor_fault'];

/** Active faults of a detector, among FAULTS. */
export function activeFaults(data) {
  const faults = [];
  if (
    isBatteryLow(data) ||
    flag(data.flt_lwbat_mb) ||
    flag(data.flt_lwbat_wb) ||
    flag(data.flt_fat_lwbat)
  ) {
    faults.push('low_battery');
  }
  if (flag(data.flt_eol) || flag(data.flt_fat_eol)) faults.push('end_of_life');
  if (flag(data.flt_pho) || flag(data.flt_co) || flag(data.flt_i2c)) faults.push('sensor_fault');
  return faults;
}

/** The cloud lost contact with the detector. */
export function isOffline(data) {
  return Boolean(flag(data.offline) || flag(data.contact_lost) || flag(data.lost));
}

/** Name shown in Gladys: the label the user gave in the Kidde app. */
export function detectorName(data) {
  const label = typeof data.label === 'string' ? data.label.trim() : '';
  return label || `Kidde ${data.id}`;
}

export function detectorIds(gladys, data) {
  return gladys.externalIds(DEVICE_TYPE, String(data.id));
}

// Every feature carries name, min, max, read_only and has_feedback: Gladys
// stores them NOT NULL (see CLAUDE.md).
const sensor = (name, category, type, min, max, unit, extra = {}) => ({
  name,
  category,
  type,
  min,
  max,
  ...(unit ? { unit } : {}),
  read_only: true,
  has_feedback: false,
  keep_history: true,
  ...extra,
});

const command = (name, hasFeedback) => ({
  name,
  category: CATEGORIES.SWITCH,
  type: TYPES.SWITCH.BINARY,
  min: 0,
  max: 1,
  read_only: false,
  has_feedback: hasFeedback,
  keep_history: false,
});

/**
 * The feature catalog: `when` says whether the detector reports it, `value`
 * reads its state. Order = display order in Gladys.
 */
const FEATURE_CATALOG = [
  {
    key: FEATURES.SMOKE,
    when: (d) => has(d, 'smoke_alarm') || has(d, 'hardwire_smoke'),
    feature: () => sensor('Smoke', CATEGORIES.SMOKE_SENSOR, TYPES.SENSOR.BINARY, 0, 1, null),
    value: (d) => (activeAlarms(d).includes('smoke') ? 1 : 0),
  },
  {
    key: FEATURES.SMOKE_HUSHED,
    when: (d) => has(d, 'smoke_hushed'),
    feature: () =>
      sensor('Smoke alarm hushed', CATEGORIES.SMOKE_SENSOR, TYPES.SMOKE_SENSOR.MUTED, 0, 1, null),
    value: (d) => flag(d.smoke_hushed),
  },
  {
    key: FEATURES.CO,
    when: (d) => has(d, 'co_alarm'),
    feature: () => sensor('Carbon monoxide', CATEGORIES.CO_SENSOR, TYPES.SENSOR.BINARY, 0, 1, null),
    value: (d) => flag(d.co_alarm),
  },
  {
    key: FEATURES.CO_LEVEL,
    when: (d) => coKey(d) !== null,
    feature: () =>
      sensor('CO level', CATEGORIES.CO_SENSOR, TYPES.SENSOR.INTEGER, 0, 1000, UNITS.PPM),
    value: (d) => readNumber(d[coKey(d)]),
  },
  {
    key: FEATURES.WATER,
    when: (d) => has(d, 'water_alarm'),
    feature: () => sensor('Water leak', CATEGORIES.LEAK_SENSOR, TYPES.SENSOR.BINARY, 0, 1, null),
    value: (d) => flag(d.water_alarm),
  },
  {
    key: FEATURES.BATTERY_LOW,
    when: (d) => has(d, 'low_battery_alarm') || has(d, 'battery_state'),
    feature: () =>
      sensor('Battery low', CATEGORIES.BATTERY_LOW, TYPES.BATTERY_LOW.BINARY, 0, 1, null),
    value: (d) => (isBatteryLow(d) ? 1 : 0),
  },
  {
    key: FEATURES.BATTERY,
    when: (d) => readNumber(d.battery_level) !== null,
    feature: () =>
      sensor('Battery', CATEGORIES.BATTERY, TYPES.BATTERY.INTEGER, 0, 100, UNITS.PERCENT),
    value: (d) => readNumber(d.battery_level),
  },
  {
    key: FEATURES.TEMPERATURE,
    when: (d) => has(d, 'iaq_temperature') || has(d, 'temperature'),
    feature: () =>
      sensor(
        'Temperature',
        CATEGORIES.TEMPERATURE_SENSOR,
        TYPES.SENSOR.DECIMAL,
        -40,
        70,
        UNITS.CELSIUS,
      ),
    value: readTemperature,
  },
  {
    key: FEATURES.HUMIDITY,
    when: (d) => has(d, 'humidity'),
    feature: () =>
      sensor('Humidity', CATEGORIES.HUMIDITY_SENSOR, TYPES.SENSOR.DECIMAL, 0, 100, UNITS.PERCENT),
    value: (d) => readNumber(d.humidity),
  },
  {
    key: FEATURES.PRESSURE,
    when: (d) => has(d, 'hpa'),
    feature: () =>
      sensor(
        'Air pressure',
        CATEGORIES.PRESSURE_SENSOR,
        TYPES.SENSOR.DECIMAL,
        300,
        1100,
        UNITS.HECTO_PASCAL,
      ),
    value: (d) => readNumber(d.hpa),
  },
  {
    key: FEATURES.CO2,
    when: (d) => has(d, 'co2'),
    feature: () => sensor('CO2', CATEGORIES.CO2_SENSOR, TYPES.SENSOR.INTEGER, 0, 10000, UNITS.PPM),
    value: (d) => readNumber(d.co2),
  },
  {
    key: FEATURES.VOC,
    when: (d) => has(d, 'tvoc'),
    feature: () =>
      sensor('Total VOC', CATEGORIES.VOC_SENSOR, TYPES.VOC_SENSOR.DECIMAL, 0, 60000, UNITS.PPB),
    value: (d) => readVoc(d.tvoc),
  },
  {
    key: FEATURES.AIR_QUALITY,
    when: (d) => has(d, 'iaq'),
    feature: () =>
      sensor(
        'Air quality index',
        CATEGORIES.AIRQUALITY_SENSOR,
        TYPES.AIRQUALITY_SENSOR.AQI,
        0,
        500,
        UNITS.AQI,
      ),
    value: (d) => readNumber(d.iaq),
  },
  {
    key: FEATURES.LIFE,
    when: (d) => has(d, 'life'),
    feature: () =>
      sensor(
        'Days before replacement',
        CATEGORIES.DURATION,
        TYPES.DURATION.INTEGER,
        0,
        5000,
        UNITS.DAYS,
      ),
    value: readLifeDays,
  },
  // Commands. Test and hush are momentary: the switch falls back to off once
  // the command is sent. Identify follows the `identifying` state.
  {
    key: FEATURES.TEST,
    when: supportsTest,
    feature: () => command('Test', false),
    value: () => 0,
  },
  {
    key: FEATURES.HUSH,
    when: supportsTest,
    feature: () => command('Hush', false),
    value: () => 0,
  },
  {
    key: FEATURES.IDENTIFY,
    when: supportsIdentify,
    feature: () => command('Identify (beep)', true),
    value: (d) => flag(d.identifying),
  },
];

/** Keys of the features a detector reports. */
export function featureKeys(data) {
  return FEATURE_CATALOG.filter((entry) => entry.when(data)).map((entry) => entry.key);
}

/** Discovery payload of one detector. */
export function buildDevice(gladys, data) {
  const ids = detectorIds(gladys, data);
  const model = MODEL_NAMES[data.model] ?? data.model;
  return {
    name: detectorName(data),
    external_id: ids.device,
    // Shown in the device page: which Kidde model this is.
    params: [{ name: 'model', value: model ? `Kidde ${model}` : 'Kidde' }],
    // The Kidde cloud is read by the integration's own timer, for all the
    // detectors in one go: Gladys has nothing to poll.
    should_poll: false,
    features: FEATURE_CATALOG.filter((entry) => entry.when(data)).map((entry) => ({
      ...entry.feature(),
      external_id: ids.feature(entry.key),
    })),
  };
}

/**
 * States of one detector, in the `publishStates` format. The momentary
 * commands are left out: their state is reset by the command itself.
 */
export function buildStates(gladys, data) {
  const ids = detectorIds(gladys, data);
  const states = [];
  for (const entry of FEATURE_CATALOG) {
    if (entry.key === FEATURES.TEST || entry.key === FEATURES.HUSH) continue;
    if (!entry.when(data)) continue;
    const value = entry.value(data);
    if (value === null || value === undefined) continue;
    states.push({ device_feature_external_id: ids.feature(entry.key), state: value });
  }
  return states;
}

/** Command to send to the cloud for a feature set to `value`. */
export function commandFor(featureKey, value) {
  switch (featureKey) {
    case FEATURES.TEST:
      return Number(value) === 1 ? KIDDE_COMMANDS.TEST : null;
    case FEATURES.HUSH:
      return Number(value) === 1 ? KIDDE_COMMANDS.HUSH : null;
    case FEATURES.IDENTIFY:
      return Number(value) === 1 ? KIDDE_COMMANDS.IDENTIFY : KIDDE_COMMANDS.IDENTIFY_CANCEL;
    default:
      throw new Error(`Feature "${featureKey}" is read-only`);
  }
}

export const detector = {
  key: DEVICE_TYPE,
  // Scene triggers fired from the detector data (see src/hub.js).
  sceneTriggers: [
    'alarm_started',
    'alarm_cleared',
    'fault_detected',
    'connection_changed',
    'test_completed',
  ],
  buildDevice,
  buildStates,
};
