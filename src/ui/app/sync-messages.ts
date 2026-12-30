export const syncFr: Record<string, string> = {
  'sync.title': 'Synchronisation',
  'sync.row': 'Mes appareils',
  'sync.status.off': 'Désactivée',
  'sync.status.ready': 'À jour',
  'sync.status.syncing': 'En cours…',
  'sync.status.offline': 'En attente du réseau',
  'sync.status.conflict': 'À choisir',
  'sync.status.signed-out': 'À reconnecter',
  'sync.status.newer-version': 'Mise à jour requise',
  'sync.status.error': 'Échec',

  'sync.off.explain':
    'Retrouvez le même budget sur tous vos appareils. Il sera aussi enregistré en ligne, chez Google, dans un espace auquel seul votre compte a accès depuis l’appli.',
  'sync.off.local':
    'Sans connexion, votre budget ne quitte pas cet appareil. Cet écran charge des composants de Google, dont reCAPTCHA.',
  'sync.off.gone':
    'La copie en ligne a été supprimée depuis un autre appareil. Votre budget est toujours ici.',
  'sync.signIn': 'Se connecter avec Google',
  'sync.signIn.wait': 'Un instant…',
  'sync.problem.offline': 'Pas de réseau. Réessayez une fois connecté à Internet.',
  'sync.problem.denied':
    'La synchronisation est réservée à quelques comptes pour le moment, et celui-ci n’en fait pas partie. Votre budget n’a pas été envoyé. Vous pouvez utiliser GIGI sans compte.',
  'sync.problem.blocked':
    'Votre navigateur a bloqué la fenêtre de connexion. Autorisez-la, puis réessayez.',
  'sync.problem.other': 'La connexion a échoué. Réessayez.',

  'sync.switch.explain':
    'Ce budget est synchronisé avec {from}, et vous venez de choisir {to}, qui n’a pas de budget en ligne. L’envoyer sur ce compte ?',
  'sync.switch.confirm': 'Envoyer sur ce compte',

  'sync.account': 'Connecté avec {email}',
  'sync.lastSaved': 'Copie en ligne du {date}',
  'sync.empty': 'Aucun budget en ligne pour ce compte. Le vôtre y sera ajouté dès sa création.',
  'sync.explain.syncing': 'Vos changements sont en cours d’envoi.',
  'sync.explain.offline':
    'Pas de réseau : vos changements sont enregistrés ici et partiront au retour de la connexion.',
  'sync.explain.signed-out':
    'Votre session Google a pris fin. Reconnectez-vous pour reprendre ; votre budget est toujours ici.',
  'sync.explain.newer-version':
    'La copie en ligne vient d’une version plus récente de GIGI. Mettez l’appli à jour sur cet appareil.',
  'sync.explain.error': 'L’échange a échoué. Votre budget est toujours sur cet appareil.',
  'sync.now': 'Synchroniser maintenant',
  'sync.signOut': 'Se déconnecter',
  'sync.signOut.body':
    'Votre budget et les réglages seront retirés de cet appareil, code de verrouillage compris. Votre budget reste en ligne : reconnectez-vous pour le retrouver.',
  'sync.signOut.failed':
    'La copie en ligne n’a pas pu être mise à jour : rien n’a été retiré. Réessayez avec du réseau.',
  'sync.delete': 'Supprimer mon compte',
  'sync.delete.body':
    'Votre compte GIGI et la copie en ligne seront effacés pour toujours. Le budget de cet appareil reste ici. Votre compte Google n’est pas touché, mais il peut vous être redemandé.',
  'sync.delete.failed': 'La suppression n’a pas abouti. Réessayez avec du réseau.',

  'sync.conflict.explain':
    'Cet appareil et la copie en ligne contiennent deux budgets différents. Lequel garder ? L’autre sera remplacé.',
  'sync.conflict.device': 'Cet appareil',
  'sync.conflict.cloud': 'En ligne',
  'sync.conflict.savedAt': 'Enregistré le {date}',
  'sync.conflict.balance': 'Dernier solde : {amount}, le {date}',
  'sync.conflict.noBalance': 'Aucun solde saisi',
  'sync.conflict.keepDevice': 'Garder celui de cet appareil',
  'sync.conflict.keepCloud': 'Garder celui en ligne',

  'sync.notice.conflict': 'Votre budget est différent sur vos appareils.',
  'sync.notice.conflict.action': 'Choisir',
  'sync.notice.signed-out': 'La synchronisation est en pause.',
  'sync.notice.signed-out.action': 'Reprendre',
  'sync.notice.newer-version': 'La synchronisation attend une mise à jour.',
  'sync.notice.newer-version.action': 'Voir',
};
