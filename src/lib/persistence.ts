/**
 * Asks the browser not to evict this site's IndexedDB under storage pressure
 * (and, on Safari, to exempt it from the idle-site cleanup where it can).
 * It is a request, not a guarantee, so the answer is informational and the app
 * never blocks on it. Every failure resolves to `false`.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
    if (!storage?.persist) return false;
    if (await storage.persisted?.()) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}
