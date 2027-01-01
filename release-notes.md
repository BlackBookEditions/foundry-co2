<!--
  Notes de version affichées au MJ dans Foundry (fenêtre « Notes de version »).

  Format : un titre de niveau 1 par version, le plus récent en premier — le numéro doit être exactement celui de la release (`# 2.4.0`), c'est lui qui sert à la comparaison de versions.
  En dessous, du Markdown libre : titres de niveau 2, listes, gras, liens… Un bloc de citation (« > ») est mis en avant comme message important.

  Ce fichier est destiné aux joueuses et joueurs : il complète le CHANGELOG.md, qui reste le  journal exhaustif et technique.
-->

# 3.2.0

> Les manœuvres viennent du module COF2 Livre des règles : mettez à jour le système en 3.2.0, puis le module en 3.2.0.

## Améliorations

- **Manœuvres de combat** : Distraire, Gêner, Repousser, Bloquer, Désarmer, Aveugler, Renverser et Étourdir se lancent depuis la fiche ou le token (icône de poing). Ciblez un adversaire, choisissez la manœuvre : le total est calculé et détaillé, taille et répétitions comprises. La cible répond par un test opposé, puis l'effet s'applique depuis le message.
- **Étourdir une cible surprise** : si son niveau ou son NC est inférieur à celui de l'attaquant, le MJ coche « Cible surprise » sur le message. Appliquer les effets lui demande alors aussi un test de Constitution, pour ne pas être assommée.
- **Dans la barre de raccourcis** : glissez l'icône de poing depuis la fiche pour créer une macro. Elle ouvre les manœuvres du token sélectionné.
- **Jet opposé** : une fenêtre permet d'ajouter un bonus ou un malus, ou de changer le dé, quand la cible résiste avec une attaque. Maj + clic lance le jet sans fenêtre.
- **Dés visibles au survol** : sur un message d'attaque, passez la souris sur un résultat pour voir les dés tirés, celui qui est gardé et la formule.
- **Initiative** : son message de tchat a le même style que les autres et tient sur une ligne.
- **Guerrier** : le dé bonus de la capacité Manoeuvre s'applique tout seul. Sur un personnage existant, reprenez la capacité depuis le compendium.
- **Effets en cours** : sur la fiche, passez la souris sur l'état « Subit des effets additionnels » pour voir lesquels et leur durée, ou cliquez dessus pour ouvrir l'onglet Effets.
- **Gêné, Distrait, Acculé** : ces états ont leur icône sur le token. Le MJ peut poser Gêné et Distrait à la main, avec leur malus.
- **Détail des scores** : l'infobulle d'une attaque, de l'initiative ou de la DEF nomme les états qui la modifient, par exemple « Gêné : -5 ».

## Corrections

- **Messages de tchat** : les couleurs restent lisibles quand les applications et l'interface de Foundry n'ont pas le même thème (clair et sombre).
- **Barre de raccourcis** : vous pouvez de nouveau y glisser un élément dont la macro existe déjà.
- **Rencontres en test opposé** : une rencontre qui résiste avec une attaque au contact ou à distance utilise enfin son score, au lieu de lancer 1d20 sans bonus.
- **Dé bonus d'une capacité** (Esprit supérieur…) : il ne compte plus deux fois. Un dé malus, comme celui de l'état Affaibli, l'annule donc bien. Si une caractéristique de rencontre est cochée « supérieure » à tort, décochez-la.
- **Bouton « Appliquer les effets »** : il ne s'affiche plus quand aucune cible ne doit subir l'effet.

# 3.1.1

## Corrections

- **Défenses partielle et totale** : leur bonus de +3 ou +5 compte maintenant aussi quand vous répondez à un test opposé, en plus de la DEF.
- **Fiche impossible à ouvrir** : activer une capacité qui donne une RD ou une immunité à un type de dommages (feu, physiques…) bloquait la fiche du personnage. Les fiches concernées s'ouvrent de nouveau, sans rien modifier.

# 3.1.0

> Si vous utilisez le module COF2 Livre des règles, mettez aussi le module à jour en 3.1.0 : 35 capacités (Arc de feu, Foudre, Mur acide…), six prétirés et trois adversaires y reçoivent leurs types de dommages. Les capacités et les rencontres déjà présentes dans votre monde ne sont pas modifiées : réimportez-les depuis les compendiums.

