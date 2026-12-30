import type { Dyeing } from './dyeing.ts';

/** Small pictures of things in the colours that the reader has pinned. The device draws them itself, so it keeps them: without one the thing stands there in its own colour with that of the dye beside it. */
const DATABASE = 'crosslanders-space-dyed';
const TABLE = 'pictures';
const SIZE = { width: 240, height: 200 };
const keyOf = (id: string, dye: string) => `${id}:${dye}`;

export type DyedPictures = {
	/** Undefined: it was not drawn on this device. */
	get(id: string, dye: string): string | undefined;
	draw(id: string, dye: string, dyeing: Dyeing): Promise<void>;
};
export async function openDyed(): Promise<DyedPictures> {
	const known = new Map<string, string>();
	const base = await new Promise<IDBDatabase | null>((done) => {
		try {
			const asked = indexedDB.open(DATABASE, 1);
			asked.onupgradeneeded = () => asked.result.createObjectStore(TABLE);
			asked.onsuccess = () => done(asked.result);
			asked.onerror = asked.onblocked = () => done(null);
		} catch {
			done(null);
		}
	});
	if (base) {
		base.onversionchange = () => base.close();
		await new Promise<void>((done) => {
			const cursor = base.transaction(TABLE).objectStore(TABLE).openCursor();
			cursor.onerror = () => done();
			cursor.onsuccess = () => {
				const at = cursor.result;
				if (!at) return done();
				known.set(String(at.key), String(at.value));
				at.continue();
			};
		});
	}
	return {
		get: (id, dye) => known.get(keyOf(id, dye)),
		async draw(id, dye, dyeing) {
			const key = keyOf(id, dye);
			if (known.has(key)) return;
			const canvas = Object.assign(document.createElement('canvas'), SIZE);
			if (!(await dyeing.draw(dye, canvas, new AbortController().signal))) return;
			const picture = canvas.toDataURL('image/webp', 0.85);
			known.set(key, picture);
			try {
				base?.transaction(TABLE, 'readwrite').objectStore(TABLE).put(picture, key);
			} catch {
				// Then it is drawn again another time.
			}
		}
	};
}
