import type {
  Natif,
  Notifications,
  PartageFichier,
  PermissionNotification,
  Verrouillage,
} from './natif';

const CLE_RAPPEL = 'gigi:natif:rappel';
const CLE_VERROU = 'gigi:natif:verrou';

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
    return r === 'granted' ? 'accordee' : r === 'denied' ? 'refusee' : 'non-demandee';
  }
  async programmerRappelMensuel(jourDuMois: number, message: string): Promise<void> {
    // Simulation : on mémorise le rappel ; aucune planification réelle sur le web.
    localStorage.setItem(CLE_RAPPEL, JSON.stringify({ jourDuMois, message }));
  }
  async annulerRappel(): Promise<void> {
    localStorage.removeItem(CLE_RAPPEL);
  }
}

/** Simulation pour le dev et les tests : n'authentifie rien. Ne jamais l'utiliser pour protéger de vraies données. */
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
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  importer(accept: string): Promise<{ nom: string; contenu: string } | undefined> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.style.display = 'none';
      document.body.append(input);
      const fin = (v?: { nom: string; contenu: string }) => {
        input.remove();
        resolve(v);
      };
      input.addEventListener('cancel', () => fin());
      input.addEventListener('change', async () => {
        const f = input.files?.[0];
        if (!f) return fin();
        try {
          fin({ nom: f.name, contenu: await f.text() });
        } catch {
          fin();
        }
      });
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