## Améliorations

- **Plusieurs armes en main** : au lancement d'une capacité qui utilise votre arme (Attaque puissante, Maître du poison, Tireur d'élite…), une fenêtre vous demande laquelle prendre, s'il y a un doute. Une capacité de contact ne propose que les armes de contact, et une capacité à distance que les armes à distance. Sans arme à distance équipée, une capacité comme Tireur d'élite ne part pas et un message vous le signale.

## Corrections

- **Capacités utilisant votre arme** (Attaque puissante, Charge, Châtiment divin…) : leurs dommages ont maintenant le type et les propriétés de l'arme équipée. Avec une arme magique, elles contournent donc une « RD sauf magique », comme une attaque normale. Il n'y a rien à modifier sur vos personnages.

# 3.0.0

> **Sauvegardez votre monde avant la mise à jour.** Si vous utilisez le module COF2 Livre des règles, mettez d'abord à jour le système en 3.0.0, puis le module en 3.0.0. Les rencontres et les objets déjà présents dans votre monde ne sont pas modifiés : pour profiter de leurs types de dommages et de leurs défenses, réimportez-les depuis les compendiums.

## Améliorations

- **Réussites critiques (COF2)** : elles suivent maintenant le livre (p. 213). Une arme double ses dommages, mais pas ses dés bonus. Un sort lancé contre la DEF ajoute 1d4° au lieu d'être doublé. Une case « Crit » sur la carte de dommages permet de changer ce choix pour chaque cible.
- **Types de dommages** : les armes, les capacités et les attaques des rencontres peuvent porter un type (tranchant, feu, poison…) et des propriétés (magique, argent, fer froid…). Une même attaque peut combiner plusieurs types, par exemple une dague qui ajoute 1d6 de feu.
- **Défenses** : les fiches de personnage et de rencontre gèrent la réduction des dommages (RD) globale ou par type, les résistances (÷2), les immunités (×0) et les vulnérabilités (×2), avec leurs exceptions (« sauf argent », « sauf magique »…). Un trait, un profil, un équipement ou une capacité peut aussi les donner. Avec le module COF2 Livre des règles, une attaque qui touche inflige toujours au moins 1 DM ; dans les autres jeux, la RD peut désormais tout absorber.
- **Cartes de dommages et de sauvegarde** : les défenses de chaque cible sont prises en compte dans le calcul, et des badges montrent celles qui ont joué.
- **Que fait cette action ?** Survolez l'icône de lancement d'une action, sur une fiche de personnage ou de rencontre : une infobulle la décrit en français, avec vos valeurs. Par exemple : « Attaque de contact +5 contre la DEF de la cible. Inflige 1d4° + FOR (1d6 + 2) DM tranchants. » Sur la fiche d'un objet, survolez l'icône de l'action.
- **Récupération rapide** : vous choisissez maintenant de dépenser ou non un dé de récupération (DR). « Oui » restaure des PV, « Non » recharge seulement vos capacités utilisables une fois par combat, et fermer la fenêtre annule la récupération. Sans DR, vous pouvez toujours vous reposer pour recharger ces capacités.
- **Vue actions** : l'initiative est affichée, et une infobulle nomme chaque icône. Au-dessus des actions, une ligne rappelle vos RD par type, résistances, immunités et vulnérabilités : survolez-les pour voir le détail.
- **Fiches plus lisibles** : la vigueur, la chance, la récupération et le mana s'affichent sous la forme « 5 / 7 », d'un seul tenant. Dans les actions d'un objet, chaque résolution a son cadre, et « Buff/Debuff » s'appelle désormais « Effet (bonus / malus) ».

## Corrections

- **Tests opposés** : la réussite critique du défenseur compte aussi sur une attaque, et à égalité personne ne l'emporte. Un point de chance ne permet plus de battre une réussite critique adverse.
- **Effets** : un effet posé par un joueur sur une cible (Bénédiction, Chant des héros…) perdait ses bonus, et un lanceur qui figurait parmi ses propres cibles les recevait en double. Un soin sur la durée ne blesse plus sa cible.
- **Actions temporaires** : elles ne s'activent plus quand vous annulez leur lancement. Celles qui posent aussi un effet supplémentaire ne comptent plus leurs bonus deux fois.
- **Attaque assurée** : tous les dommages sont divisés par 2, y compris les bonus et malus saisis dans la fenêtre d'attaque.
- **Bouton de soin d'une carte de dommages** : la RD de la cible ne réduit plus les PV rendus.
- Un soin lancé sur votre propre jeton ciblé vous soigne désormais directement, comme un soin « Soi-même ». Auparavant, il ne se passait rien si le MJ n'autorisait pas les joueurs à modifier les cibles.
- **Thème sombre** : les cases non cochées et les bordures des champs sont désormais visibles.

