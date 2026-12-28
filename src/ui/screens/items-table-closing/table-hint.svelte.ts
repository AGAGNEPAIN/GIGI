/** "Touchez un montant pour le modifier": shown above the table until an amount has been opened once on this device. */
const KEY = 'gigi.tableHint';

function readLearnt(): boolean {
  try {
    return localStorage.getItem(KEY) === 'done';
  } catch {
    return false;
  }
}

class TableHint {
  visible = $state(!readLearnt());
  learnt(): void {
    this.visible = false;
    try {
      localStorage.setItem(KEY, 'done');
    } catch {
      // Private mode: the hint comes back on the next visit.
    }
  }
}

export const tableHint = new TableHint();
