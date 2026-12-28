/** Beginning of the names of all that this site keeps of itself. What readers have noted is somewhere else and never touched. */
export const OURS = 'space-test-';

export async function forget(): Promise<void> {
	for (const name of await caches.keys()) if (name.startsWith(OURS)) await caches.delete(name);
}
