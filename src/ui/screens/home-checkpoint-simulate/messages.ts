/**
 * French messages of the home / checkpoint / "Can I afford it?" screens. Texts are the mockups' texts; the few
 * that the mockups do not contain (errors, empty states, the delete confirmation) are marked "added".
 */
export const homeCheckpointSimulateFr = {
  // Shared
  'hcs.back.home': 'Accueil',
  'hcs.back.curve': 'Courbe',
  'hcs.back.simulate': 'Simuler',
  'hcs.onDay': 'le {date}',
  'hcs.perDay': 'par jour',
  'hcs.update': 'Mettre à jour mon solde',
  'hcs.canIAfford': 'Puis-je me le permettre ?',
  'hcs.incomeWord.base': 'salaire',
  'hcs.incomeWord.other': 'revenu',
  'hcs.ago.today': 'aujourd’hui',
  'hcs.ago.yesterday': 'hier',
  'hcs.ago.one': 'il y a {count} jour',
  'hcs.ago.other': 'il y a {count} jours',
  'hcs.noBalance.title': 'Indiquez votre solde réel', // added: no checkpoint at all
  'hcs.noBalance.body': 'Sans solde, GIGI ne peut pas encore prévoir la suite.',

  // Home
  'hcs.home.todayLink': 'Aujourd’hui',
  'hcs.home.overdraft': 'Découvert prévu avant le {income} du {date}',
  'hcs.home.riskBadge': 'Mois à risque ›',
  'hcs.home.noRisk': 'Aucun mois à risque',
  'hcs.home.lowPoint': 'Point le plus bas',
  'hcs.home.months.beforeSalary': 'Ce qui reste avant chaque salaire',
  'hcs.home.months.lowest': 'Le plus bas de chaque mois',
  'hcs.home.months.sub': '{count} mois à venir',
  'hcs.home.months.none': 'Le plus juste : {amount} en {month}.',
  'hcs.home.months.rising': 'Le plus juste : {amount} en {month}. Ensuite, ça remonte.',
  'hcs.home.months.falling': 'En baisse : de {first} à {amount} en {month}.',
  'hcs.home.months.one': '{month} : {amount} le {date}',
  'hcs.home.months.label': 'Solde le plus bas de chaque mois : {list}.',
  'hcs.home.months.labelEstimate':
    'Solde le plus bas de chaque mois, estimé sans les dépenses non suivies : {list}.',
  'hcs.home.seeCurve': 'Voir la courbe ›',
  'hcs.home.estimateSeeCurve': 'Estimation · Voir la courbe ›',
  'hcs.home.estimateChip': 'Estimation',
  // added: in-app monthly reminder (not in the mockups)
  'hcs.home.savings.title': 'Épargne possible',
  'hcs.home.savings.next': '{amount} le {date}',
  'hcs.home.savings.usual': 'Votre montant habituel passe sans problème.',
  'hcs.home.savings.lowered': 'Au lieu de {amount}, pour garder une marge avant la prochaine paie.',
  'hcs.home.invite.title': 'Fixez une enveloppe de vie courante',
  'hcs.home.invite.action': 'Fixer',
  'hcs.home.invite.dismiss': 'Fermer',
  'hcs.home.reminder': 'C’est le moment de mettre à jour votre solde.',
  'hcs.home.reminderAction': 'Mettre à jour',
  'hcs.home.staleBalance': 'Dernier solde {ago} : les prévisions s’éloignent.',
  'hcs.home.staleBalanceAction': 'Mettre à jour',
  'hcs.home.staleBackup': 'Dernière sauvegarde {ago}.',
  'hcs.home.staleBackupAction': 'Sauvegarder',
  'hcs.home.estimate.title': 'Estimation sans dépenses non suivies.',
  'hcs.home.estimate.body': 'Dès que vous indiquerez votre solde réel, GIGI affinera ce chiffre.',
  'hcs.home.askBalance.title': 'Indiquez votre solde réel',
  'hcs.home.askBalance.body':
    'Dix secondes suffisent. GIGI en déduira ce que vous dépensez sans le noter.',

  // Today
  'hcs.today.title': 'Aujourd’hui',
  // No full stop after a date: a short month name already ends with one.
  'hcs.today.left': 'Il vous reste',
  'hcs.today.until': 'à dépenser jusqu’au {income} du {date}',
  'hcs.today.untilNone': 'à dépenser sur les 12 prochains mois', // added: no later income
  'hcs.today.perDay': 'Soit environ {amount} par jour, d’après votre solde du {date}',
  'hcs.today.basis': 'D’après votre solde du {date}',
  'hcs.today.detail': 'Voir le détail', // added
  'hcs.today.detailHide': 'Masquer le détail', // added
  'hcs.today.detail.balance': 'Solde du jour',
  'hcs.today.detail.balanceEstimated': 'Solde du jour (estimé)',
  'hcs.today.detail.charges': 'Charges et épargne à venir',
  'hcs.today.detail.minBalance': 'Marge de sécurité',
  'hcs.today.detail.left': 'Reste à dépenser',
  'hcs.today.detail.variable': 'dont dépenses courantes prévues',
  'hcs.today.detail.untracked': 'dont vie courante',
  'hcs.today.detail.spare': 'dont en plus de vos prévisions',
  'hcs.today.detail.short': 'manque pour tenir vos prévisions',
  'hcs.today.notEstimated':
    'Vos dépenses non suivies ne sont pas encore estimées : une partie de ce montant y passera.', // added
  'hcs.today.belowMinimum':
    'Vos dépenses prévues dépassent ce montant : votre solde passerait sous votre marge de sécurité le {date}', // added
  'hcs.today.endOfMonth': 'Fin de mois',
  'hcs.today.lowPoint': 'Point le plus bas',
  'hcs.today.upcoming': 'Prochaines échéances',
  'hcs.today.noUpcoming': 'Aucune échéance prévue.', // added

  // Curve
  'hcs.curve.lastBalance': 'Dernier solde : {date}',
  'hcs.curve.title': 'Courbe de trésorerie',
  'hcs.curve.period': 'Période affichée',
  'hcs.curve.months': '{count} mois',
  'hcs.curve.dateLabel': 'Date',
  'hcs.curve.cursor': 'Date du curseur',
  'hcs.curve.cursorValue': '{date} : solde de {amount}{zone}',
  'hcs.curve.belowZero': ', sous zéro',
  'hcs.curve.isLowest': ', point le plus bas', // added
  'hcs.curve.label':
    'Courbe de trésorerie sur {count} mois. Le curseur est au {date} : solde de {amount}{zone}.',
  'hcs.curve.risky': 'Mois à risque',
  'hcs.curve.riskyLow': 'Point le plus bas : {amount} le {date}',
  'hcs.curve.badge.zero': 'Sous zéro',
  'hcs.curve.badge.threshold': 'Sous le seuil', // added: below the safety minimum but not below zero
  'hcs.curve.safety': 'Seuil {amount}', // added: the safety minimum line when the zero line is off the chart
  'hcs.curve.noOther': 'Aucun autre mois à risque sur {count} mois.',
  'hcs.curve.none': 'Aucun mois à risque sur {count} mois.',
  'hcs.curve.empty': 'Indiquez un solde pour voir la courbe.', // added

  // Risky month
  'hcs.risky.badge': 'Mois à risque',
  'hcs.risky.lowPoint': 'Point le plus bas',
  'hcs.risky.captionBefore': 'le {date}, juste avant le {income} du {incomeDate}',
  'hcs.risky.captionLater': 'le {date}, avant le {income} du {incomeDate}',
  'hcs.risky.captionPlain': 'le {date}',
  'hcs.risky.why': 'Pourquoi ce mois est à risque',
  'hcs.risky.whyOk': 'Détail de ce mois', // added: the month is not at risk
  'hcs.risky.balanceOn': 'Solde du {date}',
  'hcs.risky.charges': 'Prélèvements restants',
  'hcs.risky.untracked': 'Dépenses non suivies ({days} j)',
  'hcs.risky.incomeOne': '{label} du {date}',
  'hcs.risky.incomeMany': 'Revenus attendus',
  'hcs.risky.closed': 'Écart des mois clôturés', // added: closed months re-base the curve
  'hcs.risky.marker': '{amount} le {day}',
  'hcs.risky.basis': 'Calcul basé sur {amount} par jour de dépenses non suivies.',
  'hcs.risky.noBasis': 'Aucune dépense non suivie n’est encore estimée : résultat moins fiable.', // added
  'hcs.risky.label': 'Solde de {month} : il descend à {amount} le {date}.',
  'hcs.risky.notFound': 'Ce mois n’est pas dans la période prévue.', // added

  // Checkpoint
  'hcs.checkpoint.title': 'Mon solde',
  'hcs.checkpoint.intro':
    'Quel est le solde de votre compte en ce moment ? Regardez-le dans votre appli bancaire.',
  'hcs.checkpoint.field': 'Solde actuel',
  'hcs.checkpoint.minus': 'Signe moins',
  'hcs.checkpoint.erase': 'Effacer',
  'hcs.checkpoint.comma': 'Virgule',
  'hcs.checkpoint.today': 'Aujourd’hui · {date}',
  'hcs.checkpoint.edit': 'Modifier',
  'hcs.checkpoint.dateTitle': 'Date du solde',
  'hcs.checkpoint.previousMonth': 'Mois précédent',
  'hcs.checkpoint.nextMonth': 'Mois suivant',
  'hcs.checkpoint.negativeHint': 'Un solde négatif est possible : utilisez la touche « − ».',
  'hcs.checkpoint.recent':
    'Votre dernier solde date d’{ago}. Il sera pris en compte avec le suivant.',
  'hcs.checkpoint.validate': 'Valider mon solde',
  'hcs.checkpoint.errorEmpty': 'Saisissez un montant.', // added
  'hcs.checkpoint.sameDay': 'Vous avez déjà un solde à cette date : il sera remplacé par celui-ci.', // added
  'hcs.checkpoint.exceptionalAdd': 'Ajouter une dépense exceptionnelle',
  'hcs.checkpoint.exceptionalField': 'Dépense exceptionnelle',
  'hcs.checkpoint.exceptionalHint':
    'Un achat hors du quotidien (réparation, voyage…) : il n’est pas compté dans votre rythme de dépenses.',
  'hcs.checkpoint.exceptionalRemove': 'Retirer la dépense exceptionnelle',
  'hcs.checkpoint.errorFuture': 'Choisissez une date qui n’est pas dans le futur.', // added

  // Operations the bank may not have counted yet (not in the mockups)
  'hcs.pending.title': 'Déjà passé sur votre compte ?',
  'hcs.pending.intro':
    'Ces opérations étaient prévues ces derniers jours. Regardez si votre banque les a comptées.',
  'hcs.pending.due': 'Date prévue : {date}',
  'hcs.pending.dueToday': 'Date prévue : aujourd’hui, {date}',
  'hcs.pending.dueYesterday': 'Date prévue : hier, {date}',
  'hcs.pending.question': '{label} : déjà passé ?',
  'hcs.pending.yes': 'Oui',
  'hcs.pending.no': 'Pas encore',
  'hcs.pending.allDone': 'Tout est déjà passé',
  'hcs.pending.deducted': '{amount} encore à débiter, déjà déduits',
  'hcs.pending.toPay': '{amount} encore à débiter',
  'hcs.pending.toReceive': '{amount} encore à recevoir',
  'hcs.pending.save': 'Enregistrer',

  // Confirm
  'hcs.confirm.title': 'Ce solde est-il correct ?',
  'hcs.confirm.body':
    'Il est très différent de ce que GIGI attendait. Une faute de frappe est vite arrivée.',
  'hcs.confirm.expected': 'Solde attendu',
  'hcs.confirm.entered': 'Solde saisi',
  'hcs.confirm.gap': '{amount} d’écart',
  'hcs.confirm.note':
    'Si ce montant est juste, GIGI l’utilisera tel quel. Vous pouvez aussi le corriger.',
  'hcs.confirm.exceptional': 'Il y a eu une dépense exceptionnelle',
  'hcs.confirm.exceptionalField': 'Montant exceptionnel',
  'hcs.confirm.yes': 'Oui, ce solde est correct',
  'hcs.confirm.no': 'Non, je corrige',

  // Saved
  'hcs.saved.title': 'Solde enregistré',
  'hcs.saved.summary': '{amount} au {date}',
  'hcs.saved.learned': 'Ce que GIGI a appris',
  'hcs.saved.spoken': 'Dépenses non suivies estimées : {amount} par jour',
  'hcs.saved.explain':
    'de dépenses non suivies : petits achats, cafés, imprévus. Elles sont déjà comprises dans vos prévisions.',
  'hcs.saved.notEstimated':
    'Aucune dépense non suivie n’est encore estimée : saisissez un second solde dans un mois.',
  'hcs.saved.recentTitle': 'Pris en compte avec le suivant', // brief 4.2: saved less than 7 days after the previous one
  'hcs.saved.recentBody':
    'Ce solde est à moins de 7 jours du précédent : GIGI le regroupe avec votre prochain solde pour mesurer vos dépenses non suivies.', // added
  'hcs.saved.disabled': 'La provision des dépenses non suivies est désactivée dans les réglages.', // added
  'hcs.saved.envelopeSpent': 'Ce mois : {spent} dépensés sur {budget}',
  'hcs.saved.envelopeLeft': 'Il reste',
  'hcs.saved.envelopeOver': 'Dépassé de',
  'hcs.saved.envelopeDays': 'pour {count} jours',
  'hcs.saved.envelopeDay': 'pour 1 jour',
  'hcs.saved.envelopePerDay': 'soit {amount} par jour',
  'hcs.saved.envelopeBar': 'Enveloppe de vie courante dépensée',
  'hcs.saved.envelopeSpoken':
    'Vie courante ce mois : {spent} dépensés sur {budget}. {state} {left}.',
  'hcs.saved.envelopeNote':
    'Une dépense isolée entre deux soldes est étalée sur la période. Déclarez-la en exceptionnel pour la sortir.',
  'hcs.saved.exceptional': 'dont {amount} d’exceptionnel, non comptés',
  'hcs.saved.history': 'Historique de vos soldes',
  'hcs.saved.editLabel': 'Modifier le solde du {date}',
  'hcs.saved.deleteLabel': 'Supprimer le solde du {date}',
  'hcs.saved.forecast': 'Voir mes prévisions',
  'hcs.saved.deleteTitle': 'Supprimer ce solde ?', // added
  'hcs.saved.deleteBody':
    'Les prévisions sont recalculées sans ce solde. Les mois clôturés ne changent pas.', // added
  'hcs.saved.deleteConfirm': 'Supprimer', // added
  'hcs.saved.keepOne': 'Gardez au moins un solde : sans lui, GIGI ne peut pas prévoir la suite.', // added

  // Simulate
  'hcs.sim.title': 'Puis-je me le permettre ?',
  'hcs.sim.frequency': 'Fréquence de la dépense',
  'hcs.sim.once': 'Une fois',
  'hcs.sim.monthly': 'Chaque mois',
  'hcs.sim.spread': 'Étalé',
  'hcs.sim.amount': 'Montant',
  'hcs.sim.date': 'Date',
  'hcs.sim.dateTitle': 'Date de la dépense',
  'hcs.sim.yes': 'Oui',
  'hcs.sim.tight': 'Oui, mais juste',
  'hcs.sim.no': 'Non',
  'hcs.sim.lowest': 'Plus bas :',
  'hcs.sim.curveLabel.yes':
    'Deux courbes du {from} au {to}. Avec l’achat, le solde reste nettement au-dessus de zéro.',
  'hcs.sim.curveLabel.tight':
    'Deux courbes du {from} au {to}. Avec l’achat, le solde descend à {amount} le {date}, juste au-dessus de zéro.',
  'hcs.sim.curveLabel.no':
    'Deux courbes du {from} au {to}. Sans l’achat, le solde reste au-dessus du seuil. Avec l’achat, il descend à {amount} le {date}.',
  'hcs.sim.axisIncome': '{date} · {income}',
  'hcs.sim.legendWithout': 'Sans l’achat',
  'hcs.sim.legendWith': 'Avec l’achat',
  'hcs.sim.legendWithSpread': 'Avec l’achat étalé',
  'hcs.sim.comfort1': 'Votre solde reste',
  'hcs.sim.comfort2': 'confortablement positif',
  'hcs.sim.comfort3': 'tout au long de la période.',
  'hcs.sim.passesFrom': 'Ça passe à partir du',
  'hcs.sim.neverPasses': 'Ça ne passe à aucune date jusqu’au {date}.', // added
  'hcs.sim.outOfRange':
    'Cet achat dépasse la période prévue, qui s’arrête le {date}. Choisissez une date plus proche ou mettez votre solde à jour.', // added
  'hcs.sim.movedTo': 'Compté le {date}, le lendemain de votre dernier solde.', // added
  'hcs.sim.noBalance': 'Indiquez d’abord votre solde réel pour voir le verdict.', // added
  'hcs.sim.tightHint': 'Marge faible : un imprévu suffirait à passer sous zéro.',
  'hcs.sim.spreadButton': 'Étaler l’achat',
  'hcs.advice.title': 'Pour que ça passe', // added
  'hcs.advice.spread': 'Étaler sur {count} mois', // added
  'hcs.advice.spreadSub': '{amount} par mois', // added
  'hcs.advice.spreadSubApprox': 'environ {amount} par mois', // added
  'hcs.advice.later': 'Acheter le {date}', // added
  'hcs.advice.laterSub': 'Même achat, plus tard', // added
  'hcs.advice.tightNote': 'Oui, mais juste', // added
  'hcs.sim.savingsCut': 'Compte tenu de {amount} d’épargne en moins sur la période.',
  'hcs.sim.basisChosen':
    'Calcul basé sur le reste de votre enveloppe de vie courante : {amount} par jour de dépenses non suivies.',
  'hcs.sim.basis': 'Calcul basé sur {amount} par jour de dépenses non suivies.',
  'hcs.sim.unreliable.title': 'Résultat moins fiable.',
  'hcs.sim.unreliable.body':
    'Aucune dépense non suivie n’est encore estimée : saisissez un second solde dans un mois.',
  'hcs.sim.unreliable.disabled':
    'La provision des dépenses non suivies est désactivée dans les réglages.', // added
  'hcs.sim.addItem': 'Ajouter comme poste',
  'hcs.sim.help.title': 'Comment lire le verdict',
  'hcs.sim.help.body':
    'Votre solde le plus bas des 12 prochains mois est comparé à votre seuil de sécurité : « Oui », « Oui, mais juste » ou « Non ».',
  'hcs.sim.maxToday': 'Jusqu’à {amount} passent aujourd’hui.',
  'hcs.sim.maxOn': 'Jusqu’à {amount} passent le {date}.',
  'hcs.sim.maxNone': 'Aucun montant ne passe à cette date : le solde est trop près du seuil.',
  'hcs.sim.quick': 'Choix rapides',
  'hcs.sim.spreadNeedsAmount': 'Saisissez d’abord un montant.', // added

  // Spread
  'hcs.spread.title': 'Étaler l’achat',
  'hcs.spread.intro': 'Achat de {amount} le {date} réparti en mensualités égales.',
  'hcs.spread.count': 'Nombre de mensualités',
  'hcs.spread.monthsUnit': 'mois',
  'hcs.spread.installments': '{count} mensualités de',
  'hcs.spread.installmentsApprox': '{count} mensualités d’environ', // added: the cents do not divide evenly
  'hcs.spread.curveLabel':
    'Avec un étalement sur {count} mois, le solde descend à {amount} le {date}.',
  'hcs.spread.add': 'Ajouter comme poste étalé',
} as const;
