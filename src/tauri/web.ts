import type {
  Natif,
  Notifications,
  PartageFichier,
  PermissionNotification,
  Verrouillage,
} from './natif';

const CLE_RAPPEL = 'gigi:rappel';
const CLE_VERROU = 'gigi:verrou';

export class NotificationsWeb implements Notifications {
  async permission(): Promise<PermissionNotification> {
    if (typeof Notification === 'undefined') return 'refusee';
    if (Notification.permission === 'granted') return 'accordee';
    if (Notification.permission === 'denied') return 'refusee';
    return 'non-demandee';
  }
  async demanderPermission(): Promise<PermissionNotification> {
    if (typeof Notification === 'undefined') return 'refusee';
    const r = await Notification.requestPermission();
    return r === 'granted' ? 'accordee' : 'refusee';
  }
  async programmerRappelMensuel(jourDuMois: number, message: string): Promise<void> {
    // Simulation : on mémorise le rappel ; aucune planification réelle sur le web.
    localStorage.setItem(CLE_RAPPEL, JSON.stringify({ jourDuMois, message }));
  }
  async annulerRappel(): Promise<void> {
    localStorage.removeItem(CLE_RAPPEL);
  }
}

export class VerrouillageSimule implements Verrouillage {
  async estActif() {
    return localStorage.getItem(CLE_VERROU) === '1';
  }
  async activer() {
    localStorage.setItem(CLE_VERROU, '1');
  }
  async desactiver() {
    localStorage.removeItem(CLE_VERROU);
  }
  async deverrouiller() {
    return true;
  }
}

export class PartageWeb implements PartageFichier {
  async exporter(nom: string, contenu: string, typeMime: string): Promise<void> {
    const url = URL.createObjectURL(new Blob([contenu], { type: typeMime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nom;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
  importer(accept: string): Promise<{ nom: string; contenu: string } | undefined> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.onchange = async () => {
        const f = input.files?.[0];
        resolve(f ? { nom: f.name, contenu: await f.text() } : undefined);
      };
      input.oncancel = () => resolve(undefined);
      input.click();
    });
  }
}

export function creerNatifWeb(): Natif {
  return {
    notifications: new NotificationsWeb(),
    verrouillage: new VerrouillageSimule(),
    partage: new PartageWeb(),
  };
}
