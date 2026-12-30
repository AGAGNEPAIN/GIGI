/**
 * French texts of the lock screens. None of these screens is in the mockups: every key is marked "added" and the
 * design follows the tokens and components of the app.
 */
export const lockFr = {
  // added: lock screen
  'lock.gate.title': 'GIGI est verrouillé',
  'lock.gate.lead': 'Saisissez votre code à 4 chiffres.',
  'lock.dots': '{count} sur 4 chiffres saisis',
  'lock.pad.backspace': 'Effacer le dernier chiffre',
  'lock.error.wrong': 'Code incorrect.',
  'lock.error.wrongLeft.one': 'Code incorrect. Encore {count} essai avant une pause.',
  'lock.error.wrongLeft.other': 'Code incorrect. Encore {count} essais avant une pause.',
  'lock.error.wait': 'Trop d’essais.',
  'lock.error.waitFor': 'Réessayez dans {time}.',
  'lock.time.seconds': '{count} s',
  'lock.time.minutes': '{count} min',
  'lock.time.hours': '{count} h',
  'lock.biometric.use': 'Utiliser Face ID / l’empreinte',
  'lock.biometric.failed': 'La biométrie n’a pas abouti. Saisissez votre code.',
  'lock.forgot': 'Code oublié ?',
  'lock.forgot.title': 'Code oublié',
  'lock.forgot.body':
    'GIGI ne conserve pas votre code et ne peut pas le retrouver. La seule solution est d’effacer les données de cet appareil, puis de vous reconnecter si votre budget est synchronisé, ou de restaurer une sauvegarde. Sans l’un ni l’autre, vos données seront perdues.',
  'lock.forgot.confirm': 'Effacer les données de cet appareil',
  'lock.forgot.failed': 'L’effacement a échoué. Rien n’a été supprimé.',

  // added: creating a code (first launch, settings)
  'lock.setup.title': 'Créer un code',
  'lock.setup.lead': 'Choisissez 4 chiffres. Ils seront demandés à l’ouverture de l’appli.',
  'lock.setup.confirmTitle': 'Confirmez le code',
  'lock.setup.confirmLead': 'Saisissez le même code une seconde fois.',
  'lock.setup.mismatch': 'Les deux codes ne sont pas identiques. Recommencez.',
  'lock.setup.failed': 'Le code n’a pas pu être enregistré.',
  'lock.explain':
    'Le code empêche d’ouvrir GIGI si quelqu’un prend votre téléphone déverrouillé. Il ne chiffre pas vos données : elles restent lisibles sur l’appareil. Si vous synchronisez votre budget, une personne qui peut utiliser votre compte Google peut aussi le retrouver sans ce code.',
  'lock.bio.title': 'Utiliser aussi Face ID / l’empreinte',
  'lock.bio.lead':
    'La biométrie ouvre l’appli plus vite. Le code reste disponible si elle échoue, et il sert à désactiver le verrouillage.',
  'lock.bio.unavailable':
    'Cet appareil ne propose pas la biométrie à GIGI : seul le code sera utilisé.',
  'lock.bio.enable': 'Activer',
  'lock.bio.later': 'Pas maintenant',
  'lock.bio.continue': 'Continuer',

  // added: settings
  'lock.settings.change': 'Changer le code',
  'lock.settings.biometric': 'Face ID / empreinte',
  'lock.settings.bioFailed': 'La biométrie n’a pas pu être activée. Le code seul protège l’appli.',
  'lock.change.currentTitle': 'Code actuel',
  'lock.change.currentLead': 'Saisissez votre code actuel pour en choisir un nouveau.',
  'lock.change.newTitle': 'Nouveau code',
  'lock.disable.title': 'Désactiver le verrouillage',
  'lock.disable.lead': 'Saisissez votre code pour désactiver le verrouillage.',
};
