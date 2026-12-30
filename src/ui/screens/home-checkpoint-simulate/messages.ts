/**
 * French messages of the home / checkpoint / "Can I afford it?" screens. Texts are the mockups' texts; the few
 * that the mockups do not contain (errors, empty states, the delete confirmation) are marked "added".
 */
export const homeCheckpointSimulateFr = {
  // Shared
  'hcs.back.home': 'Accueil',
  'hcs.back.simulate': 'Simuler',
  'hcs.update': 'Mettre à jour mon solde',
  'hcs.canIAfford': 'Puis-je me le permettre ?',
  'hcs.incomeWord.base': 'salaire',
  'hcs.incomeWord.other': 'revenu',
  'hcs.ago.today': 'aujourd’hui',
  'hcs.ago.yesterday': 'hier',
  'hcs.ago.one': 'il y a {count} jour',
  'hcs.ago.other': 'il y a {count} jours',
  'hcs.noBalance.title': 'Indiquez votre solde réel', // added: no checkpoint at all
  'hcs.noBalance.body': 'Sans solde, GIGI ne peut pas dire ce qu’il vous reste pour vivre.',

  // What is left to live on: the headline of the home screen, also shown after a balance is entered
  'hcs.living.left': 'Il vous reste',
  'hcs.living.short': 'Il vous manque',
  'hcs.living.until': 'pour vivre jusqu’au {income} du {date}',
  'hcs.living.untilLatest': 'pour vivre jusqu’au {income}, au plus tard le {date}',
  'hcs.living.waiting': 'en attendant le {income}',
  'hcs.living.untilNone': 'pour vivre pendant les 12 prochains mois',
  'hcs.living.shortUntil': 'pour payer ce qui est prévu avant le {income} du {date}',
  'hcs.living.shortUntilLatest':
    'pour payer ce qui est prévu avant le {income}, au plus tard le {date}',
  'hcs.living.shortWaiting': 'pour payer ce qui est prévu en attendant le {income}',
  'hcs.living.shortUntilNone': 'pour payer ce qui est prévu dans les 12 prochains mois',
  'hcs.living.perDay': '{amount} par jour',
  'hcs.living.days.one': 'encore {count} jour',
  'hcs.living.days.other': 'encore {count} jours',
  'hcs.living.total': 'Reste pour vivre',
  'hcs.living.missing': 'Manque',
  'hcs.living.reimbursement': 'Remboursement · {label}',

  // Home
  'hcs.home.from.detail': 'Voir le détail ›',
  'hcs.home.from.balance': 'Solde du {date}',
  // One line under the headline: "Solde du 27 déc. : 1 975 € − 887 € de charges"
  'hcs.home.sum.balance': 'Solde du {date} : {amount}',
  'hcs.home.sum.income': '{amount} de revenus',
  'hcs.home.sum.charges': '{amount} de charges',
  'hcs.home.sum.savings': '{amount} d’épargne',
  'hcs.home.sum.minBalance': '{amount} de solde minimum',
  'hcs.home.upcoming.title': 'À venir',
  'hcs.home.upcoming.titleLate': 'À venir, même sans salaire',
  'hcs.home.upcoming.waits': 'À payer',
  'hcs.home.upcoming.withPay': 'Au {income}',
  'hcs.home.upcoming.payments': '{count} paiements',
  'hcs.home.upcoming.today': 'Aujourd’hui',
  'hcs.home.upcoming.others': 'Puis {count} autres',
  'hcs.home.upcoming.none': 'Aucune opération prévue d’ici là.',
  'hcs.home.from.minBalance': 'Solde minimum de sécurité',
  'hcs.home.from.old': 'Vos dépenses depuis ne sont pas comptées.',
  'hcs.home.next.title': 'Les mois suivants',
  'hcs.home.next.perMonth': 'par mois',
  'hcs.home.next.perMonthShort': 'manquent par mois',
  'hcs.home.next.after': 'pour vivre, après {charges} de charges',
  'hcs.home.next.afterWithSavings': 'pour vivre, après {charges} de charges et {savings} d’épargne',
  'hcs.home.next.short': 'Vos revenus ne couvrent pas {charges} de charges.',
  'hcs.home.next.shortWithSavings':
    'Vos revenus ne couvrent pas {charges} de charges et {savings} d’épargne.',
  'hcs.home.next.tight': 'Plus serré : {month}',
  'hcs.home.next.risk': 'Mois à risque : {month}',
  'hcs.home.next.riskCount': '{count} mois à risque en tout',
  'hcs.home.next.reason': '{label}, {amount}',
  'hcs.home.reminder': 'C’est le moment de mettre à jour votre solde.',
  'hcs.home.reminderAction': 'Mettre à jour',
  'hcs.home.staleBalance': 'Dernier solde {ago} : mettez-le à jour.',
  'hcs.home.staleBalanceAction': 'Mettre à jour',
  'hcs.home.staleBackup': 'Dernière sauvegarde {ago}.',
  'hcs.home.staleBackupAction': 'Sauvegarder',

  // An income without a fixed day: the card of the home screen, then the sheet that says it arrived
  'hcs.home.pay.title': 'Votre {income} est arrivé ?',
  'hcs.home.pay.between': 'Attendu entre le {from} et le {to}',
  'hcs.home.pay.late.one': '{income} en retard de {count} jour',
  'hcs.home.pay.late.other': '{income} en retard de {count} jours',
  'hcs.home.pay.latest':
    'Il était attendu au plus tard le {date} et n’est pas compté tant qu’il n’est pas là.',
  'hcs.home.pay.waiting': 'Ce que vous payez avec lui attend aussi.',
  'hcs.home.pay.action': 'Il est arrivé',
  'hcs.pay.title': '{income} : c’est arrivé',
  'hcs.pay.day': 'Quel jour ?',
  'hcs.pay.yesterday': 'Hier',
  'hcs.pay.otherDay': 'Autre jour',
  'hcs.pay.amount': 'Montant reçu',
  'hcs.pay.inBalance': 'Votre solde du {date} ({amount}) compte déjà ce {income} ?',
  'hcs.pay.inBalanceLabel': 'Déjà compté dans le solde',
  'hcs.pay.notInBalance': 'Non',
  'hcs.pay.with': 'Payé avec lui',
  'hcs.pay.withHint': 'Décochez ce qui n’est pas encore parti : ce sera toujours à payer.',
  'hcs.pay.save': 'Confirmer',
  'hcs.pay.errorAmount': 'Saisissez un montant supérieur à zéro.',
  'hcs.pay.errorSave': 'L’enregistrement a échoué. Rien n’a été modifié.',

  // Everything behind the headline, one operation per line
  'hcs.today.title': 'Le détail jusqu’au prochain revenu',
  'hcs.today.later': 'Ensuite, avant ce revenu',
  'hcs.today.laterNote':
    'Ces opérations sont couvertes par un revenu prévu entre-temps : elles ne changent pas ce qu’il vous reste.',
  'hcs.today.none': 'Aucune opération prévue d’ici là.',

  // One of the coming months
  'hcs.month.risk': 'Mois à risque',
  'hcs.month.left': 'Pour vivre',
  'hcs.month.leftNote': 'une fois les charges et l’épargne payées',
  'hcs.month.shortNote': 'pour payer les charges et l’épargne de ce mois',
  'hcs.month.notFound': 'Ce mois n’est pas dans la période prévue.',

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
  'hcs.checkpoint.validate': 'Valider mon solde',
  'hcs.checkpoint.errorEmpty': 'Saisissez un montant.', // added
  'hcs.checkpoint.sameDay': 'Vous avez déjà un solde à cette date : il sera remplacé par celui-ci.', // added
  'hcs.checkpoint.errorFuture': 'Choisissez une date qui n’est pas dans le futur.', // added

  // Operations the bank may not have counted yet (not in the mockups)
  'hcs.pending.title': 'Déjà passé sur votre compte ?',
  'hcs.pending.intro':
    'Ces opérations étaient prévues ces derniers jours. Regardez si votre banque les a comptées.',
  'hcs.pending.due': 'Date prévue : {date}',
  'hcs.pending.between': 'Attendu entre le {from} et le {to}',
  'hcs.pending.withPay': 'Payé avec le {income}',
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
    'Il est très différent de ce que donnent vos revenus et vos charges. Une faute de frappe est vite arrivée.',
  'hcs.onDay': 'le {date}',
  'hcs.confirm.expected': 'Attendu, hors quotidien',
  'hcs.confirm.entered': 'Solde saisi',
  'hcs.confirm.gap': '{amount} d’écart',
  'hcs.confirm.note':
    'Si ce montant est juste, GIGI l’utilisera tel quel. Vous pouvez aussi le corriger.',
  'hcs.confirm.yes': 'Oui, ce solde est correct',
  'hcs.confirm.no': 'Non, je corrige',

  // Saved
  'hcs.saved.title': 'Solde enregistré',
  'hcs.saved.summary': '{amount} au {date}',
  'hcs.saved.history': 'Historique de vos soldes',
  'hcs.saved.editLabel': 'Modifier le solde du {date}',
  'hcs.saved.deleteLabel': 'Supprimer le solde du {date}',
  'hcs.saved.home': 'Voir mon accueil',
  'hcs.saved.deleteTitle': 'Supprimer ce solde ?', // added
  'hcs.saved.deleteBody':
    'Les chiffres sont recalculés sans ce solde. Les mois clôturés ne changent pas.', // added
  'hcs.saved.deleteConfirm': 'Supprimer', // added
  'hcs.saved.keepOne': 'Gardez au moins un solde : sans lui, GIGI ne peut rien calculer.', // added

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
  'hcs.sim.no': 'Non',
  'hcs.sim.left.current':
    'Il vous resterait {amount} jusqu’au {income} du {date}, soit {perDay} par jour au lieu de {before}.',
  'hcs.sim.left.currentLate': 'Il vous resterait {amount} en attendant le {income}.',
  'hcs.sim.left.currentNoPay': 'Il vous resterait {amount} pour les 12 prochains mois.',
  'hcs.sim.left.month': 'Il vous resterait {amount} pour vivre en {month}, au lieu de {before}.',
  'hcs.sim.left.fromMonth':
    'Il vous resterait {amount} par mois à partir de {month}, au lieu de {before}.',
  'hcs.sim.left.fromMonthCount':
    'Il vous resterait {amount} par mois pendant {count} mois à partir de {month}, au lieu de {before}.',
  'hcs.sim.left.then': 'Puis {amount} par mois au lieu de {before}.',
  'hcs.sim.left.thenCount': 'Puis {amount} par mois au lieu de {before}, pendant {count} mois.',
  'hcs.sim.left.thenOne': 'Puis {amount} le mois suivant au lieu de {before}.',
  'hcs.sim.missing.current':
    'Même sans rien dépenser d’autre, il manquerait {amount} avant le {income} du {date}.',
  'hcs.sim.missing.currentLate':
    'Même sans rien dépenser d’autre, il manquerait {amount} en attendant le {income}.',
  'hcs.sim.missing.currentNoPay':
    'Même sans rien dépenser d’autre, il manquerait {amount} dans les 12 prochains mois.',
  'hcs.sim.missing.every': 'Même sans rien dépenser d’autre, il manquerait {amount} chaque mois.',
  'hcs.sim.missing.month': 'Même sans rien dépenser d’autre, il manquerait {amount} en {month}.',
  'hcs.sim.missing.covered': 'Votre découvert autorisé couvrirait ce manque.',
  'hcs.sim.bar.purchase': 'Achat {amount}',
  'hcs.sim.bar.installment': 'Mensualité {amount}',
  'hcs.sim.bar.installments': 'Mensualités {amount}',
  'hcs.sim.bar.left': 'Reste {amount}',
  'hcs.sim.bar.missing': 'Manque {amount}',
  'hcs.sim.outOfRange': 'GIGI ne regarde pas après le {date}. Choisissez une date plus proche.', // added
  'hcs.sim.movedTo': 'Compté le {date}, le lendemain de votre dernier solde.', // added
  'hcs.sim.noBalance': 'Indiquez d’abord votre solde réel pour voir le verdict.', // added
  'hcs.advice.title': 'Pour que ça passe', // added
  'hcs.advice.spread': 'Étaler sur {count} mois', // added
  'hcs.advice.spreadSub': '{amount} par mois', // added
  'hcs.advice.spreadSubApprox': 'environ {amount} par mois', // added
  'hcs.advice.pay': 'Attendre le {income} du {date}', // added
  'hcs.advice.later': 'Acheter le {date}', // added
  'hcs.advice.laterSub': 'Même achat, plus tard', // added
  'hcs.sim.addItem': 'Ajouter comme poste',
  'hcs.sim.help.title': 'Comment lire le verdict',
  'hcs.sim.help.body':
    '« Oui » si l’achat tient dans ce qu’il vous reste pour vivre, « Non » si l’argent manque même sans rien dépenser d’autre.',
  'hcs.sim.maxToday': 'Jusqu’à {amount} passent aujourd’hui.',
  'hcs.sim.maxOn': 'Jusqu’à {amount} passent le {date}.',
  'hcs.sim.maxNone': 'Aucun montant ne passe à cette date : vos charges prennent déjà tout.',
  'hcs.sim.quick': 'Choix rapides',
  'hcs.sim.spreadNeedsAmount': 'Saisissez d’abord un montant.', // added

  // Spread
  'hcs.spread.title': 'Étaler l’achat',
  'hcs.spread.intro': 'Achat de {amount} le {date} réparti en mensualités égales.',
  'hcs.spread.count': 'Nombre de mensualités',
  'hcs.spread.monthsUnit': 'mois',
  'hcs.spread.installments': '{count} mensualités de',
  'hcs.spread.installmentsApprox': '{count} mensualités d’environ', // added: the cents do not divide evenly
  'hcs.spread.add': 'Ajouter comme poste étalé',
} as const;
