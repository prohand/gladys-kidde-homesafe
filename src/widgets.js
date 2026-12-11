// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): the state of every Kidde detector at
// a glance — counters, one row per detector, and the refresh / hush buttons.
//
// Registered by index.js with `gladys.onWidgetGet` and
// `gladys.onWidgetAction`. The hub nudges it (`requestWidgetRefresh`) when a
// detector changes, so the TTL is only a safety net.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { TEXTS } from './i18n.js';

export const OVERVIEW_WIDGET = 'detectors_overview';

export const WIDGET_ACTIONS = { REFRESH: 'refresh', HUSH: 'hush' };

const LANGUAGES = ['en', 'fr', 'de', 'es'];

// The status list holds 10 rows at most (core budget).
const MAX_ROWS = 10;

const L = {
  allClear: { en: 'All clear', fr: 'Tout va bien', de: 'Alles in Ordnung', es: 'Todo en orden' },
  detectors: { en: 'Detectors', fr: 'Détecteurs', de: 'Melder', es: 'Detectores' },
  alarms: { en: 'Alarms', fr: 'Alarmes', de: 'Alarme', es: 'Alarmas' },
  lowBattery: { en: 'Low battery', fr: 'Pile faible', de: 'Batterie schwach', es: 'Batería baja' },
  offline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
  ok: { en: 'OK', fr: 'OK', de: 'OK', es: 'OK' },
  refresh: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
  hush: { en: 'Hush alarms', fr: 'Faire taire', de: 'Stummschalten', es: 'Silenciar' },
  noDetector: {
    en: 'No detector in the Kidde account yet.',
    fr: 'Aucun détecteur dans le compte Kidde pour le moment.',
    de: 'Noch kein Melder im Kidde-Konto.',
    es: 'Aún no hay detectores en la cuenta Kidde.',
  },
  refreshed: {
    en: 'Detectors refreshed',
    fr: 'Détecteurs actualisés',
    de: 'Melder aktualisiert',
    es: 'Detectores actualizados',
  },
};

const ALARM_LABELS = {
  smoke: { en: 'Smoke!', fr: 'Fumée !', de: 'Rauch!', es: '¡Humo!' },
  co: { en: 'CO!', fr: 'CO !', de: 'CO!', es: '¡CO!' },
  water: { en: 'Water leak', fr: "Fuite d'eau", de: 'Wasserleck', es: 'Fuga de agua' },
  freeze: { en: 'Freeze risk', fr: 'Risque de gel', de: 'Frostgefahr', es: 'Riesgo de helada' },
};

const FAULT_LABELS = {
  low_battery: L.lowBattery,
  end_of_life: {
    en: 'Replace detector',
    fr: 'À remplacer',
    de: 'Melder ersetzen',
    es: 'Reemplazar detector',
  },
  sensor_fault: {
    en: 'Sensor fault',
    fr: 'Défaut capteur',
    de: 'Sensorfehler',
    es: 'Fallo del sensor',
  },
};

/** Join several multi-language labels, language by language. */
function joinLabels(labels) {
  return Object.fromEntries(
    LANGUAGES.map((lang) => [lang, labels.map((label) => label[lang]).join(', ')]),
  );
}

function alarmCount(count) {
  return {
    en: `${count} alarm(s) in progress`,
    fr: `${count} alarme(s) en cours`,
    de: `${count} Alarm(e) aktiv`,
    es: `${count} alarma(s) en curso`,
  };
}

const truncate = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** One row of the status list: the most urgent condition of the detector. */
function detectorRow(item) {
  let value = L.ok;
  let color = WIDGET_COLORS.SUCCESS;
  let icon = 'check-circle';
  if (item.alarms.length > 0) {
    value = joinLabels(item.alarms.map((alarm) => ALARM_LABELS[alarm]));
    color = WIDGET_COLORS.DANGER;
    icon = 'alert-triangle';
  } else if (item.offline) {
    value = L.offline;
    color = WIDGET_COLORS.NEUTRAL;
    icon = 'wifi-off';
  } else if (item.faults.length > 0) {
    value = joinLabels(item.faults.map((fault) => FAULT_LABELS[fault]));
    color = WIDGET_COLORS.WARNING;
    icon = 'battery';
  }
  return { label: truncate(item.name, 40), value, color, icon };
}

/** Content of the widget, from the hub summary (pure, tested). */
export function buildOverviewContent(summary, { configured = true } = {}) {
  if (!configured) {
    return { ttl_seconds: 300, components: [{ type: 'text', text: TEXTS.missingCredentials }] };
  }
  if (summary.detector_count === 0) {
    return {
      ttl_seconds: 300,
      components: [{ type: 'text', text: L.noDetector }, refreshButton()],
    };
  }
  const smokeAlarm = summary.items.some((item) => item.alarms.includes('smoke'));
  const components = [
    {
      type: 'text',
      variant: 'heading',
      text: summary.alarm_count > 0 ? alarmCount(summary.alarm_count) : L.allClear,
    },
    {
      type: 'value',
      label: L.alarms,
      icon: 'bell',
      value: summary.alarm_count,
      color: summary.alarm_count > 0 ? WIDGET_COLORS.DANGER : WIDGET_COLORS.SUCCESS,
    },
    {
      type: 'value',
      label: L.lowBattery,
      icon: 'battery',
      value: summary.low_battery_count,
      color: summary.low_battery_count > 0 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
    },
    {
      type: 'value',
      label: L.offline,
      icon: 'wifi-off',
      value: summary.offline_count,
      color: summary.offline_count > 0 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
    },
    {
      type: 'status',
      // Alarms first, then the rest: only 10 rows fit.
      items: [...summary.items]
        .sort((a, b) => b.alarms.length - a.alarms.length)
        .slice(0, MAX_ROWS)
        .map(detectorRow),
    },
  ];
  if (smokeAlarm) {
    components.push({
      type: 'button',
      label: L.hush,
      icon: 'volume-x',
      style: 'danger',
      action: { key: WIDGET_ACTIONS.HUSH, confirm: true },
    });
  }
  components.push(refreshButton());
  // An alarm moves fast: re-pull often while one is in progress.
  return { ttl_seconds: summary.alarm_count > 0 ? 15 : 120, components };
}

function refreshButton() {
  return {
    type: 'button',
    label: L.refresh,
    icon: 'refresh-cw',
    style: 'secondary',
    action: { key: WIDGET_ACTIONS.REFRESH },
  };
}

function hushedMessage(count) {
  return {
    en: `${count} detector(s) hushed`,
    fr: `${count} détecteur(s) mis en sourdine`,
    de: `${count} Melder stummgeschaltet`,
    es: `${count} detector(es) silenciado(s)`,
  };
}

export const WIDGETS = {
  [OVERVIEW_WIDGET]: {
    async get(hub) {
      if (hub.configured && !hub.lastRefresh) {
        // First display before the first reading: read now.
        await hub.refresh().catch(() => {});
      }
      return buildOverviewContent(hub.summary(), { configured: hub.configured });
    },

    async action(hub, { actionKey }) {
      if (actionKey === WIDGET_ACTIONS.REFRESH) {
        await hub.refresh();
        return L.refreshed;
      }
      if (actionKey === WIDGET_ACTIONS.HUSH) {
        await hub.refresh();
        return hushedMessage(await hub.hushAlarms());
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};
