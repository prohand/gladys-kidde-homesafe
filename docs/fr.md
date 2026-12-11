# Kidde HomeSafe

Intègre vos détecteurs connectés Kidde HomeSafe dans Gladys : détecteurs de fumée, de monoxyde de carbone (CO), fumée + CO, qualité de l'air intérieur et fuite d'eau + gel. Les alarmes, les piles, la fin de vie et les tests apparaissent dans Gladys, et vous pouvez tester, faire taire ou identifier un détecteur depuis Gladys.

Les détecteurs sont lus depuis le **cloud Kidde** (le service utilisé par l'application Kidde) : ils n'ont pas d'API locale. Kidde HomeSafe est vendu aux États-Unis et au Canada.

## Avant de commencer

- Installez vos détecteurs avec l'application **Kidde** et vérifiez qu'ils y apparaissent.
- Gardez sous la main l'e-mail et le mot de passe de votre compte Kidde.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Kidde HomeSafe** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration :

| Champ                              | À saisir                                                             |
| ---------------------------------- | -------------------------------------------------------------------- |
| E-mail                             | L'e-mail de votre compte de l'application Kidde.                     |
| Mot de passe                       | Son mot de passe. Gardé dans Gladys, envoyé seulement à Kidde.       |
| Intervalle de rafraîchissement (s) | Fréquence de lecture du cloud Kidde (30 s par défaut, 15 s minimum). |

Enregistrez, puis cliquez sur **Tester la connexion** : l'intégration se connecte et compte vos détecteurs.

À la première connexion, Kidde peut envoyer une notification dans l'application Kidde pour autoriser la nouvelle connexion : **acceptez-la**, sinon les lectures s'arrêtent. La session est gardée dans le volume de données de l'intégration : un redémarrage ne refait pas de connexion.

## Appareils

Ouvrez l'onglet **Découverte** et ajoutez vos détecteurs. Chaque détecteur reçoit les fonctionnalités qu'il remonte :

- **Smoke** (fumée), **Carbon monoxide** (CO), **Water leak** (fuite d'eau) : les alarmes (0 = normal, 1 = alarme) ;
- **Smoke alarm hushed** (alarme fumée en sourdine), **CO level** (taux de CO en ppm) ;
- **Battery low** (pile faible), **Battery** (%), **Days before replacement** (jours avant remplacement) ;
- **Temperature** (°C), et sur les modèles qualité de l'air **Humidity**, **Air pressure**, **CO2**, **Total VOC** et **Air quality index** ;
- les interrupteurs **Test**, **Hush** (faire taire) et **Identify (beep)** (identifier). Test et Hush repassent à « éteint » une fois la commande envoyée ; ils n'existent que sur les détecteurs de fumée.

Quand le cloud Kidde perd le contact avec un détecteur, son badge indique **injoignable**.

## Scènes et tableaux de bord

**Déclencheurs de scène** (filtres facultatifs sur le détecteur et le type d'événement) :

- **Alarme Kidde déclenchée** : fumée, CO, fuite d'eau ou gel. Variables : type d'alarme, nom du détecteur, logement, taux de CO.
- **Alarme Kidde terminée** : le détecteur n'est plus en alarme.
- **Défaut d'un détecteur Kidde** : pile faible, fin de vie ou défaut de capteur.
- **Détecteur Kidde en/hors ligne** : le cloud a perdu ou retrouvé un détecteur.
- **Détecteur Kidde testé** : un autotest a eu lieu (bouton de test ou application).

**Actions de scène** :

- **Tester un détecteur Kidde** : lance l'autotest (la sirène sonne brièvement). Sortie : test envoyé.
- **Faire taire les alarmes Kidde** : fait taire un détecteur, ou tous ceux en alarme fumée si aucun n'est choisi. Sortie : nombre de détecteurs mis en sourdine.
- **Identifier un détecteur Kidde** : démarre ou arrête le bip qui aide à retrouver un détecteur.
- **Actualiser les détecteurs Kidde** : lit le cloud tout de suite. Sorties : détecteurs, détecteurs en alarme, hors ligne, piles faibles — utiles dans une condition.

**Widget de tableau de bord** — **Détecteurs Kidde** : le nombre d'alarmes, de piles faibles et de détecteurs hors ligne, une ligne par détecteur (alarmes en premier, en rouge), un bouton **Actualiser** et, pendant une alarme fumée, un bouton **Faire taire** (avec confirmation).

## Bon à savoir

- Gladys ne remplace ni la sirène de vos détecteurs ni les notifications de l'application Kidde : gardez-les.
- Si l'écran de configuration affiche « Kidde a refusé l'e-mail ou le mot de passe », corrigez-les et enregistrez : l'intégration ne réessaie pas seule des identifiants refusés.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-kidde-homesafe/issues).
