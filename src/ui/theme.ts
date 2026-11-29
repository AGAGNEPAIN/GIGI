export type Theme = 'clair' | 'sombre' | 'systeme';

export function appliquerTheme(theme: Theme, racine: HTMLElement = document.documentElement): void {
  if (theme === 'systeme') racine.removeAttribute('data-theme');
  else racine.setAttribute('data-theme', theme === 'sombre' ? 'dark' : 'light');
}
