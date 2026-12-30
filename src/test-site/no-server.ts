import { noAssets } from '../lib/server/assets/source.ts';
import { noArticles } from '../lib/server/editorial/source.ts';
import type { Connect, OpenSource } from '../lib/server/read-model/postgres.ts';
import type { WebProjection } from '../lib/contracts/web.ts';

/**
 * Takes the place of the database and of the invented sample in the public test site, which has a release in files and
 * asks neither: the worker that every reader loads first is smaller without them.
 */
export class ReleaseChanged extends Error {}
export class NotConnected extends Error {
	readonly late = false;
}
const none = (): never => {
	throw new Error('the test site has no database');
};
export const connectTo = (): Connect => none;
export const openPostgresSource = async (): Promise<OpenSource> => none();
export const sample: WebProjection = { release: null, entities: [], shops: [], labels: [], kinds: [], templates: [], texts: [], textStates: [], dialogues: [], dialogueTexts: [] };
export const sampleAssets = noAssets;
export const sampleArticleSource = noArticles;
