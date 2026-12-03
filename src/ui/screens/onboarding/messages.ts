/** French texts of the onboarding screens. The wording of the screens follows the mockups exactly. */
export const onboardingFr: Record<string, string> = {
  // Progress
  'onboarding.stepOf': 'Étape {n} sur {total}',
  'onboarding.backToReview': 'Retour à la vérification',
  'onboarding.progress': 'Progression de la configuration',
  'onboarding.perMonth': 'par mois',
  'onboarding.toFill': 'À renseigner',

  // Step names (resume screen)
  'onboarding.stepName.intro-1': 'Bienvenue',
  'onboarding.stepName.intro-2': 'Bienvenue',
  'onboarding.stepName.intro-3': 'Bienvenue',
  'onboarding.stepName.language': 'Langue et devise',
  'onboarding.stepName.lock': 'Verrouillage',
  'onboarding.stepName.balance': 'Solde',
  'onboarding.stepName.income': 'Revenus',
  'onboarding.stepName.month-start': 'Début du mois',
  'onboarding.stepName.fixed-charges': 'Charges fixes',
  'onboarding.stepName.variable': 'Dépenses variables',
  'onboarding.stepName.loans': 'Prêts et fins',
  'onboarding.stepName.annual': 'Dépenses annuelles',
  'onboarding.stepName.sharing': 'Partage de charges',
  'onboarding.stepName.provision': 'Vie courante',
  'onboarding.stepName.reminder': 'Rappel mensuel',
  'onboarding.stepName.review': 'Vérification',

  // First screen
  'onboarding.welcome.title': 'Voyez venir',
  'onboarding.welcome.mark': 'la fin du mois.',
  'onboarding.welcome.lead':
    'GIGI prévoit le solde de votre compte, mois après mois, et vous dit si un achat est possible.',
  'onboarding.welcome.start': 'Commencer de zéro',
  'onboarding.welcome.startSub': 'Environ 5 minutes',
  'onboarding.welcome.import': 'Importer un fichier',
  'onboarding.welcome.importSub': 'Depuis un tableur ou un export',
  'onboarding.welcome.restore': 'Restaurer une sauvegarde',
  'onboarding.welcome.restoreSub': 'Retrouvez vos données',
  'onboarding.welcome.local': 'Vos données restent sur ce téléphone',
  'onboarding.welcome.noAccount': 'Aucun compte, aucun mot de passe. Appli gratuite.',

  // Resume screen
  'onboarding.resume.title': 'Vous aviez',
  'onboarding.resume.mark': 'commencé.',
  'onboarding.resume.lead':
    'Votre configuration a été enregistrée. Reprenez où vous vous étiez arrêté.',
  'onboarding.resume.progress': 'Progression enregistrée',
  'onboarding.resume.lastEdit': 'Dernière modification : {day} à {hour} h {minute}',
  'onboarding.resume.continue': 'Reprendre à l’étape {n}',
  'onboarding.resume.restart': 'Recommencer de zéro',
  'onboarding.resume.restartNote': 'Recommencer efface ce brouillon, pas vos autres données.',

  // Welcome screens (step 0)
  'onboarding.intro.skip': 'Passer',
  'onboarding.intro.next': 'Suivant',
  'onboarding.intro.page': 'Page {n} sur 3',
  'onboarding.intro1.title': 'Voyez venir',
  'onboarding.intro1.mark': 'la fin du mois.',
  'onboarding.intro1.lead': 'GIGI prévoit le solde de votre compte, mois après mois.',
  'onboarding.intro1.illustration': 'Courbe qui prévoit le solde mois après mois',
  'onboarding.intro1.curveTitle': 'Solde prévu',
  'onboarding.intro1.belowZero': 'Sous zéro',
  'onboarding.intro2.title': 'Dites-nous',
  'onboarding.intro2.mark': 'où vous en êtes.',
  'onboarding.intro2.lead':
    'De temps en temps, indiquez votre solde réel. C’est la seule chose à saisir.',
  'onboarding.intro2.illustration': 'Un solde réel saisi à une date donnée',
  'onboarding.intro2.realBalance': 'Solde réel · 15 nov.',
  'onboarding.intro2.exampleAmount': '1 200 €',
  'onboarding.intro2.gesture': 'Un geste, une fois par mois',
  'onboarding.intro3.title': 'GIGI devine',
  'onboarding.intro3.mark': 'le reste.',
  'onboarding.intro3.lead':
    'L’appli déduit ce que vous dépensez sans le noter. Aucun ticket à saisir.',
  'onboarding.intro3.start': 'Configurer mon budget',
  'onboarding.intro3.illustration': 'L’écart entre deux soldes révèle les dépenses non suivies',
  'onboarding.intro3.from': '15 oct.',
  'onboarding.intro3.to': '15 nov.',
  'onboarding.intro3.untracked': 'Dépenses non suivies',
  'onboarding.intro3.exampleRate': '≈ 33 € par jour',

  // Step 1: language, currency, number format
  'onboarding.language.title': 'Langue et devise',
  'onboarding.language.lead': 'Choisissez comment afficher vos montants.',
  'onboarding.language.language': 'Langue',
  'onboarding.language.currency': 'Devise',
  'onboarding.language.format': 'Format des nombres',
  'onboarding.language.preview': 'Aperçu',
  // added: no mockup explains why the currency row is locked
  'onboarding.language.currencyLocked':
    'La devise ne peut plus changer dès qu’un montant est saisi : les montants ne seraient pas convertis.', // added
  'onboarding.language.note':
    'Valeurs proposées d’après les réglages de votre téléphone. La devise ne pourra plus être changée une fois le budget créé.',
  'onboarding.language.name.fr': 'Français',
  'onboarding.language.name.en': 'English',
  'onboarding.currency.EUR': 'Euro (€)',
  'onboarding.currency.USD': 'Dollar américain ($)',
  'onboarding.currency.GBP': 'Livre sterling (£)',
  'onboarding.currency.CHF': 'Franc suisse (CHF)',
  'onboarding.currency.CAD': 'Dollar canadien (CA$)',
  'onboarding.currency.JPY': 'Yen (¥)',

  // Step 2: lock
  'onboarding.lock.title': 'Protéger vos données',
  'onboarding.lock.lead': 'Souhaitez-vous verrouiller l’appli à l’ouverture ?',
  'onboarding.lock.group': 'Verrouillage de l’appli',
  'onboarding.lock.biometric': 'Biométrie',
  'onboarding.lock.biometricSub': 'Visage ou empreinte',
  'onboarding.lock.recommended': 'Conseillé',
  'onboarding.lock.pin': 'Code à 4 chiffres',
  'onboarding.lock.pinSub': 'Saisi à chaque ouverture',
  'onboarding.lock.none': 'Pas de verrouillage',
  'onboarding.lock.noneSub': 'Vous pourrez l’activer plus tard',
  'onboarding.lock.note':
    'Le téléphone vous demandera ensuite l’autorisation d’utiliser la biométrie. GIGI n’y a jamais accès : tout reste sur votre appareil.',

  // Step 3: balance
  'onboarding.balance.title': 'Quel est votre solde aujourd’hui ?',
  'onboarding.balance.lead':
    'Regardez le solde de votre compte courant. Il sert de point de départ aux prévisions.',
  'onboarding.balance.label': 'Solde du compte',
  'onboarding.balance.note': 'Un solde négatif est possible : ajoutez le signe moins.',
  'onboarding.balance.monthly':
    'GIGI vous demandera votre solde une fois par mois : un geste suffit.',
  'onboarding.balance.chip': '{currency} · {language}',
  'onboarding.balance.hint': 'Indiquez le solde de votre compte pour continuer.',

  // Entry sheet (income, fixed charge, envelope)
  'onboarding.entry.end': 'Se termine le (facultatif)',
  'onboarding.entry.endNone': 'Sans fin',
  'onboarding.entry.endClear': 'Retirer la date de fin',
  'onboarding.entry.label': 'Libellé',
  'onboarding.entry.amount': 'Montant',
  'onboarding.entry.amountPerMonth': 'Montant par mois',
  'onboarding.entry.day': 'Jour du mois',
  'onboarding.entry.incomeDay': 'Jour d’arrivée',
  'onboarding.entry.periodicity': 'Périodicité',
  'onboarding.entry.monthly': 'Mensuel',
  'onboarding.entry.quarterly': 'Trimestriel',
  'onboarding.entry.yearly': 'Annuel',
  // added: no mockup asks for the month of the next due date of a quarterly or yearly entry
  'onboarding.entry.dueMonth': 'Mois de la prochaine échéance', // added
  'onboarding.entry.dueMonthPlaceholder': 'Choisir un mois', // added
  'onboarding.entry.incomeType': 'Type de revenu',
  'onboarding.entry.base': 'Revenu de base',
  'onboarding.entry.bonus': 'Prime',
  'onboarding.detail.day': '{amount} · le {day}',
  'onboarding.day.first': '1er',
  'onboarding.of.plain': 'de {label}',
  'onboarding.of.elided': 'd’{label}',
  'onboarding.fixed.dayMissing': 'Jour à choisir',
  'onboarding.fixed.importedTitle': 'Postes importés',
  'onboarding.fixed.hintDay': 'Choisissez le jour de chaque poste importé pour continuer.',
  'onboarding.entry.amountTooLarge': 'Ce montant est trop élevé.',
  'onboarding.detail.quarterly': 'trimestriel',
  'onboarding.detail.yearly': 'annuel',
  'onboarding.sheet.previousMonth': 'Mois précédent',
  'onboarding.sheet.nextMonth': 'Mois suivant',

  // Step 4: incomes
  'onboarding.income.startOnSalary': 'Mon mois commence le jour de mon salaire',
  'onboarding.income.startOnSalarySub': 'Le {day} de chaque mois',
  'onboarding.income.title': 'Vos revenus',
  'onboarding.income.lead': 'Ajoutez ce qui entre sur votre compte chaque mois.',
  'onboarding.income.add': '+ Ajouter un autre revenu',
  'onboarding.income.addFirst': '+ Ajouter un revenu',
  'onboarding.income.defaultLabel': 'Salaire',
  'onboarding.income.sheetTitle': 'Nouveau revenu',
  'onboarding.income.hint': 'Ajoutez au moins un revenu pour continuer.',

  // Step 5: month start
  'onboarding.monthStart.title': 'Votre mois commence quand ?',
  'onboarding.monthStart.lead': 'Choisissez le début de votre mois budgétaire.',
  'onboarding.monthStart.group': 'Début du mois budgétaire',
  'onboarding.monthStart.first': 'Le 1er du mois',
  'onboarding.monthStart.firstSub': 'Mois calendaire classique',
  'onboarding.monthStart.salary': 'Le jour de mon salaire',
  'onboarding.monthStart.proposed': 'Proposé',
  'onboarding.monthStart.salarySub': 'Le {day} de chaque mois',
  'onboarding.monthStart.example': 'Exemple avec votre choix',
  'onboarding.monthStart.period': '{month} : du {from} au {to}',
  'onboarding.monthStart.note':
    'Proposition déduite du jour d’arrivée de votre salaire. Modifiable dans les réglages.',

  // Step 6: fixed charges
  'onboarding.fixed.title': 'Vos charges fixes',
  'onboarding.fixed.lead':
    'Cochez ce qui est prélevé chaque mois. Vous pourrez en ajouter d’autres plus tard.',
  'onboarding.fixed.add': '+ Ajouter un autre poste',
  'onboarding.fixed.newTitle': 'Nouveau poste',
  'onboarding.fixed.total': 'Total des charges fixes',
  'onboarding.category.housing': 'Logement',
  'onboarding.category.energy': 'Énergie',
  'onboarding.category.telecom': 'Télécom',
  'onboarding.category.insurance': 'Assurances',
  'onboarding.category.transport': 'Transport',
  'onboarding.category.subscriptions': 'Abonnements',
  'onboarding.category.taxes': 'Impôts et taxes',
  'onboarding.category.loans': 'Prêts',
  'onboarding.category.other': 'Autres postes',
  'onboarding.category.annual': 'Dépenses annuelles',
  'onboarding.template.rent': 'Loyer ou crédit',
  'onboarding.template.condo': 'Charges de copropriété',
  'onboarding.template.power': 'Électricité',
  'onboarding.template.gas': 'Gaz',
  'onboarding.template.water': 'Eau',
  'onboarding.template.internet': 'Internet',
  'onboarding.template.mobile': 'Téléphone mobile',
  'onboarding.template.carInsurance': 'Assurance auto',
  'onboarding.template.homeInsurance': 'Assurance habitation',
  'onboarding.template.healthInsurance': 'Mutuelle santé',
  'onboarding.template.publicTransport': 'Transports en commun',
  'onboarding.template.parking': 'Parking',
  'onboarding.template.subscriptions': 'Abonnements',
  'onboarding.template.gym': 'Salle de sport',
  'onboarding.template.incomeTax': 'Impôt sur le revenu',
  'onboarding.template.propertyTax': 'Taxe foncière',
  'onboarding.template.mortgage': 'Crédit immobilier',
  'onboarding.template.consumerLoan': 'Crédit conso',
  'onboarding.template.carLoan': 'Crédit auto',

  // Step 7: variable spending
  'onboarding.variable.title': 'Vos dépenses courantes',
  'onboarding.variable.lead': 'Estimez ce que vous dépensez par mois dans chaque enveloppe.',
  'onboarding.variable.perMonth': '{amount} par mois',
  'onboarding.variable.add': '+ Ajouter une enveloppe',
  'onboarding.variable.newTitle': 'Nouvelle enveloppe',
  'onboarding.variable.note':
    'Pas de jour à indiquer : GIGI répartit chaque enveloppe sur les jours du mois.',
  'onboarding.variable.total': 'Total des enveloppes',
  'onboarding.variableTemplate.groceries': 'Courses',
  'onboarding.variableTemplate.fuel': 'Carburant',
  'onboarding.variableTemplate.leisure': 'Loisirs',
  'onboarding.variableTemplate.restaurants': 'Restaurants',
  'onboarding.variableCategory.groceries': 'Courses',
  'onboarding.variableCategory.transport': 'Transport',
  'onboarding.variableCategory.leisure': 'Loisirs',
  'onboarding.variableCategory.other': 'Autres enveloppes',

  // Step 8: loans and ends
  'onboarding.loans.title': 'Des charges qui se terminent ?',
  'onboarding.loans.lead': 'Indiquez la date de fin d’un prêt ou d’un abonnement limité.',
  'onboarding.loans.rowLabel': '{label} · {amount}',
  'onboarding.loans.endsOn': 'Fin : {month} {year}',
  'onboarding.loans.noEnd': 'Sans fin',
  'onboarding.loans.endOf': 'Fin du {label}',
  'onboarding.loans.month': 'Mois',
  'onboarding.loans.year': 'Année',
  'onboarding.loans.choose': 'Choisir',
  'onboarding.loans.empty': 'Vous n’avez pas encore de charge fixe : rien à terminer ici.',
  'onboarding.loans.hint': 'Une date de fin ne peut pas être avant ce mois-ci.',
  'onboarding.loans.note':
    'Un prêt est un prélèvement avec une date de fin : pas de taux, pas d’amortissement.',

  // Step 9: annual expenses
  'onboarding.annual.title': 'Dépenses annuelles',
  'onboarding.annual.lead':
    'Taxe, assurance annuelle, travaux : indiquez ce que vous connaissez déjà.',
  'onboarding.annual.month': 'Mois',
  'onboarding.annual.day': 'Jour',
  'onboarding.annual.dayValue': 'le {day}',
  'onboarding.annual.spread': 'Étaler sur plusieurs mois',
  'onboarding.annual.installments': 'Mensualités',
  'onboarding.annual.less': 'Moins',
  'onboarding.annual.more': 'Plus',
  'onboarding.annual.previewEven':
    'Soit {count} mensualités de {amount}, de {from} à {to}. Le total reste de {total}.',
  'onboarding.annual.previewUneven':
    'Soit {count} mensualités d’environ {amount}, de {from} à {to}. Le total reste de {total}.',
  'onboarding.annual.rowOnce': '{amount} · {month}, le {day}',
  'onboarding.annual.rowSpread': '{amount} · {month}, étalé sur {count} mois',
  'onboarding.annual.add': '+ Ajouter une autre dépense',
  'onboarding.annual.update': 'Mettre à jour cette dépense',
  'onboarding.annual.hint': 'Indiquez un libellé et un montant, ou passez cette étape.',

  // Step 10: sharing
  'onboarding.sharing.title': 'Partagez-vous des charges ?',
  'onboarding.sharing.lead':
    'Si vous divisez le loyer ou les courses avec quelqu’un, GIGI ne compte que votre part.',
  'onboarding.sharing.toggle': 'Je partage certaines charges',
  'onboarding.sharing.person': 'Avec qui ?',
  'onboarding.sharing.myShare': 'Ma part : {percent} %',
  'onboarding.sharing.add': '+ Partager un autre poste',
  'onboarding.sharing.addFirst': '+ Partager un poste',
  'onboarding.sharing.empty': 'Ajoutez d’abord des charges aux étapes précédentes.',
  'onboarding.sharing.summary': 'Soit {list} par mois pour vous.',
  'onboarding.sharing.and': ' et ',
  'onboarding.sharing.stop': 'Ne plus partager ce poste',
  'onboarding.sharing.rateTitle': 'Votre part',
  'onboarding.sharing.itemTitle': 'Poste à partager',
  'onboarding.sharing.hintPerson': 'Indiquez avec qui vous partagez pour continuer.',

  // Step 11: provision priming
  'onboarding.provision.title': 'Combien dépensez-vous par mois, hors charges fixes ?',
  'onboarding.provision.lead':
    'Courses, carburant, sorties… GIGI l’utilise tout de suite. Vous pourrez le changer dans les réglages.',
  'onboarding.provision.skip': 'Je ne sais pas encore',
  'onboarding.provision.estimateFrom': 'Estimer à partir d’un ancien solde',
  'onboarding.provision.use': 'Utiliser {amount} par mois',
  'onboarding.provision.label': 'Solde à cette date',
  'onboarding.provision.date': 'Date',
  'onboarding.provision.note':
    'Cette estimation est approximative : les charges d’il y a un mois ont pu différer. Elle s’affine à chaque nouveau solde saisi.',
  'onboarding.provision.living': 'Vie courante par mois',
  'onboarding.provision.livingNote':
    'Sans montant, GIGI le mesure à partir de vos soldes, au fil des mois.',
  'onboarding.provision.estimate': 'Dépenses non suivies estimées',
  'onboarding.provision.perDay': '{amount} par jour',
  'onboarding.provision.hintDate': 'La date doit être d’au moins 30 jours avant aujourd’hui.',
  'onboarding.provision.hintAmount': 'Indiquez le solde de cette date, ou laissez le champ vide.',

  // Step 12: reminder
  'onboarding.reminder.title': 'Un rappel pour rester à jour',
  'onboarding.reminder.lead':
    'Une fois par mois, GIGI vous demande votre solde réel pour garder des prévisions fiables.',
  'onboarding.reminder.toggle': 'Me rappeler chaque mois',
  'onboarding.reminder.on': 'Le',
  // changed: the reminder is a banner in the app, not a 9 h notification
  'onboarding.reminder.dayValue': '{day} du mois',
  'onboarding.reminder.sheetTitle': 'Jour du rappel',
  // changed: honest about where the reminder shows
  'onboarding.reminder.note':
    'Aucun compte, aucune synchronisation : le rappel s’affiche dans l’application, à son ouverture.',
  'onboarding.reminder.message': 'C’est le moment de mettre à jour votre solde.',

  // Step 13: review
  'onboarding.review.title': 'Tout est prêt',
  'onboarding.review.lead': 'Voici ce que GIGI a retenu. Vous pourrez tout modifier ensuite.',
  'onboarding.review.balance': 'Solde de départ',
  'onboarding.review.income': 'Revenus',
  'onboarding.review.fixed': 'Charges fixes',
  'onboarding.review.untracked': 'Dépenses non suivies',
  'onboarding.review.perMonth': '{amount} / mois',
  'onboarding.review.perDay': '{amount} / jour',
  'onboarding.review.noRisk': 'Aucun mois à risque dans les 12 prochains mois',
  'onboarding.review.risk.one':
    '{count} mois à risque dans les 12 prochains mois. Point le plus bas : {amount} le {date}',
  'onboarding.review.risk.other':
    '{count} mois à risque dans les 12 prochains mois. Point le plus bas : {amount} le {date}',
  'onboarding.review.noProvision':
    'Sans montant de vie courante, GIGI ne prévoit pas encore de dépenses non suivies : le solde prévu est plus optimiste que la réalité.',
  'onboarding.review.later': 'Compléter plus tard',
  'onboarding.review.finish': 'Voir mon budget',
  'onboarding.review.fix': 'Modifier',
  'onboarding.review.complete': 'Compléter',
  'onboarding.review.incomplete': 'Il manque des réponses à l’étape {n}.',
  'onboarding.review.failed': 'Le budget n’a pas pu être enregistré. Réessayez.',
  'onboarding.review.warn.no-income':
    'Aucun revenu saisi : GIGI ne pourra pas prévoir vos entrées.',
  'onboarding.review.warn.no-item': 'Aucune charge saisie : le solde prévu sera trop optimiste.',
  'onboarding.review.warn.exceed':
    'Vos charges ({charges}) dépassent vos revenus ({income}) sur un mois type.',
  'onboarding.review.warn.salaryDay':
    'Votre mois commence le {start} mais votre salaire arrive le {salary}.',
  'onboarding.review.warn.outlier':
    '« {label} » ({amount} par mois) est bien plus élevé que les autres postes de la catégorie {category}. Un montant annuel saisi comme mensuel ?',
};
