# 3.2.0

## Améliorations

- Manœuvres de combat (#43) : une fenêtre les propose, avec leur total détaillé contre la cible : manœuvre, caractéristique, finesse, taille (le plus petit est désavantagé), répétition et modificateur libre. L'infobulle de chaque manœuvre détaille aussi son modificateur. Elles sont apportées par un module de contenu, dans `game.system.CONST.maneuvers` ; sans elles, aucun bouton n'apparaît.
  - Accès : bouton sur les fiches de personnage et de rencontre et dans le HUD du token, ou macro créée en glissant le bouton de la fiche dans la barre. La macro ouvre la fenêtre pour le token sélectionné.
  - Test opposé d'attaque, sans réussite critique pour aucun des deux adversaires. L'effet se pose depuis la carte de tchat, pour un round ou jusqu'à ce qu'on y mette fin.
  - Suites sur la carte, selon la manœuvre : maintenir la prise ou relâcher, se relever, ramasser son arme.
  - Étourdir : contre une cible de niveau ou NC inférieur, la carte propose au MJ les cases « Cible surprise » et « Arme contondante ». La seconde reprend le choix fait dans la fenêtre des manœuvres. Si la cible est surprise, appliquer les effets lui demande aussi le test de Constitution qui lui évite d'être assommée.
  - Répétition : chaque tentative contre la même cible donne -5 aux suivantes pendant le combat, tous attaquants confondus. Le MJ peut remettre le compteur à zéro.
  - Modificateurs « Dé bonus » et « Dé malus » : nouvelle cible « Manœuvre ».
  - API : `actor.rollManeuver(id, options)` lance le test contre la cible sélectionnée.
- Tests opposés : quand la cible résiste avec un score d'attaque (contact, distance, magique), une fenêtre s'ouvre avant le jet pour choisir le dé et ajouter un bonus ou un malus. Maj + clic sur « Jet opposé » lance le jet directement, comme avant.
- Carte d'attaque : l'infobulle du total et celle du jet opposé d'une cible montrent les dés tirés, le dé gardé et la formule. Celle du jet opposé suit l'option d'affichage de la difficulté.
- Cartes de tchat : le jet d'initiative a une carte au style du système, sur une ligne. Avec l'initiative variable, le détail des dés se déplie au clic.
- Fiches : l'infobulle de l'état « Subit des effets additionnels » énumère les effets en cours et leur durée, par exemple « Distrait (1 round restant) ». Cliquer dessus ouvre l'onglet Effets.
- Infobulles de combat : chaque état actif est nommé avec son modificateur (« Gêné : -5 »), au lieu d'une ligne « Bonus » globale. Celle d'une attaque de rencontre donne le détail puis le total.
- API : un état de `CONFIG.statusEffects` peut déclarer `skillModifiers` (`[{ target, value }]`), proposés dans la fenêtre des tests de caractéristique.

## Corrections

- Barre de raccourcis : glisser un élément dont la macro existait déjà ne faisait rien. La macro existante est désormais placée dans l'emplacement choisi.
- Cartes de tchat : avec un thème différent pour les applications et pour l'interface de Foundry, les couleurs d'accent (bouton « Jet opposé », totaux, dommages…) étaient celles de l'autre thème, donc peu lisibles. Elles suivent désormais le fond du message.
- Onglet Effets : un effet à durée illimitée affichait « 1 Round(s) restant(s) ». Il affiche désormais « sans limite de durée ».
- Cartes de tchat : après un test opposé ou une sauvegarde, le bouton « Appliquer les effets » s'affichait même quand aucune cible ne devait subir l'effet. Cliquer ne posait rien, et empêchait de l'appliquer si un point de chance changeait ensuite le résultat.
- Tests opposés : une rencontre qui résiste avec son attaque (`@oppose.atc`, `@oppose.atd`) lançait 1d20 sans bonus. Elle utilise désormais le score de sa meilleure attaque de ce type. Avec son attaque magique (`@oppose.atm`), ses ajustements sont désormais comptés.
- Caractéristiques supérieures : un dé bonus donné par une capacité (Esprit supérieur…) marquait la caractéristique comme supérieure, et comptait deux fois au jet. Un dé malus (Affaibli) ne l'annulait donc pas. Il est désormais compté une fois, et noté à part (`ability.hasBonusDice`) ; l'astérisque reste affiché.
  - Sur une rencontre, la case « supérieure » se cochait à cause de la capacité et pouvait être enregistrée ainsi. Une case déjà enregistrée par erreur est à décocher à la main.

# 3.1.1

## Corrections

- Défenses partielle et totale : leur bonus (+3 ou +5) s'ajoute aussi aux tests opposés que la cible fait pour résister à une attaque ou à un effet, comme le prévoit le livre (COF2 p. 216). Auparavant, il ne comptait que pour la DEF. Pour un test de caractéristique, il est prérempli dans le champ Bonus de la fenêtre du jet.
- Fiche impossible à ouvrir quand un effet actif donne une RD, une résistance, une immunité ou une vulnérabilité à un type ou à une famille de dommages (Forme gazeuse réglée avec une immunité « Tous physiques », par exemple). L'erreur, présente depuis la 3.0.0, venait de l'infobulle de l'effet. Les fiches bloquées s'ouvrent de nouveau sans rien modifier.

# 3.1.0

## Améliorations

- Capacités qui reprennent l'arme équipée (`@arme.dmg`, `@arme.skill`) : avec plusieurs armes équipées, une fenêtre demande laquelle utiliser au lancement. Auparavant, c'était toujours la première de la liste.
  - Seules les armes du même type que l'action (contact ou à distance) sont proposées. Une action à distance, comme Tireur d'élite, ne part pas sans arme à distance équipée, et un message l'indique. Une action de contact sans arme de contact se fait à mains nues, et un message l'indique si une autre arme est équipée.
  - Une arme qui a les deux attaques, comme la lance, utilise celle qui convient.
  - Rien n'est demandé s'il ne reste qu'une arme, ou si les armes donnent le même jet. Fermer la fenêtre annule l'action, sans dépenser de charge ni de mana.
  - Résumé d'une action en infobulle : ce qui dépend du choix de l'arme (bonus d'attaque, valeur, type et propriétés des DM) n'est pas affiché.

## Corrections

- Capacités qui reprennent les dommages de l'arme (`@arme.dmg`) : leurs DM ont désormais le type et les propriétés (magique, argent, fer froid…) de l'arme équipée, et sont contondants à mains nues. Auparavant, une Attaque puissante portée avec une arme magique ne contournait pas « RD sauf magique ». Un type choisi sur la capacité reste prioritaire.
  - Les DM d'un effet supplémentaire qui reprend `@arme.dmg` (Frappe du justicier) ont le type de l'arme, mais pas ses propriétés : un effet ne peut pas en porter.
  - Les capacités déjà présentes sur les personnages en profitent sans réimportation.

# 3.0.0

## Améliorations

- Types de dommages : une arme, une capacité, une attaque de rencontre ou un bonus aux DM porte un type (tranchant, perforant, contondant, feu, froid, acide, électricité, poison, maladie, sacré, nécrotique, mental, son, chute) et des qualités (magique, sort, argent, fer froid, béni / sacré, maléfique), nommées « Propriétés » dans les composantes d'une action.
  - Une action peut avoir plusieurs composantes de dommages, chacune avec sa formule, son type et ses qualités. Une composante peut être marquée « DM bonus » pour ne pas être doublée en critique.
  - Un sort est toujours magique : il contourne « RD sauf magique ». L'inverse n'est pas vrai : une créature immunisée ou résistante aux sorts (qualité « Sort ») subit normalement les DM d'une arme magique.
  - Les anciens types des compendiums (`impact`, `ice`, `magic`, `putrid`) restent reconnus.
- Défenses sur les fiches de personnage et de rencontre : RD globale et par type, résistances (÷2), immunités (×0) et vulnérabilités (×2), par type ou par qualité, avec des exceptions (« sauf argent », « sauf magique »…) pour la RD globale et par groupe de types. L'exception « Sort » limite une défense aux armes : un sort qui inflige des DM physiques la contourne. Une case indique si les RD par type se cumulent avec la RD globale (COF2 p. 219) ou non (Vampire, COF2 p. 299).
  - La RD a son propre bloc « Réduction des dommages », au-dessus des résistances, avec la valeur globale à droite du titre. Sur la fiche de personnage, seul le bonus reste à saisir : la base, toujours à 0, n'est plus affichée.
  - Chaque défense se règle dans une fenêtre, avec un cadre par groupe : les dommages à gauche, leurs exceptions à droite. Types et qualités y ont les mêmes icônes que sur les cartes de tchat.
  - Quatre nouveaux modificateurs donnent ces défenses depuis un trait, un profil, un équipement ou une capacité : « Réduction des DM », « Résistance aux DM », « Immunité aux DM » et « Vulnérabilité aux DM ». Les trois derniers acceptent la cible « Tous les DM », qui vaut aussi pour des DM sans type.
  - Les états « Immunisé aux poisons » et « Immunisé aux maladies » annulent aussi les DM de ces types.
- Cartes de dommages et de sauvegarde : les DM de chaque cible tiennent compte de ses défenses, et des badges indiquent celles qui ont joué. La RD est retranchée une seule fois du total de l'attaque, avant les résistances et les vulnérabilités (COF2 p. 219). La case RD n'est affichée que si la RD change le résultat de l'attaque.
- Réussite critique en COF2, conforme au livre (p. 213) : les DM d'une arme sont doublés, sauf les « DM bonus », c'est-à-dire les dés ajoutés par un modificateur, une option tactique ou une composante marquée comme telle. Un sort lancé contre la DEF ajoute +1d4° au lieu d'être doublé, et un sort en test opposé ou automatique n'a pas de bonus. Auparavant, tout était doublé. Une case « Crit » par cible permet de l'appliquer ou non.
- Règles activées par un module de contenu, dans `game.system.CONST.rules` :
  - `cof2Critical` : la réussite critique de COF2, décrite ci-dessus. Sans cette règle, un critique double tous les DM, comme avant.
  - `minDamageAfterDr` : une attaque qui touche inflige au moins 1 DM après la RD (COF2 p. 219). Sans cette règle, la RD peut désormais tout absorber. Dans tous les cas, une attaque dont les DM tombent à 0 ou moins à cause d'un malus inflige 1 DM (COC2 p. 114).
- Actions d'un objet : résolutions plus lisibles.
  - Chaque résolution a son cadre et son bandeau, numéroté s'il y en a plusieurs, avec sa corbeille. L'attaque principale tient sur deux lignes. Les boutons d'ajout et les corbeilles précisent ce qu'ils ajoutent ou suppriment (action, condition, modificateur ou résolution).
  - Libellés harmonisés : « Formule de l'attaque » (au lieu de « Formule de compétence »), « Formule des dommages », « Formule du soin », « Demi dommages si sauvegarde réussie ». La caractéristique d'une sauvegarde a un libellé.
  - Le type « Buff/Debuff » s'appelle désormais « Effet (bonus / malus) ». Le choisir coche « Effets supplémentaires » et règle son déclenchement sur « Toujours », sauf pour une action temporaire : sans cette case, l'action ne faisait rien, sans aucun message.
- Résumé d'une action en infobulle : chaque résolution est décrite en français, avec le nom et la valeur de chaque variable (« Attaque de contact +5 contre la DEF de la cible. Inflige 1d4° + FOR (1d6 + 2) DM tranchants. »). Les bonus aux DM ajoutés au moment du jet n'y figurent pas.
  - Fiches de personnage et de rencontre : au survol des icônes de lancement d'une action.
  - Fiche d'objet : au survol de l'icône d'une action pour toutes ses résolutions, ou de l'icône d'information d'un bandeau pour une seule.
- Fiches de personnage et de rencontre, et « Vue actions » : la valeur courante et le maximum de la vigueur et des ressources (chance, récupération, mana) s'affichent côte à côte, à la même taille et sur la même ligne.
- « Vue actions » d'un personnage :
  - L'initiative est affichée entre les DM temporaires et la défense, et une infobulle nomme chaque icône.
  - Au-dessus des actions, une ligne rappelle les défenses du personnage, s'il en a : RD par type et exceptions de la RD globale, résistances, immunités et vulnérabilités. Un élément seul est nommé s'il est court (« Immun. : Poison »), sinon leur nombre est affiché (« Résist. (2) »), et l'infobulle donne le détail.
- Récupération rapide : dépenser un dé de récupération (DR) est désormais un choix (COF2 p. 221). « Oui » dépense 1 DR et restaure des PV, « Non » recharge seulement les capacités utilisables une fois par combat, et fermer la fenêtre annule la récupération. Sans DR disponible, la récupération a lieu sans restaurer de PV, et un message l'indique.
  - API : le hook `co2.preUseRecovery` fournit une fonction `cancel()`, qu'un module appelle quand le joueur annule sa fenêtre de récupération rapide.

## Corrections

- Bouton de soin d'une carte de dommages : la RD de la cible n'est plus retranchée des PV rendus.
- Attaque assurée : tous les DM sont divisés par 2, « DM bonus », bonus et malus de la fenêtre compris, avec un seul arrondi au supérieur sur le total (COF2 p. 216).
- Tests opposés, conformes au livre (COF2 p. 201 et 213, COC2 p. 60) (#53) :
  - La réussite critique du défenseur est prise en compte sur un test d'attaque opposé, avec son seuil de critique. Elle était ignorée.
  - Si les deux jets sont critiques, ou si les deux font 1, le plus haut total l'emporte.
  - À égalité, personne ne l'emporte : la carte affiche « Égalité », sans dommages. L'attaquant gagnait auparavant.
  - Un point de chance ne permet plus de battre une réussite critique adverse.
- Un joueur qui ciblait son propre jeton et lançait un soin à cible unique n'était pas soigné quand « Autoriser les joueurs à modifier les cibles » était décoché, sans aucun message. Il est désormais soigné directement, comme avec un soin « Soi-même ».
- Attaque automatique, soin et effet (bonus / malus) : cocher « Effets supplémentaires » enregistre tout de suite le déclenchement « Toujours », le seul possible. La fiche l'affichait déjà, mais l'effet n'était pas posé tant que la fiche n'était pas modifiée une seconde fois.
- Effet posé par un joueur sur une cible : ses modificateurs étaient perdus (Bénédiction, Chant des héros…), et un soin sur la durée infligeait des dommages (Défier la mort). L'effet est désormais transmis en entier au MJ.
- Lanceur qui figure parmi ses propres cibles : il recevait deux effets, et un modificateur « Les deux » comptait double (Bénédiction, Chant des héros…). Il reçoit désormais un seul effet.
- Action à la fois « Temporaire » et porteuse d'un effet supplémentaire : ses modificateurs étaient comptés deux fois et restaient actifs après la fin de l'effet. Les deux options s'excluent désormais sur la fiche d'objet, et seul l'effet est pris en compte pour une action déjà configurée avec les deux (#430).
- Action temporaire : elle s'activait même quand son lancement échouait, par exemple en fermant la fenêtre d'attaque (Bâton de druide, Attaque kamikaze…). Elle reste désormais inactive.
- Équipement dont la catégorie martiale vient d'un module désactivé : modifier sa fiche effaçait ou remplaçait cette catégorie. Elle est désormais conservée et signalée « inconnue » dans la liste.
- Thème sombre : les cases non cochées et les bordures des champs de saisie étaient invisibles sur les fiches et les fenêtres. Elles sont désormais visibles.
- Fiche d'équipement : à la largeur par défaut, les libellés de « Type d'Équipement » passaient au-dessus de leurs champs et allongeaient la fiche. Ils restent désormais sur la même ligne.
- Fiche de rencontre : la case « Est un compagnon » et son libellé étaient presque illisibles sur le fond gris. Ils sont désormais en clair.

# 2.5.3

## Corrections

- Objets empilables avec une quantité maximale (Carquois de flèches, Ration…) : le surplus n'est plus perdu quand la pile de destination est pleine. La pile est complétée et le reste forme une seconde pile. Par exemple, donner 15 flèches à un personnage qui en a 12 sur 20 lui laisse un carquois de 20 et un de 7, au lieu d'un seul de 20. La règle vaut pour les échanges entre acteurs, les ajouts depuis un compendium, les contenants et les rencontres.
- Contenant plein : un objet venant d'un autre acteur et déposé sur un contenant plein va dans l'inventaire libre, au lieu de disparaître. Une unité déplacée avec MAJ vers un contenant plein reste à sa place.
- API : `actor.addEquipment()` renvoie l'UUID de la nouvelle pile quand il y a un surplus, celui de la pile complétée sinon.

# 2.5.2

## Corrections

- Le comptage anonyme des mondes actifs ne bloque plus le chargement du monde quand le serveur de statistiques est lent ou injoignable.

# 2.5.1

## Améliorations

- Armure ou bouclier non maîtrisé : en équiper un affiche un avertissement, puisque les capacités et les sorts deviennent indisponibles tant qu'il est porté (COF2 p. 188). Un bandeau le rappelle dans les onglets Principal, Voies et capacités et Effets de la fiche, en nommant l'objet en cause. Jusqu'ici, leurs actions disparaissaient sans explication.

# 2.5.0

## Améliorations

- Automated Animations : le système transmet lui-même ses actions au module, au lieu de laisser son gestionnaire générique lire les cartes de tchat. Nouveau réglage de monde « Animations avec Automated Animations », activé par défaut, sans effet si le module n'est pas actif. Si un module d'animation qui transmet déjà les actions à Automated Animations est actif, le système s'efface : ces modules sont listés dans `SYSTEM.ANIMATION_MODULES`, où un module peut s'ajouter lui-même avant le hook `ready`.
  - Les attaques transmettent le touché et le raté de chaque cible : l'animation passe à côté des cibles ratées. Chaque action reste animée une seule fois, depuis sa carte d'attaque, de dommages seuls, de soin ou de sauvegarde.
  - Les actions sans jet (buffs, débuffs, protections, transformations, capacités utilitaires) déclenchent leur animation à l'activation, sur les cibles ou sur le lanceur. Une capacité sans action envoyée publiquement dans le tchat est animée de la même façon.
  - Reconnaissance automatique : si le nom de l'objet n'a pas d'entrée, Automated Animations essaie ensuite le libellé de l'action, puis son type (`melee`, `ranged`, `magical`, `spell`), puis les étiquettes de l'objet. Une capacité à plusieurs actions peut ainsi avoir une animation par action, et une entrée `melee` sert de filet pour toutes les attaques au contact.
  - Une animation persistante d'Automated Animations (entrée « Aura », ou « On Token » persistante) dure autant que l'effet du sort : elle disparaît quand l'effet temporaire de la cible expire, est supprimé ou prend fin avec le combat, quand l'action à durée est désactivée, et quand l'objet est supprimé.
- Équipement Rechargeable : activer une action sans jet d'attaque ni de dommages (amélioration, soin, effet…) consomme désormais une charge, comme pour une capacité avec fréquence d'utilisation. Par exemple, un Bouclier d'énergie à 2/10 passe à 1/10 quand on active sa protection. À 0 charge, l'activation est refusée avec « Votre nombre d'utilisations restantes est insuffisant ». La case « Ne consomme pas de charges » fonctionne maintenant sur un équipement : l'action ne consomme rien et reste utilisable à 0. Une attaque consomme toujours une munition par jet, jamais deux, et la désactivation d'une action ne consomme rien.

## Corrections

- Fin d'un combat : les effets temporaires des combattants étaient supprimés deux fois en parallèle, ce qui provoquait des erreurs « ActiveEffect … does not exist! » dans la console. Ils ne sont plus supprimés qu'une fois, par le MJ actif, acteur par acteur.

# 2.4.0

## Améliorations

- Armes polyvalentes : une arme dont les cases « Une main » et « Deux mains » sont cochées (Épée bâtarde, Épieu, Lance…) est tenue à deux mains quand l'autre main est libre, et à une main dès qu'un bouclier, une seconde arme ou un objet tenu en main est équipé. Cette prise en main est déduite de l'équipement porté, rien n'est modifié dans les données de l'arme.
  - La vérification des mains libres compte une arme polyvalente pour une seule main : elle peut être équipée avec un bouclier ou une seconde arme.
  - Deux nouvelles conditions d'action, « est tenu à une main » et « est tenu à deux mains », n'affichent que l'attaque correspondant à la prise en main actuelle, sur la fiche comme dans Token Action HUD et les cartes de tchat. Une arme sans ces conditions continue de proposer toutes ses attaques.
  - Dans l'inventaire, la seconde main apparaît en creux quand l'arme est tenue à une main ; un clic sur les mains permet de la tenir à une main même quand l'autre main est libre (option « Tenir à une main » sur la fiche de l'arme).
  - `@arme.dmg` et `@arme.skill` reprennent les dommages et l'attaque correspondant à la prise en main actuelle.
- API : `actor.addProfile(profile, { notify: false })` ajoute le profil sans afficher la notification « Le profil a été créé. ». Le glisser-déposer sur la fiche garde la notification ; l'option sert aux assistants qui enchaînent plusieurs ajouts, comme l'assistant de création de cof2-base.

## Corrections

- Équiper ou apprendre un objet ne rend plus visibles ses actions activables soumises à des conditions (par exemple « équipé ») : seules les actions sans condition suivent l'état de l'objet, comme prévu. L'affichage ne change pas, la visibilité de ces actions étant déjà déterminée par leurs conditions.
- Les cartes d'objet envoyées dans le tchat ne proposent plus que les actions visibles. Auparavant, toutes les actions activables avaient leurs boutons, même celles dont les conditions n'étaient pas remplies (une arme non équipée, par exemple).
- Envoyer dans le tchat un contenant, ou un autre objet sans actions (profil, voie, peuple) depuis une macro, provoquait une erreur et n'envoyait rien. Une carte avec le nom, l'image et la description est désormais envoyée.
- Notes de version en thème sombre : le titre « Quoi de neuf ? » et les numéros de version, foncés sur fond noir, étaient illisibles. Ils sont désormais éclaircis.
- Une caractéristique ou un bonus négatif s'affichait « 1d12 + -1 » dans les fenêtres d'attaque et de dégâts et dans le tchat. Les formules affichent désormais « 1d12 - 1 ». Le résultat des jets ne change pas.

# 2.3.14

## Corrections

- Le statut « Mort » des rencontres est désormais retiré automatiquement lorsque leur vigueur est remise à une valeur positive, par saisie ou par soin, avec ou sans token. L'effet ne maintient donc plus la vigueur calculée à 0 après cette récupération, y compris si le statut avait été appliqué manuellement.

# 2.3.13

## Améliorations

- Inventaire des personnages et butin des rencontres : un sélecteur à droite de l'en-tête Richesse trie l'affichage par nom, de A à Z ou de Z à A, ou revient à l'ordre de l'inventaire. Les accents et la casse sont ignorés, et les nombres sont rangés dans l'ordre numérique (Potion 2 avant Potion 10). Le tri porte aussi sur les contenants et leur contenu, et il est mémorisé par acteur. L'ordre manuel n'est pas modifié : on y revient à tout moment pour réordonner les objets par glisser-déposer.

## Corrections

- Les messages du système qui ne sont pas des jets (actions, cartes d'acteur…) respectent désormais le mode de visibilité choisi dans le tchat (MJ, aveugle, soi-même) au lieu d'être toujours publics. Les tests secrets sont de nouveau envoyés aux seuls MJ, quel que soit ce mode.
- Un contenant déplié dans l'inventaire ne se referme plus au rendu suivant de la fiche.

# 2.3.12

## Corrections et améliorations

- Les attaques de rencontre affichent leur score effectif sur la fiche et dans la formule du dialogue. Les contributions automatiques ne remplissent plus les champs de bonus et malus ponctuels.
- Une attaque utilisant `@atc`, `@atd` ou le chemin complet du score ne reçoit plus une seconde fois le même score. Les attaques à score fixe conservent leurs ajustements automatiques, y compris ceux des compagnons.
- Le fonctionnement magique des rencontres est conservé : `@atm` représente toujours VOL + NC (sans contribution du NC lorsqu'il vaut 0,5), auquel s'ajoute l'ajustement magique de la rencontre.
- Les formules de compagnon vides, invalides ou dépendantes d'un maître introuvable conservent la base saisie. Désactiver le compagnon restaure ses bases. Un champ vide conserve la base saisie ; un `0` permet une base réellement nulle.

# 2.3.11

## Corrections

- La vigueur d'une voie de prestige (lycanthrope, sang-dragon, guerrier-mage, familier fantastique) remplace désormais celle du profil au niveau où l'on choisit une de ses capacités, au lieu de s'y ajouter. Elle figure aussi dans l'infobulle des PV max, dont le détail ne correspondait pas au total affiché.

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
- Correction du calcul des Dés de récupérations et des points de mana qui utilisent maintenant bien les caractéristiques personnalisées sur la fiche du personnage ([#392](https://github.com/BlackBookEditions/foundry-co2/issues/392)
- Si plusieurs fenêtres de jet de caractéristique étaient ouvertes, les bonus sélectionnés pouvaient aller dans la mauvaise fenêtre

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

- Le modificateur de caractéristiques _Toutes les caractéristiques_ est désormais pris en compte sur les acteurs de type Rencontre (([#426](https://github.com/BlackBookEditions/foundry-co2/issues/426))

# 2.3.1

## Améliorations

- Lisibilité des couleurs de chat avec le thème sombre de Foundry
- L'usage (nb mains) n'est pas affiché pour les armures
- Les notes de version sont intégrées au système et affichées aux MJs

# 2.3.0

## Améliorations

- Profil : gestion de l'équipement de départ (par glisser-déposer) automatiquement copié sur le personnage lors de l'attribution du profil
- Nouveau type d'objet : Conteneur

## Refactoring

- Les postures défensives (défense partielle et défense totale) sont une manœuvre propre à Chroniques Oubliées Fantasy. **Le module cof2-base est désormais nécessaire pour en disposer.** Les effets restés sur les acteurs sont retirés automatiquement si plus aucun module ne déclare ces postures.
- Les boutons de récupération rapide et de récupération complète sont eux aussi propres à Chroniques Oubliées Fantasy . **Le module cof2-base est désormais nécessaire pour en disposer.** La mécanique — dépense du dé de récupération, soin, recharge des capacités, hooks `co2.preUseRecovery` / `co2.postUseRecovery` — reste dans le système et est inchangée.
- Trois règles propres à Chroniques Oubliées Fantasy — les points de chance, les dés de récupération et les dommages temporaires sont propres à Chroniques Oubliées Fantasy. **Le module cof2-base est désormais nécessaire pour en disposer.** Toutes les mécaniques restent dans le système : relance et mise à jour des cartes de chat, récupération, application des dommages.
- Les trois tags d'équipement — DM temporaires, DM temporaires possibles, arme légère — sont propres à Chroniques Oubliées Fantasy et ne sont portés que par les compendiums de cof2-base : leur déclaration y est déplacée. `game.system.CONST.EQUIPMENT_TAGS` est désormais vide par défaut et complété par un module de contenu.
- La palette du système est consolidée dans `styles/palette.less` : toutes les couleurs de thème y sont déclarées en un seul endroit, sur `.theme-light` / `.theme-dark`. Un module peut désormais rhabiller entièrement le système en redéclarant ces deux sélecteurs dans sa propre feuille de style. **Rupture** : les variables sont renommées en `--co-<domaine>-<rôle>` (par exemple `--color-characterSheet` devient `--co-sheet-accent`), un thème tiers doit être mis à jour. Les couleurs des fenêtres de jet et des résultats de jet, jusqu'ici écrites en dur, sont également variabilisées.
- Les fiches d'objets attaque, capacité, équipement et conteneur partageaient la même structure css dupliquée : leur tronc commun est factorisé dans `styles/applications/sheets/items/full-sheet.less`. Le rendu est inchangé.

# 2.2.0

## Corrections

- Envoie bien la capacité liée dans le chat et non la capacité mère
- Corrige les dommages lancés malgré un échec critique ([#421](https://github.com/BlackBookEditions/foundry-co2/issues/421))

## Améliorations

- Ajout de points d'extension pour gérer les points d'ego et les pouvoirs psioniques

# 2.1.7

## Corrections

- Capacité liée : Cliquer sur Envoyer dans le chat envoie bien la capacité liée et non la capacité mère

# 2.1.6

## Améliorations

- Cartes de dommages et de sauvegarde : le MJ peut désormais forcer manuellement la valeur des DM appliqués à une cible (par exemple le maximum) via une icône d'édition. En mode manuel, la valeur saisie remplace le total de base (la RD et le minimum de 1 restent appliqués) et les boutons multiplicateurs sont désactivés. La valeur forcée est conservée et restaurée à l'affichage du message
- Ajout l'immunité à l'étourdisement et à l'affaiblissement (Le compagnon p. 50)

# 2.1.5

## Corrections

- Affiche correctement les champs d'un trait en mode édition lorsqu'il est possédé par un personnage
- Retire l'ajout automatique de l'équipement Mains nues d'une rencontre, car elle a un butin et non un inventaire
- Corrige l'affichage des capacités dans les rencontres qui n'affichait plus si on décochait la case 'appris' (#412)

# 2.1.4

## Améliorations

- Ajoute l'immunité au saignement
- Ajoute le modifier 'improvedDice' (Adaptation du dé évolutif). Améliore la gestion du dé évolutif : il est possible d'augmenter ou de diminuer de x crans le dé dans le tableau du livre des règles. On ajoute de plus l'option 2d6
- Prise en compte des dés bonus/malus dans les jets opposés
- Profil et Trait : pour les modificateurs, il est maintenant possible de grouper par choix pour gérer le cas où il faut choisir entre 2 caractéristiques
- Résolution, dans le champ nombre de cibles : possibilité d'utiliser les raccourcis, par exemple @cha au lieu d'un entier. Le résultat du calcul s'affiche en infobulle sur un item possédé par un personnage

## Corrections

- La création automatique de Mains nues et Support pour un nouveau personnage est de nouveau fonctionnel
- Résolution Soin : lorsqu'une cible ne correspond pas au type attendu (allié/ennemi), un avertissement est affiché et l'action est bloquée (au lieu d'appliquer silencieusement le soin aux seules cibles valides ou de ne rien faire sans feedback)
- Résolution Attaque : lorsqu'aucune cible valide n'est sélectionnée (toutes filtrées par le type allié/ennemi), un avertissement est affiché
- Résolution Attaque, Cible Unique : les cibles hors type (allié/ennemi) sont correctement affichées grisées avec bordure rouge dans la fenêtre de dialogue, y compris pour les jets opposés
- Résolution Attaque, Cible Unique : si plusieurs cibles sont sélectionnées, un avertissement bloque l'action au lieu d'afficher toutes les cibles dans le dialogue
- Filtrage des cibles : les tokens de disposition Neutre et Secret sont acceptés par les deux types de cibles (alliés et ennemis)

# 2.1.3

## Corrections

- Corrige le remplacement de dés d'évolution qui ne prenaient en compte que le premier de la formule (#85 sur le module)
- Fréquence d'utilisation et charge : corrige l'utilisation d'une capacité qui ne consomme pas de charge
- Corrige les jets opposés pour prendre en compte les dés bonus / dés malus (#85 du module)

# 2.1.2

## Corrections

- Corrige les sauvegardes avec "cible unique" qui proposaient le jet au lanceur au lieu de la cible visée (#405)

# 2.1.1

## Améliorations

- Corrige la gestion des effets supplémentaires pour les jets opposés sans DM configurés
- Corrige la gestion des effets supplémentaires pour les jets de sauvegarde sans DM configurés

## Corrections

- Les modifications css prose-mirror sont limités au système et ne touche plus l'interface de Foundry (zone de chat qui avait disparu)

# 2.1.0

## Améliorations

### Attaques multi-cibles

- Chaque cible est désormais évaluée individuellement lors d'un jet d'attaque : la Défense de chaque cible est comparée au résultat pour déterminer le succès ou l'échec
- Le message d'attaque affiche la liste des cibles avec une icône colorée indiquant le résultat individuel (succès, critique, échec, fumble)
- L'utilisation d'un Point de Chance recalcule les résultats individuellement pour chaque cible

### Jets opposés par cible

- Un bouton "Jet opposé" apparaît pour chaque cible dans le message d'attaque
- Chaque défenseur effectue son propre jet en opposition indépendamment
- Le défenseur peut utiliser un Point de Chance pour augmenter son jet de 10 points

### Jets de sauvegarde multi-cibles

- Les jets de sauvegarde sont résolus cible par cible, chacune avec son propre résultat
- Chaque cible peut dépenser un Point de Chance sur sa sauvegarde
- Ajout d'une formule de Dommages optionnelle sur la résolution de type Sauvegarde
- Ajout de l'option "Dommages moitié sur réussite" pour les sauvegardes

### Carte de Dommages

- Deux modes d'application : "Ciblées" (cibles de l'attaque) et "Sélectionnées" (tokens sélectionnés manuellement sur la scène)
- Multiplicateurs individuels par cible : Soin, ×0, ×½, ×1, ×2
- Réduction de Dommages (RD) gérée individuellement par cible
- Bouton unique "Appliquer" pour traiter toutes les cibles en une seule action
- Les multiplicateurs et la RD sont automatiquement pré-sélectionnés en fonction du résultat de l'attaque (×2 sur critique, ×0 sur raté)
- Les choix de multiplicateurs et de RD sont conservés si le message est rafraîchi

### Effets et conditions

- Les effets additionnels d'une attaque sont désormais appliqués individuellement à chaque cible touchée
- Ajout du statut "Autre" pour les effets particuliers qui ne correspondent à aucun état existant

### Buff/Debuff

- Les Buff/Debuff peuvent désormais fonctionner avec uniquement des Statuts et/ou une Durée, sans nécessiter obligatoirement des Modificateurs de statistiques

### Cibles

- Le nombre de cibles "0" en mode Multiple signifie désormais un nombre de cibles illimité

### Visuel des cartes de chat

- Nouveau design des cartes d'attaque, de dommages et de sauvegarde avec l'image et le nom de l'objet utilisé en en-tête
- Sections dépliables pour les détails des jets et la liste des cibles
- Portraits circulaires et icônes colorées pour les résultats par cible

### Confidentialité

- Si un joueur fait un jet privé (whisper au MJ), le message de dommages associé hérite automatiquement de la même visibilité

### Options du système

- Suppression de l'option "Ne pas utiliser ni afficher la difficulté" — la difficulté est désormais toujours affichée (pour tout le monde ou uniquement au MJ)
- Suppression de l'option "Afficher les boutons de Dommages pour tout le monde" — remplacée par le nouveau système intégré de gestion des cibles
- L'option "Autoriser les joueurs à modifier les cibles" contrôle désormais l'accès aux contrôles de la carte de Dommages

### Bonus de compétence

- Le dialogue d'attaque propose de sélectionner des bonus de compétence applicables au jet
- Prise en compte des compétences pour les attaques basées sur les caractéristiques

## Corrections

- Correction du calcul des dommages temporaires : la Force de la cible est désormais correctement soustraite du total
- Correction de la double application des effets additionnels (always/critical + jet opposé)
- Correction de la formule invalide lorsque plusieurs modificateurs avec dés sont combinés
- Correction de l'info-bulle sur les boutons "jet opposé" qui affichait une valeur non traduite pour @atc, @atd et @atm
- Correction de la gestion de @Test depuis un journal dont la fenêtre a été détachée

# 2.0.2

## Corrections

- Corrige le retour à la ligne automatique manquant dans les descriptions

# 2.0.1

## Corrections

- Compatibilité V14 : game.settings.get("core", "rollMode") remplacé par game.settings.get("core", "messageMode")
- Corrige l'absence de scrollbar dans les journaux

# 2.0.0

- Compatibilité Foundry V14

# 1.6.5

## Améliorations

- Tooltip des formules dans le chat : les messages d'attaque et de dégâts affichent maintenant un tooltip sur la ligne de formule dans le footer, permettant au MJ de vérifier les formules utilisées par les joueurs (bonus, malus, capacités activées). ([#395](https://github.com/BlackBookEditions/foundry-co2/issues/395))

## Corrections

- Modificateurs Dé Bonus et Dé Malus pour les jets d'attaque : les modificateurs de type Dé Bonus/Malus ne s'appliquaient pas aux jets d'attaque. Trois causes corrigées : le dropdown de cible était vide sur les fiches de profil et de trait (filtre incorrect), le type d'attaque magique n'était pas reconnu (mismatch "magical" vs "magic"), et la formule d'attaque était écrasée par le tooltip avant la détection du type d'attaque.

# 1.6.4

## Corrections

- L'état affaibli donne maintenant un dé de malus pour les trois types d'attaque

# 1.6.3

## Corrections

- Modificateurs des actions activables avec conditions : pour les actions activables (temporaires ou non) possédant des conditions (ex : `isLearned`), les modificateurs n'étaient vérifiés que sur les conditions et ignoraient le flag `enabled`. Cela provoquait l'application permanente des bonus dès l'acquisition de la capacité (ex : bonus d'attaque et DM de Feinte actifs en permanence). Les conditions contrôlent désormais la visibilité du bouton, et `enabled` contrôle l'activation effective des modificateurs.

# 1.6.2

## Améliorations

- Fiche Personnage et Rencontre : ajout d'un bouton sur le portrait pour partager l'image avec tous les joueurs connectés (visible au survol)
- Fiche Personnage : les icônes de Peuple et de Profil dans l'en-tête sont cliquables pour ouvrir la fiche de l'objet correspondant, en mode Lecture comme en Écriture
- Fiche Personnage - Biographie : Taille et Langages sont affichés sur la même ligne dans la section Divers
- Fiche Personnage - Biographie : en mode Lecture, les blocs Publique et Privée de Biographie et Apparence ne sont affichés que s'ils contiennent du texte

## Corrections

- Conditions des actions d'équipement : les conditions (est possédé, est équipé, etc.) définies sur les actions d'un équipement sont maintenant évaluées lors de la collecte des modificateurs. Auparavant, seul le flag `enabled` était vérifié et les conditions étaient ignorées, ce qui empêchait les bonus conditionnels de s'appliquer aux jets de compétences.

# 1.6.1

## Corrections

- Le Groupe de joueurs est maintenant accessible uniquement au MJ

# 1.6.0

## Améliorations

- Info-bulles des bonus : les info-bulles listant des bonus (caractéristiques, combat, initiative, défense, critique, RD, PV, ressources) sont maintenant affichées en colonne au lieu d'être en ligne, pour une meilleure lisibilité.
- Transfert d'objets empilables : SHIFT + glisser-déposer permet de transférer une seule unité d'un objet empilable entre personnages ou rencontres. La quantité est décrémentée sur l'acteur source et incrémentée sur l'acteur cible. Sans SHIFT, le comportement reste inchangé (transfert complet).
- Nettoyage : suppression de 7 helpers Handlebars inutilisés (isPathProfile, isset, sum, getValueFromMartialTraining, buildItemTemplatePath, isActionable, isEnabled)
- Enricher @Test : dans le message de résultat du jet, les compétences demandées par le test (ex : histoire) sont maintenant affichées sous le nom de la caractéristique dans l'en-tête, au lieu d'être mélangées avec les compétences bonus sélectionnées dans la fenêtre de dialogue.
- Possibilité de faire un jet opposé depuis le dialogue de test de caractéristique. Un seul opposant pour l'instant. Si pas de cibles, tout le monde peut participer, sinon seuls les cibles le peuvent.
- Tooltip des bonus : les bonus de compétences utilisés dans le message de chat affichent le nom complet en info-bulle.
- Ajout d'un menu Groupe de joueurs pour visualiser les personnages des joueurs connectés. Un clic sur une entête de caractéristique demander un jet à tout le monde. un clic sur la valeur d'une caractéristique d'un personnage lui demande un jet.

## Corrections

- Fiche d'objet : correction d'un bug où appuyer sur ENTER après avoir modifié le nom d'un équipement supprimait la résolution de l'action
- Rencontres : correction des modificateurs de dommages avec formule de dés (ex : +1d6) qui étaient ignorés pour les attaques de rencontre (retournaient 0 au lieu de la formule)
- Fiche d'objet : la section "Propriétés (DEBUG)" dans l'onglet Actions/Effets n'est maintenant visible que si l'option DEBUG du système est activée

# 1.5.2

## Améliorations

- Points de chance : le bouton pour utiliser un point de chance (+10) est maintenant affiché même lorsque la difficulté n'est pas gérée. Il suffit que le personnage ait des points de chance et que ce ne soit pas un critique.
- Jet de chance : le message affiché dans le chat utilise maintenant la même mise en forme que les jets de caractéristique.

## Corrections

- Capacités de soin : correction de la consommation des points de mana qui n'était pas effectuée lors de l'activation d'un sort de soin

# 1.5.1

## Améliorations

- Ajout d'une durée 'instantanée' sur les effets supplémentaires pour appliquer un effet supplémentaire sans durée qui s'applique tout de suite. Attention : il convient pour des dommages ou des soins, mais si vous l'utilisez sur des statuts (ex : empoisonné) la durée ne sera plus gérée. Cette durée peut être activée hors combat.
- Effets supplémentaires : possibilité de choisir parmi les statuts à appliquer (issue [#163](https://github.com/BlackBookEditions/foundry-co2/issues/163))

## Corrections

- Tokens non-liés : correction de l'activation des actions pour les tokens non-liés à un acteur (les actions utilisaient l'acteur de base au lieu du syntheticActor du token)
- Resolver Buff/Debuff : correction du filtrage des modificateurs selon la cible. Les modificateurs avec apply="Soi-même" sont maintenant correctement appliqués quand la cible du Resolver est "Soi-même". Les modificateurs avec apply="Les Autres" ne s'appliquent plus à l'acteur source. Les modificateurs avec apply="Les Deux" s'appliquent correctement à la fois sur l'acteur source ET sur les cibles
- Résolution avec effet supplémentaire : la sélection des statuts n'est plus perdu lors du passage en mode Edition

# 1.5.0

## Améliorations

- Drop d'un action dans la hotbar : amélioration des différents raccourcis selon le type d'action
  | Type d'action │ Clic │ Alt+Clic │ Ctrl+Clic │ Shift+Clic │
  │ Temporaire (activable/désactivable)│ Activer/Désactiver │ - │ Chat │ Fiche │
  │ Attaque avec dommages (mêlée, distance, magique, sort) │ Attaque │ Dommages │ Chat │ Fiche │
  │ Attaque sans dommages │ Attaque │ - │ Chat │ Fiche │
  │ Autres (soin, buff, debuff, consommable, auto) │ Utiliser │ - │ Chat │ Fiche |
- Voies : possibilité de réorganiser l'ordre des voies par glisser-déposer dans l'onglet Voies
- Chat : SHIFT+clic sur le bouton d'envoi au chat envoie le message en mode public (visible par tous) au lieu du mode privé (MJ uniquement)
- Affichage du nombre d'actions configurées entre parenthèses dans l'onglet Actions/Effets des fiches d'objets (capacité, équipement, attaque). Le compteur ne s'affiche que si au moins une action est configurée.
- Ajout de deux nouveaux types de modificateurs d'attributs : "Récupération rapide" et "Récupération complète". Ces modificateurs permettent d'ajouter des bonus ou malus (incluant des formules de dés comme 1d4 ou 1d°) aux tests de récupération des points de vigueur.
- Changement d'image : lorsque l'image de base d'une fiche Personnage ou Rencontre est modifiée, l'image du token prototype est automatiquement mise à jour avec la même image.
- Modificateurs des Traits et Profils : harmonisation de l'interface des modificateurs avec celle des capacités et équipement. Les modificateurs ne s'appliquent qu'à soi-même.
- Jet de sauvegarde : affichage d'un ? avant le jet
- Onglet des actions : symbole d'une balance si c'est un test opposé (@oppose dans la difficulté)
- Ajout d'une option de resolver : Seuil de succès pour gérer les cas de succès d'attaque automatique au-delà d'une valeur de jet de dé. Ajout d'un déclencheur de resolver si le résultat est au-dessus du seuil de succès défini. Ajout d'une condition d'application d'effets supplémentaires via le dépassement du seuil de succès

## Corrections

- Mode Lecture des fiches d'objets : les champs de formulaire (input, select, checkbox) et les images sont maintenant correctement en lecture seule
- Jet de compétence : correction de l'affichage de la source des bonus pour les capacités. Affichage de la voie.
- Un effet additionnel n'est créé que s'il est actif
- Statut Immobilisé : ajout du dé malus aux tests d'attaque (en plus du blocage du déplacement déjà géré)

# 1.4.2

## Améliorations

- Les dommages ne sont pas lancés si la formule vaut 0

## Corrections

- Utilisation du point de chance sur un jet d'attaque
- Corrige une erreur sur la résolution de type jet opposé

# 1.4.1

## Corrections

- Les dommages n'étaient plus lancés en cas de succès au jet d'attaque. Par contre, ils sont lancés même si la formule vaut 0 (comme 0+0).
- Affichage du jet de sauvegarde avec le thème sombre

# 1.4.0

## Améliorations

- Refactoring global de la gestion des messages et de l'affichage dans le chat
- CustomEffects : amélioration infobulle et changement de la génération du nom des CustomEffects
- CustomEffects : Durée minimum à 1, cible aucune équivalente à cible unique, correction suppression
- Ajout d'une option de durée "illimité" sur le seffets supplémentaire qui peux maintenant s'activer hors combat et devra donc se supprimer manuellement. Permet des effets qui n'ont pas de notions de durée (issue [#355](https://github.com/BlackBookEditions/foundry-co2/issues/355))
- Ajout de l'affichage du résultat du jet opposé si on affiche la difficultée (issue [#329](https://github.com/BlackBookEditions/foundry-co2/issues/329))
- Ajout de la prise en charge d'un effet supplémentaire illimité et utilisable hors des combats
- Attaque automatique : affichage des cibles
- Ajout de l'affichage d'un message indiquant qui a lancé un buff/debuff sur quelles cibles (issue [#363](https://github.com/BlackBookEditions/foundry-co2/issues/363))
- Ajout de l'affichage de la fenêtre de jet de compétences si une attaque opposée s'oppose à un attribut du personnage (issue [#179](https://github.com/BlackBookEditions/foundry-co2/issues/179))
- Rencontre : le clic sur l'icône d'une attaque ouvre l'objet correspondant
- Rencontre : drag n drop des caractéristiques, des attaques et des actions dans la Hotbar
- Résolution d'attaque : si la formule de dommage n'est pas définie, l'icône de poing n'apparait pas dans la liste des actions, les dommages ne sont pas lancés, et il n'y a pas de messages avec 0 DM

## Corrections

- Correction d'un bug qui empêchait l'affichage de la fenêtre de jet de compétences en cas où le joueur avait été ciblé par un buff provenant d'un autre joueur et augmentant son jet de compétences (issue [#356](https://github.com/BlackBookEditions/foundry-co2/issues/356))
- Correction du drop d'un item depuis une rencontre vers un personnage
- Tooltip d'une action : Correction de l'affichage des modificateurs. Affiche la valeur au lieu de la formule
- Seuls les Effets actifs sont pris en compte lors du transfert
- Message d'attaque dans le chat : correction de l'affichage des options
- Correction d'un bug permetttait de mettre une valeur courante de PV, Mana, points de chance, dé de recup supérieur au max sur les personnage et les rencontres (issue [#210](https://github.com/BlackBookEditions/foundry-co2/issues/210))

# 1.3.1

## Améliorations

- Changement du logo de la pause (Merci Mystery Man From Outerspace)
- Messages de tchat : amélioration du CSS des compétences utilisées
- Journaux : les puces des listes sont des losanges
- Un équipement de sous-type Divers a maintenant la propriété Rechargeable
- Inventaire : Le bouton Augmenter la quantité n'est proposé que si l'équipement est empilable

## Corrections

- Personnage et adversaire : lors de la création par import de données, la source des actions est mise à jour

# 1.3.0

## Améliorations

- Ajout d'une infobulle précisant le calcul du critique dans la fenêtre d'attaque (issue [#222](https://github.com/BlackBookEditions/foundry-co2/issues/222))
- Ajout des compétences utilisées dans le message de tchat (issue [#257](https://github.com/BlackBookEditions/foundry-co2/issues/257))
- Voie : pour désapprendre une capacité, il faut que les capacités de rang supérieur aient été désapprises
- Capacité : le coût en charges peut être mis à 0 au niveau de l'action (issue [#339](https://github.com/BlackBookEditions/foundry-co2/issues/339))
- Prise en compte du dé bonus pour une caractéristique supérieure
- Prise en compte du dé malus pour l'état préjudiciable Affaibli
- Ajout des Effets d'état (statusEffects, visibles depuis le token) dans la partie Etats de la sidebar
- Equipement : Le changement de sous-type réinitialise tous les champs de Type d'équipement, Propriétés et Usage
- Tri des actions sur l'écran principal : Tri par défaut par nom, tri par rang de capacité, tri par type, tri par temps d'action

## Corrections

- Corrige un bug qui pouvait empêcher l'ouverture d'une fiche de personnage qui avait un effet lui infligeant des dommages périodiques en combat
- Corrige un bug qui empêchait le calcul d'une difficulté s'il y avait une formule dedans (ex : 10 + 1) (issue [#335](https://github.com/BlackBookEditions/foundry-co2/issues/335))
- Correction de la formule des dommages dans le cas du dé évolutif (issue [#341](https://github.com/BlackBookEditions/foundry-co2/issues/341))
- Correction des statusEffects : Immobilisé, Paralysé et affaibli
- Correction de la vision des rencontres qui à la création avaient la vision activée par défaut (issue [#347](https://github.com/BlackBookEditions/foundry-co2/issues/347))
- Rencontre : correction de l'affichage de la portée de l'attaque (issue [#352](https://github.com/BlackBookEditions/foundry-co2/issues/352))

# 1.2.1

## Corrections

- Les cases à cocher des propriétés d'une capacité ne sont plus perdues lors de l'édition quand on est pas en mode DEBUG

# 1.2.0

## Améliorations

- Empêche la suppression dans le cas où l'objet est possédé par un acteur
- La case Apprise d'une capacité est modifiable uniquement en mode Edition, par un MJ, et si l'option Debug est activée (issue [#325](https://github.com/BlackBookEditions/foundry-co2/issues/325))
- La case Equipé d'un équipement est modifiable uniquement en mode Edition, par un MJ, et si l'option Debug est activée
- Capacité et Equipement : pour le modifier d'une action, la saisie d'un dé (dx ou Dx) n'est possible que pour les dommages
- Durée des effets supplémentaires : Ajout d'une option 'cobmat' qui fait durer l'effet tout le long du combat. Les effets sont dorénavant automatiquement supprimés lorsque le combat est terminé par le MJ.

## Corrections

- Effets supplémentaires : correction de la gestion de la durée (issue [#320](https://github.com/BlackBookEditions/foundry-co2/issues/320))

# 1.1.0

## Améliorations

- Profil : Editer une voie, Trait : Editer une voie et Editer une capacité
- Récupération complète : gestion du cas où le DR est déjà au max et du cas particulier de DR max à 0
- Modificateur de type Combat et sous-type Dommages : possibilités de saisir un dé (1d6, 1d4°, etc...)
- Onglet Inventaire : possibilité d'augmenter ou diminuer la quantité d'objets ou de charges/ressources
- Correction sur les objets et acteurs de tous les champs qui étaient éditables alors que la fiche était en lecture seule
- Gestion des droits Limité et Observateur pour les acteurs et les objets

## Corrections

- Correction d'un critique lorsque le total est inférieur à la difficulté

# 1.0.9

- Correction des id des flags (suite changement id)

# 1.0.8

- Modifiers : correction de l'évaluation pour des formules plus complexes
- Correction de la clé du système pour les statistiques
- Amélioration pour permettre l'édition de l'image des acteurs par le module Tokenizer

# 1.0.7

- Amélioration de la qualité de l'image du logo
- Correction de la suppression des capacités liées (issue [#313](https://github.com/BlackBookEditions/foundry-co2/issues/313))
- Correction des settings (suite changement id)

# 1.0.6

- Correctif sur les liens des compendiums

# 1.0.5

- Diverses corrections suite au changement d'id

# 1.0.2

- Correction du lien vers l'image (suite changement id)

# 1.0.1

- Changement de l'id du package Foundry
- Correction du nom de fichier d'une image (par rapport aux Status Effects) (issue 311)
- Ajout du déploiement automatique

# 1.0.0

- Sortie officielle du système
