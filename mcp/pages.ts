import type { Assistant } from './clients';

/** The pages of the server, in French like the app. The approval itself happens in consent/consent.ts. */

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const frame = (title: string, body: string) => `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
<link rel="icon" href="/icon.svg">
<link rel="stylesheet" href="/consent.css">
</head>
<body>
<main>
<img src="/icon.svg" alt="" width="72" height="72">
${body}
</main>
</body>
</html>
`;

/** `redirectUri` was checked: it is one of this assistant. */
export function approvalPage(assistant: Assistant, redirectUri: string): string {
  const host = new URL(redirectUri).hostname;
  const local = host === 'localhost' || host === '127.0.0.1';
  const name = local ? 'Claude Code' : assistant.name;
  return frame(
    `Connecter ${name} à GIGI`,
    `<h1>Connecter ${name} à GIGI</h1>
<p>${name} pourra <strong>lire</strong> votre budget en ligne : revenus, postes, soldes et mois. Il ne pourra rien modifier.</p>
<p>Ce qu’il lit est envoyé à ${assistant.company}, l’éditeur de ${assistant.name}, pour répondre à vos questions.</p>
<p class="note">Vous reviendrez sur : <strong>${escape(host)}</strong>${local ? ', un programme de cet ordinateur' : ''}. Ne continuez que si vous venez de demander cette connexion.</p>
<p id="problem" class="problem" role="alert" hidden></p>
<button id="approve" type="button" disabled>Autoriser avec Google</button>
<p class="note">Fermez cette page pour refuser.</p>
<noscript><p class="problem">Cette page a besoin de JavaScript.</p></noscript>
<script type="module" src="/consent.js"></script>`,
  );
}

export const errorPage = (detail: string): string =>
  frame(
    'Connexion impossible',
    `<h1>Connexion impossible</h1>
<p>Cette demande n’est pas valable. Recommencez depuis votre assistant.</p>
<p class="note">${escape(detail)}</p>`,
  );
