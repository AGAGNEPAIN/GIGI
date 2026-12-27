/** Every screen of the app, by user flow, with each of its buttons and the screen the button leads to. */
export interface FlowEdge {
  /** Label of the button. */
  l: string;
  /** Id of the destination in `FLOW_MAP`. */
  to: string;
  k: string;
  /** Text to click when the label is a description; false when there is nothing to click. */
  m?: string | false;
}
export interface FlowNode {
  id: string;
  out: FlowEdge[];
}
export interface Flow {
  id: string;
  title: string;
  nodes: FlowNode[];
}

export const FLOWS: Flow[] = [
  {
    id: 'premier',
    title: '1. Premier lancement : onboarding simplifié',
    nodes: [
      {
        id: 'OnboardingReprise',
        out: [
          {
            l: 'Reprendre à l’étape 3',
            to: 'ViveOnboardingCharges',
            k: 'branch',
          },
          {
            l: 'Recommencer de zéro',
            to: 'ViveOnboardingAccueil',
            k: 'branch',
          },
        ],
      },
      {
        id: 'ViveOnboardingAccueil',
        out: [
          {
            l: 'Commencer de zéro',
            to: 'OnboardingBienvenue1',
            k: 'next',
          },
          {
            l: 'Importer un fichier',
            to: 'ImportFichier',
            k: 'branch',
          },
          {
            l: 'Restaurer une sauvegarde',
            to: 'RestaurerFichier',
            k: 'branch',
          },
        ],
      },
      {
        id: 'OnboardingBienvenue1',
        out: [
          {
            l: 'Configurer mon budget',
            to: 'OnboardingSolde',
            k: 'next',
          },
          {
            l: 'Passer',
            to: 'OnboardingSolde',
            k: 'branch',
          },
        ],
      },
      {
        id: 'OnboardingSolde',
        out: [
          {
            l: 'Continuer',
            to: 'OnboardingRevenus',
            k: 'next',
          },
          {
            l: 'EUR · Français',
            to: 'OnboardingLangue',
            k: 'branch',
          },
          {
            l: 'Retour',
            to: 'OnboardingBienvenue1',
            k: 'back',
          },
        ],
      },
      {
        id: 'OnboardingRevenus',
        out: [
          {
            l: 'Continuer',
            to: 'ViveOnboardingCharges',
            k: 'next',
          },
          {
            l: 'Retour',
            to: 'OnboardingSolde',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveOnboardingCharges',
        out: [
          {
            l: 'Continuer',
            to: 'OnboardingNonSuivies',
            k: 'next',
          },
          {
            l: 'Retour',
            to: 'OnboardingRevenus',
            k: 'back',
          },
        ],
      },
      {
        id: 'OnboardingNonSuivies',
        out: [
          {
            l: 'Continuer',
            to: 'OnboardingVerification',
            k: 'next',
          },
          {
            l: 'Je ne sais pas encore',
            to: 'OnboardingVerification',
            k: 'branch',
          },
          {
            l: 'Retour',
            to: 'ViveOnboardingCharges',
            k: 'back',
          },
        ],
      },
      {
        id: 'OnboardingVerification',
        out: [
          {
            l: 'Voir mon budget',
            to: 'ViveAccueilPremier',
            k: 'next',
          },
          {
            l: 'Compléter plus tard : Langue et devise',
            to: 'OnboardingLangue',
            k: 'branch',
            m: 'Langue et devise',
          },
          {
            l: 'Compléter plus tard : Verrouillage',
            to: 'OnboardingVerrouillage',
            k: 'branch',
            m: 'Verrouillage',
          },
          {
            l: 'Compléter plus tard : Prêts et fins',
            to: 'OnboardingPrets',
            k: 'branch',
            m: 'Prêts et fins',
          },
          {
            l: 'Compléter plus tard : Dépenses annuelles',
            to: 'OnboardingAnnuels',
            k: 'branch',
            m: 'Dépenses annuelles',
          },
          {
            l: 'Compléter plus tard : Partage de charges',
            to: 'OnboardingPartage',
            k: 'branch',
            m: 'Partage de charges',
          },
          {
            l: 'Compléter plus tard : Rappel mensuel',
            to: 'OnboardingRappel',
            k: 'branch',
            m: 'Rappel mensuel',
          },
          {
            l: 'Retour',
            to: 'OnboardingNonSuivies',
            k: 'back',
          },
        ],
      },
      {
        id: 'OnboardingLangue',
        out: [
          {
            l: 'Continuer',
            to: 'OnboardingVerification',
            k: 'next',
          },
          {
            l: 'Retour',
            to: 'OnboardingVerification',
            k: 'back',
          },
        ],
      },
      {
        id: 'OnboardingVerrouillage',
        out: [
          {
            l: 'Continuer',
            to: 'OnboardingVerification',
            k: 'next',
          },
          {
            l: 'Retour',
            to: 'OnboardingVerification',
            k: 'back',
          },
        ],
      },
      {
        id: 'OnboardingPrets',
        out: [
          {
            l: 'Continuer',
            to: 'OnboardingVerification',
            k: 'next',
          },
          {
            l: 'Retour',
            to: 'OnboardingVerification',
            k: 'back',
          },
        ],
      },
      {
        id: 'OnboardingAnnuels',
        out: [
          {
            l: 'Continuer',
            to: 'OnboardingVerification',
            k: 'next',
          },
          {
            l: 'Retour',
            to: 'OnboardingVerification',
            k: 'back',
          },
        ],
      },
      {
        id: 'OnboardingPartage',
        out: [
          {
            l: 'Continuer',
            to: 'OnboardingVerification',
            k: 'next',
          },
          {
            l: 'Retour',
            to: 'OnboardingVerification',
            k: 'back',
          },
        ],
      },
      {
        id: 'OnboardingRappel',
        out: [
          {
            l: 'Continuer',
            to: 'OnboardingVerification',
            k: 'next',
          },
          {
            l: 'Retour',
            to: 'OnboardingVerification',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveAccueilPremier',
        out: [
          {
            l: 'Mettre à jour mon solde',
            to: 'ViveMajSolde',
            k: 'branch',
          },
          {
            l: 'Puis-je me le permettre ?',
            to: 'ViveSimulerSansProvision',
            k: 'branch',
          },
        ],
      },
    ],
  },
  {
    id: 'import',
    title: '2. Import d’un fichier (chemin B)',
    nodes: [
      {
        id: 'ViveOnboardingAccueil',
        out: [
          {
            l: 'Importer un fichier',
            to: 'ImportFichier',
            k: 'next',
          },
        ],
      },
      {
        id: 'ImportFichier',
        out: [
          {
            l: 'Continuer',
            to: 'ImportColonnes',
            k: 'next',
          },
          {
            l: 'Choisir un autre fichier',
            to: 'ImportFichier',
            k: 'branch',
          },
          {
            l: 'Retour',
            to: 'ViveOnboardingAccueil',
            k: 'back',
          },
        ],
      },
      {
        id: 'ImportColonnes',
        out: [
          {
            l: 'Analyser le fichier',
            to: 'ImportAnomalies',
            k: 'next',
          },
          {
            l: 'Retour',
            to: 'ImportFichier',
            k: 'back',
          },
        ],
      },
      {
        id: 'ImportAnomalies',
        out: [
          {
            l: 'Importer les 11 postes',
            to: 'ImportTermine',
            k: 'next',
          },
          {
            l: 'Corriger les anomalies d’abord',
            to: 'ViveFichePoste',
            k: 'branch',
          },
          {
            l: 'Retour',
            to: 'ImportColonnes',
            k: 'back',
          },
        ],
      },
      {
        id: 'ImportTermine',
        out: [
          {
            l: 'Continuer la configuration',
            to: 'OnboardingSolde',
            k: 'next',
          },
          {
            l: 'Retour',
            to: 'ImportAnomalies',
            k: 'back',
          },
        ],
      },
      {
        id: 'OnboardingSolde',
        out: [
          {
            l: 'Continuer',
            to: 'OnboardingRevenus',
            k: 'branch',
          },
        ],
      },
    ],
  },
  {
    id: 'restauration',
    title: '3. Restauration d’une sauvegarde (chemin C)',
    nodes: [
      {
        id: 'ViveOnboardingAccueil',
        out: [
          {
            l: 'Restaurer une sauvegarde',
            to: 'RestaurerFichier',
            k: 'next',
          },
        ],
      },
      {
        id: 'RestaurerFichier',
        out: [
          {
            l: 'Restaurer mes données',
            to: 'PisteVive',
            k: 'next',
          },
          {
            l: 'Restaurer (version incompatible)',
            to: 'RestaurerErreur',
            k: 'branch',
            m: 'Restaurer mes données',
          },
          {
            l: 'Retour',
            to: 'ViveOnboardingAccueil',
            k: 'back',
          },
        ],
      },
      {
        id: 'RestaurerErreur',
        out: [
          {
            l: 'Choisir un autre fichier',
            to: 'RestaurerFichier',
            k: 'back',
          },
          {
            l: 'Retour au début',
            to: 'ViveOnboardingAccueil',
            k: 'branch',
          },
        ],
      },
      {
        id: 'PisteVive',
        out: [
          {
            l: 'Mettre à jour mon solde',
            to: 'ViveMajSolde',
            k: 'branch',
          },
        ],
      },
    ],
  },
  {
    id: 'solde',
    title: '4. Point de contrôle : mettre à jour mon solde',
    nodes: [
      {
        id: 'PisteVive',
        out: [
          {
            l: 'Mettre à jour mon solde',
            to: 'ViveMajSolde',
            k: 'next',
          },
          {
            l: 'Puis-je me le permettre ?',
            to: 'ViveSimulerNon',
            k: 'branch',
          },
          {
            l: 'Voir la courbe ›',
            to: 'ViveCourbe',
            k: 'branch',
          },
          {
            l: 'Aujourd’hui',
            to: 'ViveAujourdhui',
            k: 'branch',
          },
        ],
      },
      {
        id: 'ViveAccueilBandeaux',
        out: [
          {
            l: 'Mettre à jour',
            to: 'ViveMajSolde',
            k: 'next',
          },
          {
            l: 'Sauvegarder',
            to: 'ViveReglages',
            k: 'branch',
          },
        ],
      },
      {
        id: 'ViveMajSolde',
        out: [
          {
            l: 'Valider mon solde (cohérent)',
            to: 'ViveEnregistre',
            k: 'next',
            m: 'Valider mon solde',
          },
          {
            l: 'Valider mon solde (inhabituel)',
            to: 'ViveConfirmer',
            k: 'branch',
            m: 'Valider mon solde',
          },
          {
            l: 'Annuler',
            to: 'PisteVive',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveMajSoldeRecent',
        out: [
          {
            l: 'Valider mon solde',
            to: 'ViveEnregistre',
            k: 'next',
          },
          {
            l: 'Annuler',
            to: 'PisteVive',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveConfirmer',
        out: [
          {
            l: 'Oui, ce solde est correct',
            to: 'ViveEnregistre',
            k: 'next',
          },
          {
            l: 'Non, je corrige',
            to: 'ViveMajSolde',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveEnregistre',
        out: [
          {
            l: 'Voir mes prévisions',
            to: 'PisteVive',
            k: 'next',
          },
          {
            l: 'Modifier un solde de l’historique',
            to: 'ViveMajSolde',
            k: 'branch',
            m: 'Modifier le solde',
          },
        ],
      },
    ],
  },
  {
    id: 'simuler',
    title: '5. Puis-je me le permettre ?',
    nodes: [
      {
        id: 'PisteVive',
        out: [
          {
            l: 'Puis-je me le permettre ?',
            to: 'ViveSimulerOui',
            k: 'branch',
          },
        ],
      },
      {
        id: 'ViveSimulerOui',
        out: [
          {
            l: 'Ajouter comme poste',
            to: 'ViveNouveauPoste',
            k: 'next',
          },
        ],
      },
      {
        id: 'ViveSimulerJuste',
        out: [
          {
            l: 'Ajouter comme poste',
            to: 'ViveNouveauPoste',
            k: 'next',
          },
          {
            l: 'Étaler l’achat',
            to: 'ViveSimulerEtaler',
            k: 'branch',
          },
        ],
      },
      {
        id: 'ViveSimulerNon',
        out: [
          {
            l: 'Ajouter comme poste',
            to: 'ViveNouveauPoste',
            k: 'next',
          },
          {
            l: 'Étaler l’achat',
            to: 'ViveSimulerEtaler',
            k: 'branch',
          },
        ],
      },
      {
        id: 'ViveSimulerSansProvision',
        out: [
          {
            l: 'Ajouter comme poste',
            to: 'ViveNouveauPoste',
            k: 'next',
          },
        ],
      },
      {
        id: 'ViveSimulerEtaler',
        out: [
          {
            l: 'Ajouter comme poste étalé',
            to: 'ViveNouveauPoste',
            k: 'next',
          },
          {
            l: 'Simuler',
            to: 'ViveSimulerNon',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveNouveauPoste',
        out: [
          {
            l: 'Récurrent',
            to: 'ViveFichePoste',
            k: 'branch',
          },
          {
            l: 'Ponctuel',
            to: 'ViveFichePonctuel',
            k: 'branch',
          },
          {
            l: 'Variable',
            to: 'ViveFicheVariable',
            k: 'branch',
          },
          {
            l: 'Épargne',
            to: 'ViveFicheEpargne',
            k: 'branch',
          },
          {
            l: 'Annuler',
            to: 'ViveSimulerNon',
            k: 'back',
          },
        ],
      },
    ],
  },
  {
    id: 'postes',
    title: '6. Postes : création et édition',
    nodes: [
      {
        id: 'ViveTableau',
        out: [
          {
            l: '+ Poste',
            to: 'ViveNouveauPoste',
            k: 'next',
            m: 'Poste',
          },
          {
            l: 'Toucher une cellule',
            to: 'ViveFichePoste',
            k: 'branch',
            m: '800',
          },
          {
            l: 'Clôturer',
            to: 'ViveCloture',
            k: 'branch',
          },
        ],
      },
      {
        id: 'ViveNouveauPoste',
        out: [
          {
            l: 'Récurrent',
            to: 'ViveFichePoste',
            k: 'next',
          },
          {
            l: 'Ponctuel',
            to: 'ViveFichePonctuel',
            k: 'branch',
          },
          {
            l: 'Variable',
            to: 'ViveFicheVariable',
            k: 'branch',
          },
          {
            l: 'Épargne',
            to: 'ViveFicheEpargne',
            k: 'branch',
          },
          {
            l: 'Annuler',
            to: 'ViveTableau',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveFichePoste',
        out: [
          {
            l: 'Enregistrer',
            to: 'ViveTableau',
            k: 'next',
          },
          {
            l: 'Annuler',
            to: 'ViveTableau',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveFichePonctuel',
        out: [
          {
            l: 'Ajouter ce poste',
            to: 'ViveTableau',
            k: 'next',
          },
          {
            l: 'Annuler',
            to: 'ViveTableau',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveFicheVariable',
        out: [
          {
            l: 'Ajouter ce poste',
            to: 'ViveTableau',
            k: 'next',
          },
          {
            l: 'Annuler',
            to: 'ViveTableau',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveFicheEpargne',
        out: [
          {
            l: 'Ajouter ce poste',
            to: 'ViveTableau',
            k: 'next',
          },
          {
            l: 'Annuler',
            to: 'ViveTableau',
            k: 'back',
          },
        ],
      },
    ],
  },
  {
    id: 'cloture',
    title: '7. Clôture d’un mois',
    nodes: [
      {
        id: 'ViveTableau',
        out: [
          {
            l: 'Clôturer',
            to: 'ViveCloture',
            k: 'next',
          },
        ],
      },
      {
        id: 'ViveCloture',
        out: [
          {
            l: 'Clôturer octobre',
            to: 'ViveClotureConfirmee',
            k: 'next',
          },
          {
            l: 'Plus tard',
            to: 'ViveTableau',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveClotureConfirmee',
        out: [
          {
            l: 'Retour au tableau',
            to: 'ViveTableau',
            k: 'next',
          },
          {
            l: 'Annuler la clôture',
            to: 'ViveCloture',
            k: 'back',
          },
        ],
      },
    ],
  },
  {
    id: 'courbe',
    title: '8. Courbe, mois à risque et Aujourd’hui',
    nodes: [
      {
        id: 'PisteVive',
        out: [
          {
            l: 'Voir la courbe ›',
            to: 'ViveCourbe',
            k: 'next',
          },
          {
            l: 'Aujourd’hui',
            to: 'ViveAujourdhui',
            k: 'branch',
          },
        ],
      },
      {
        id: 'ViveAccueilRisque',
        out: [
          {
            l: 'Mois à risque ›',
            to: 'ViveMoisRisque',
            k: 'branch',
          },
          {
            l: 'Voir la courbe ›',
            to: 'ViveCourbe',
            k: 'branch',
          },
        ],
      },
      {
        id: 'ViveCourbe',
        out: [
          {
            l: 'Novembre 2026',
            to: 'ViveMoisRisque',
            k: 'next',
          },
          {
            l: 'Accueil',
            to: 'PisteVive',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveMoisRisque',
        out: [
          {
            l: 'Mettre à jour mon solde',
            to: 'ViveMajSolde',
            k: 'branch',
          },
          {
            l: 'Puis-je me le permettre ?',
            to: 'ViveSimulerNon',
            k: 'branch',
          },
          {
            l: 'Courbe',
            to: 'ViveCourbe',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveAujourdhui',
        out: [
          {
            l: 'Accueil',
            to: 'PisteVive',
            k: 'back',
          },
          {
            l: 'Tableau',
            to: 'ViveTableau',
            k: 'branch',
          },
        ],
      },
    ],
  },
  {
    id: 'reglages',
    title: '9. Réglages, revenus, événements et scénarios',
    nodes: [
      {
        id: 'ViveReglages',
        out: [
          {
            l: 'Restaurer',
            to: 'RestaurerFichier',
            k: 'branch',
          },
          {
            l: 'Refaire la configuration',
            to: 'ViveOnboardingAccueil',
            k: 'branch',
          },
          {
            l: 'Revenus',
            to: 'ViveRevenus',
            k: 'branch',
          },
          {
            l: 'Événements',
            to: 'ViveEvenements',
            k: 'branch',
          },
          {
            l: 'Scénarios',
            to: 'ViveScenarios',
            k: 'branch',
          },
        ],
      },
      {
        id: 'ViveRevenus',
        out: [
          {
            l: 'Revenu',
            to: 'ViveFicheRevenu',
            k: 'next',
          },
          {
            l: 'Salaire',
            to: 'ViveFicheRevenu',
            k: 'branch',
          },
        ],
      },
      {
        id: 'ViveFicheRevenu',
        out: [
          {
            l: 'Enregistrer',
            to: 'ViveRevenus',
            k: 'next',
          },
          {
            l: 'Annuler',
            to: 'ViveRevenus',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveEvenements',
        out: [
          {
            l: 'Nouvel événement',
            to: 'ViveEvenementNouveau',
            k: 'next',
          },
          {
            l: 'Déménagement',
            to: 'ViveEvenementNouveau',
            k: 'branch',
          },
        ],
      },
      {
        id: 'ViveEvenementNouveau',
        out: [
          {
            l: 'Créer l’événement',
            to: 'ViveEvenements',
            k: 'next',
          },
          {
            l: 'Annuler',
            to: 'ViveEvenements',
            k: 'back',
          },
        ],
      },
      {
        id: 'ViveScenarios',
        out: [
          {
            l: 'Nouveau scénario',
            to: 'ViveScenarioNouveau',
            k: 'next',
          },
        ],
      },
      {
        id: 'ViveScenarioNouveau',
        out: [
          {
            l: 'Créer le scénario',
            to: 'ViveScenarios',
            k: 'next',
          },
          {
            l: 'Annuler',
            to: 'ViveScenarios',
            k: 'back',
          },
        ],
      },
    ],
  },
];