# 2.5.3

## Corrections

- **Objets empilables** (Carquois de flèches, Ration…) : quand la pile qui les reçoit est pleine, le surplus n'est plus perdu, il forme une seconde pile. Par exemple, donner 15 flèches à un personnage qui en a 12 sur 20 lui laisse un carquois de 20 et un de 7.
- **Contenant plein** : un objet donné par un autre personnage et déposé sur un contenant plein va dans l'inventaire au lieu de disparaître.

# 2.5.2

## Corrections

- Le monde ne reste plus bloqué au chargement quand le serveur de statistiques (comptage anonyme des mondes actifs) est lent ou injoignable.

# 2.5.1

## Améliorations

- **Armure ou bouclier non maîtrisé** : en équiper un affiche un avertissement, car vos capacités et vos sorts deviennent indisponibles tant que vous le portez (COF2 p. 188). Un bandeau le rappelle sur la fiche, dans les onglets Principal, Voies et capacités et Effets, en nommant l'objet en cause.

# 2.5.0

> Si vous utilisez le module COF2 Livre des règles, mettez à jour le système en 2.5.0 puis le module en 2.5.0 : son guide décrit ces nouveautés.

## Améliorations

- **Automated Animations** : si ce module est actif, le système lui transmet directement vos actions. Il n'y a plus besoin de régler un délai d'animation global.
  - Les attaques animent chaque cible une seule fois, et l'animation passe à côté des cibles ratées.
  - Les actions sans jet (bénédictions, protections, malédictions, transformations…) sont animées dès leur activation, sur les cibles ou sur le personnage. Une capacité sans action envoyée publiquement dans le tchat est animée elle aussi.
  - Une animation persistante (Aura, ou On Token avec Persistent coché) reste sur le jeton tant que dure l'effet du sort, et disparaît quand il expire, est supprimé, prend fin avec le combat ou quand l'action est désactivée.
  - Si l'objet n'a pas d'animation à son nom, Automated Animations essaie le libellé de l'action, puis son type (melee, ranged, magical, spell) : une entrée « melee » anime toutes les attaques au contact.
  - Nouvelle option du système « Animations avec Automated Animations », activée par défaut.
- **Équipements rechargeables** : activer une action sans jet d'attaque (la protection d'un Bouclier d'énergie, par exemple) consomme maintenant une charge. La case « Ne consomme pas de charges » fonctionne aussi sur les équipements. Les armes consomment toujours une munition par tir, jamais deux.

## Corrections

- La fin d'un combat ne provoque plus d'erreurs « ActiveEffect … does not exist! » dans la console quand des effets temporaires étaient en cours.

# 2.4.0

> Si vous utilisez le module COF2 Livre des règles, mettez d'abord à jour le système en 2.4.0, puis le module en 2.4.0.

## Améliorations

- **Armes polyvalentes** : une arme utilisable à une ou deux mains (Épée bâtarde, Épieu, Lance…) est tenue à deux mains quand l'autre main est libre, et à une main dès qu'un bouclier, une seconde arme ou un objet tenu en main est équipé. Seule l'attaque correspondante est proposée, sur la fiche, dans Token Action HUD et dans les cartes du tchat.
  - Dans l'inventaire, la seconde main apparaît en creux quand l'arme est tenue à une main. Un clic sur les mains permet de la garder à une main même quand l'autre main est libre.
  - Avec la vérification des mains libres, une arme polyvalente ne compte que pour une main : elle peut enfin être équipée avec un bouclier.
  - Pour vos armes personnalisées, deux nouvelles conditions d'action : « est tenu à une main » et « est tenu à deux mains ».

## Corrections

- Les formules affichent « 1d12 - 1 » au lieu de « 1d12 + -1 » quand une caractéristique ou un bonus est négatif.
- Les cartes d'objet envoyées dans le tchat ne proposent plus les actions indisponibles, par exemple celles d'une arme non équipée.
- Envoyer un contenant dans le tchat ne provoque plus d'erreur.
- Les notes de version sont lisibles en thème sombre.

