import type { ScriptWords } from '../lib/languages/script/index.ts';

declare global {
	/** Of the language of the page. Its own small script leaves them here, before the one that says them (RecordScript.svelte). */
	var scriptWords: ScriptWords | undefined;
}
/** Without its words the script does nothing, and the page says what it says to those who have no script. */
export const hasWords = () => globalThis.scriptWords !== undefined;
export const said = (): ScriptWords => globalThis.scriptWords!;
