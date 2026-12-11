// -----------------------------------------------------------------------------
// Texts shown to the user by the code (action messages, connection status,
// widget content), in the four languages of the manifest. Gladys picks the
// language of the user from these multi-language objects (`en` is the
// fallback).
// -----------------------------------------------------------------------------

export const TEXTS = {
  missingCredentials: {
    en: 'Enter the e-mail and the password of your Kidde HomeSafe account.',
    fr: "Saisissez l'e-mail et le mot de passe de votre compte Kidde HomeSafe.",
    de: 'Geben Sie die E-Mail und das Passwort Ihres Kidde HomeSafe-Kontos ein.',
    es: 'Introduzca el correo y la contraseña de su cuenta Kidde HomeSafe.',
  },
  invalidCredentials: {
    en: 'Kidde refused the e-mail or the password.',
    fr: "Kidde a refusé l'e-mail ou le mot de passe.",
    de: 'Kidde hat die E-Mail oder das Passwort abgelehnt.',
    es: 'Kidde rechazó el correo o la contraseña.',
  },
  cloudUnreachable: {
    en: 'The Kidde cloud cannot be reached, retrying.',
    fr: 'Le cloud Kidde est injoignable, nouvel essai en cours.',
    de: 'Die Kidde-Cloud ist nicht erreichbar, neuer Versuch läuft.',
    es: 'No se puede acceder a la nube de Kidde, reintentando.',
  },
  unknownDetector: {
    en: 'This detector is unknown to the Kidde account.',
    fr: 'Ce détecteur est inconnu du compte Kidde.',
    de: 'Dieser Melder ist dem Kidde-Konto unbekannt.',
    es: 'Este detector es desconocido en la cuenta Kidde.',
  },
  unsupportedCommand: {
    en: 'This detector does not support this command.',
    fr: 'Ce détecteur ne prend pas en charge cette commande.',
    de: 'Dieser Melder unterstützt diesen Befehl nicht.',
    es: 'Este detector no admite este comando.',
  },
};

/** "N detector(s) found in M home(s)" — result of the connection test. */
export function connectionOk(detectors, homes) {
  return {
    en: `Connected: ${detectors} detector(s) found in ${homes} home(s).`,
    fr: `Connecté : ${detectors} détecteur(s) trouvé(s) dans ${homes} logement(s).`,
    de: `Verbunden: ${detectors} Melder in ${homes} Zuhause gefunden.`,
    es: `Conectado: ${detectors} detector(es) encontrado(s) en ${homes} hogar(es).`,
  };
}

/** Pick one language of a multi-language object, `en` as the fallback. */
export function pick(text, language) {
  if (typeof text === 'string') return text;
  return text[language] ?? text.en;
}

/** Error carrying a multi-language message (the English one as `message`). */
export class LocalizedError extends Error {
  constructor(text) {
    super(text.en);
    this.text = text;
  }
}