# 2.3.14

## Corrections

- Remettre au moins 1 point de vigueur à un adversaire, par saisie ou par soin, retire automatiquement le statut « Mort », avec ou sans token.

# 2.3.13

## Améliorations

- Inventaire des personnages et butin des rencontres : un sélecteur à droite de l'en-tête Richesse trie l'affichage par nom, de A à Z ou de Z à A. L'ordre de l'inventaire n'est pas modifié : on y revient à tout moment pour réordonner les objets par glisser-déposer.

## Corrections

- Les messages du système (actions, cartes d'acteur…) respectent le mode de visibilité choisi dans le tchat au lieu d'être toujours publics, et les tests secrets sont de nouveau envoyés aux seuls MJ.
- Un contenant déplié dans l'inventaire ne se referme plus tout seul.

# 2.3.12

## Corrections et améliorations

- Les attaques de rencontre affichent leur score effectif sur la fiche et dans la fenêtre de jet, sans remplir les champs de bonus et malus ponctuels.
- Une attaque de rencontre utilisant `@atc`, `@atd` ou `@atm` ne reçoit plus deux fois le même score.
- Les formules de compagnon vides ou invalides conservent la base saisie, et désactiver un compagnon restaure ses bases.

# 2.3.11

## Corrections

- La vigueur d'une voie de prestige (lycanthrope, sang-dragon, guerrier-mage, familier fantastique) remplace celle du profil au lieu de s'y ajouter, et l'infobulle des PV max correspond au total affiché.

# 2.3.10

## Corrections

- Correction du bug des options tactiques qui ne généraient aucun jet de dés

# 2.3.9

## Améliorations

- Ajout de la notion de compagnon

# 2.3.8

## Corrections

- Un personnage tombé à 0 point de vigueur ne passait plus automatiquement inconscient, et une rencontre à 0 PV n'était plus déclarée morte.
- Soigner des dommages temporaires les aggravait au lieu de les réduire.
- Un soin de dommages temporaires demandé par un joueur non-MJ appliquait en réalité un soin normal.
- L'application de dégâts pouvait écrire des données incohérentes dans la fiche de l'acteur et n'appliquait pas correctement le statut « mort » des rencontres à 0 PV.
- Un profil dont une voie était refusée à la création pouvait laisser une entrée invalide dans les voies du personnage.
- Deux messages d'interface manquants s'affichaient sous forme de clé brute au lieu d'un texte.
- Le repos rapide pouvait écrire des données incohérentes dans les dés de récupération du personnage.
- La suppression ou l'expiration d'effets personnalisés sur un acteur pouvait en oublier ou en supprimer le mauvais lorsque plusieurs étaient présents en même temps.
- Un coup bénéficiant d'une réduction de dégâts suffisante pouvait ne faire aucun dégât, au lieu du minimum d'un point garanti par les règles.
- Une famille de personnage inconnue ou renommée par un module de contenu pouvait faire planter entièrement la fiche.
- Une durée d'effet mal formée pouvait se propager comme une valeur invalide au lieu d'être ramenée à 1.
- Fiabilisation de la détection du type de jet (attaque/compétence) pour les modules tiers.
- Un modificateur ciblant « Soi-même » posé via un effet personnalisé (buff/debuff sur le lanceur) était ignoré à la lecture des statistiques ([#429](https://github.com/BlackBookEditions/foundry-co2/issues/429))

## Améliorations

- Le malus d'armure peut désormais être modifié par un modificateur (ex. capacité), en plus de la valeur de base de l'armure équipée ([#342](https://github.com/BlackBookEditions/foundry-co2/issues/342))
- Ajout du système de Compagnon. Les compagnons sont les créatures (rencontre) qui suivent un joueur et dont certaines caractéristiques sont liées à ce joueur. On parle de 'master' et de 'companion'. Cocher la case 'Est un compagnon' sur une fiche de rencontre, fera s'afficher l'onglet 'Compagnon'. Glisser déposer un joueur sur une fiche de rencontre le rendra alors 'master' et vous pourrez remplacer les caractéristiques de base de la créature par une formule comprenant des informations du maitre via le mot clef : @master. Exemple @master.agi correspondra à l'agilité du maitre. chaque valeurs de 'abilities', 'combat' ainsi que .niv (niveau du maitre) sont disponibles.

# 2.3.7

## Améliorations

- Les modules de règles peuvent désormais remplacer un statut par un autre et déclarer les statuts qui rendent automatiquement critiques les attaques reçues, avec un filtrage possible par type d'attaque.
- Les bonus de compétence contextuels peuvent être présélectionnés à l'ouverture de la fenêtre de jet ; leur valeur est immédiatement intégrée au total et au récapitulatif du test.

# 2.3.5

## Corrections

- Une capacité liée dont la capacité parente n'existe plus sur l'acteur n'était rendue nulle part sur la feuille — elle n'est affichée qu'à travers le `linkedCapacity` de son hôte — alors que ses modificateurs continuaient de s'appliquer, produisant des écarts de calcul inexplicables. Elle réapparaît désormais dans _Capacités hors voie_, signalée par une icône d'alerte, et peut y être supprimée.

# 2.3.4

## Améliorations

- Les cartes de chat d'attaque, de dommages et de sauvegarde portent l'identifiant de l'objet à l'origine du jet (`data-item-uuid` / `data-item-id`). Les modules d'animation tels que _Automated Animations_ déclenchent désormais l'animation au moment du jet, quel que soit le point de lancement (feuille, carte de chat, HUD, macro). En contrepartie, publier un objet dans le chat ne déclenche plus d'animation : c'est le jet qui la porte.

# 2.3.3

## Corrections

- Les voies apportées par un trait restent affichées lorsque la feuille de personnage est verrouillée, dès qu'une capacité de la voie est apprise ([#427](https://github.com/BlackBookEditions/foundry-co2/issues/427))
- Les notes des modificateurs d'un trait, ainsi que leur bénéficiaire (soi-même, les autres, les deux), sont conservées lorsque le trait est glissé sur un personnage ([#427](https://github.com/BlackBookEditions/foundry-co2/issues/427))
- La suppression d'un trait, d'un profil ou d'une voie ne laisse plus de voies ni de capacités orphelines sur le personnage. Les capacités déjà orphelines des personnages existants réapparaissent dans _Capacités hors voie_ et peuvent y être supprimées ([#427](https://github.com/BlackBookEditions/foundry-co2/issues/427))

# 2.3.2

## Corrections

- Le modificateur de caractéristiques _Toutes les caractéristiques_ est désormais pris en compte sur les acteurs de type Rencontre
- Les voies apportées par un trait restent affichées lorsque la feuille de personnage est verrouillée, dès qu'une capacité de la voie est apprise
- Les notes des modificateurs d'un trait, ainsi que leur bénéficiaire (soi-même, les autres, les deux), sont conservées lorsque le trait est glissé sur un personnage
- La suppression d'un trait, d'un profil ou d'une voie ne laisse plus de voies ni de capacités orphelines sur le personnage. Les capacités déjà orphelines réapparaissent dans _Capacités hors voie_ et peuvent y être supprimées

# 2.3.1

## Améliorations

- Lisibilité des couleurs de chat avec le thème sombre de Foundry

# 2.3.0

> **Important** — Les postures défensives, les boutons de récupération, les points de chance, les dés de récupération et les dommages temporaires sont des règles propres à _Chroniques Oubliées Fantasy_ : le module **Chroniques Oubliées Fantasy 2e édition : Livre des règles ** est désormais nécessaire pour en disposer. Les mécaniques, elles, restent dans le système. <br><br> Dorénavant les versions du module COF2 Livre de base suivront la version du système. La version 2.3.0 permet la gestion des contenants. <br> **Il faut donc le système ET le module en 2.3.0** pour avoir les profils avec l'équipement de départ. Chaque profil a maintenant un équipement de départ qui inclut un sac d'aventurier.

## Nouveautés

- Nouveau type d'objet : le **conteneur**. Glissez-y des objets pour organiser l'équipement d'un personnage, avec une limite de contenu facultative.
- Les **profils** peuvent embarquer un équipement de départ : il est copié automatiquement sur le personnage lors de l'attribution du profil.

## Améliorations

- Les couleurs du système sont regroupées dans une palette unique : un module peut désormais rhabiller entièrement l'interface, en thème clair comme en thème sombre.
