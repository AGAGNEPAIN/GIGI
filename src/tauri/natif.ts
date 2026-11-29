/** Interfaces des fonctions natives. Chacune a une implémentation web (web.ts) ; Tauri les remplacera en phase 6. */

export type PermissionNotification = 'accordee' | 'refusee' | 'non-demandee';

export interface Notifications {
  permission(): Promise<PermissionNotification>;
  /** À appeler seulement après l'explication à l'utilisateur. */
  demanderPermission(): Promise<PermissionNotification>;
  programmerRappelMensuel(jourDuMois: number, message: string): Promise<void>;
  annulerRappel(): Promise<void>;
}

export interface Verrouillage {
  estActif(): Promise<boolean>;
  activer(): Promise<void>;
  desactiver(): Promise<void>;
  /** Vrai si l'utilisateur est authentifié (simulé sur le web). */
  deverrouiller(): Promise<boolean>;
}

export interface PartageFichier {
  /** Propose le fichier à l'utilisateur (téléchargement sur le web, partage natif sur mobile). */
  exporter(nom: string, contenu: string, typeMime: string): Promise<void>;
  /** Ouvre un sélecteur et renvoie le contenu texte, ou undefined si annulé. */
  importer(accept: string): Promise<{ nom: string; contenu: string } | undefined>;
}

export interface Natif {
  notifications: Notifications;
  verrouillage: Verrouillage;
  partage: PartageFichier;
}
