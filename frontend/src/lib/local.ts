// localStorage : préférences d'affichage, et lecture des données de l'ancienne version.
export function read<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(`routalis:${key}`)!) as T) ?? fallback; } catch { return fallback; }
}
export function write(key: string, value: unknown) {
  try { localStorage.setItem(`routalis:${key}`, JSON.stringify(value)); } catch { /* stockage bloqué : la préférence ne sera pas retenue */ }
}

/**
 * Envoie une fois au serveur une donnée que l'ancienne version gardait dans ce navigateur.
 * L'original n'est pas effacé. En cas d'échec, l'erreur remonte et la reprise sera retentée.
 */
export async function migrateOnce<T>(key: string, send: (value: T) => Promise<unknown>) {
  const value = read<T | null>(key, null);
  if (value === null || read(`migre:${key}`, false)) return;
  await send(value);
  write(`migre:${key}`, true);
}
