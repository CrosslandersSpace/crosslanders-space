import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/** What the deploy needs of Cloudflare. All of it is about the one Worker of the test site. */
export type Cloud = {
	/** The version that readers get. null: there is no Worker yet. */
	live(): Promise<string | null>;
	/** null: it did not go. */
	send(): Promise<{ address: string; version: string } | null>;
	backTo(version: string): Promise<boolean>;
	/** Only the page that says that the site is paused. */
	pause(): Promise<boolean>;
};
/** The versions that passed the look on the internet, newest last. */
export type Passed = { read(): Promise<string[]>; write(versions: string[]): Promise<void> };

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const passedIn = (file: string): Passed => ({
	read: async () => {
		const text = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => {
			if (error.code === 'ENOENT') return '[]';
			throw error;
		});
		return (JSON.parse(text) as string[]).filter((v) => ID.test(v));
	},
	write: async (versions) => {
		await mkdir(dirname(file), { recursive: true });
		await writeFile(file, JSON.stringify(versions.slice(-10)));
	}
});

/**
 * To the newest version that passed and is not `bad`, never simply to the one before: that one can be as bad.
 * Without any the site is paused. `where`: what readers have now; null: neither worked.
 */
export async function goBack(cloud: Cloud, passed: Passed, bad: string | null): Promise<string | 'paused' | null> {
	for (const version of (await passed.read()).filter((v) => v !== bad).reverse()) {
		if ((await cloud.backTo(version)) && (await cloud.live()) === version) {
			// What was newer is not what a later way back should lead to.
			const all = await passed.read();
			await passed.write(all.slice(0, all.indexOf(version) + 1));
			return version;
		}
	}
	return (await cloud.pause()) ? 'paused' : null;
}

/** Sends the files, looks, and goes back if something is wrong. true: the new version is there and passed. */
export async function deploy(cloud: Cloud, passed: Passed, look: (address: string) => Promise<boolean>, say: (words: string) => void): Promise<boolean> {
	const sent = await cloud.send();
	// It may have gone out all the same, and only the answer is missing.
	const fine = sent !== null && (await look(sent.address).catch(() => false));
	if (sent && fine) {
		await passed.write([...(await passed.read()).filter((v) => v !== sent.version), sent.version]);
		return true;
	}
	if (!sent && (await cloud.live().catch(() => null)) === (await passed.read()).at(-1)) {
		say('Nothing was sent. Readers still have the last version that passed.');
		return false;
	}
	const where = await goBack(cloud, passed, sent?.version ?? null);
	say(where === null ? 'WRONG AND STILL THERE: neither the way back nor the pause worked.' : where === 'paused' ? 'No version has passed yet: the site is paused.' : `Back to the last version that passed: ${where}`);
	return false;
}
