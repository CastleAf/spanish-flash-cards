export async function ensurePersistentStorage(
  storage:
    | Pick<StorageManager, 'persisted' | 'persist'>
    | undefined = typeof navigator === 'undefined'
    ? undefined
    : navigator.storage,
): Promise<boolean> {
  try {
    if (!storage?.persisted || !storage.persist) return false;
    return (await storage.persisted()) || (await storage.persist());
  } catch {
    return false;
  }
}
