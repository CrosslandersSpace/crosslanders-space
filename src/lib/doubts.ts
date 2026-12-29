import { getContext, setContext } from 'svelte';

/**
 * What a page is not sure of, and where it has something from, stands once at its end (AboutPage.svelte). The parts above
 * put it aside while they are made, and show at most one word of it. So nothing that was said is lost: what is not shown is there.
 */
export type Doubt = { words: string; /** What it is about, each once. None: all of the page. */ about: string[] };
type Aside = { all: Doubt[]; put: (words: string, about?: string[]) => void };
const ASIDE = Symbol('aside');
const PART = Symbol('part');

/** Begins to collect for the parts below. */
export function collectDoubts(): Aside {
	const all: Doubt[] = [];
	const put: Aside['put'] = (words, about = []) => {
		const text = words.trim();
		if (text === '') return;
		const said = all.find((d) => d.words === text);
		if (!said) all.push({ words: text, about: [...new Set(about)] });
		// What holds for the whole page stays so.
		else if (said.about.length > 0) said.about = about.length > 0 ? [...new Set([...said.about, ...about])] : [];
	};
	return setContext(ASIDE, { all, put });
}
/** The parts below say all that they know where they stand. */
export const sayAll = () => setContext<Aside | null>(ASIDE, null);
/** null: nobody collects here, so a part says it itself. */
export const aside = () => getContext<Aside | null | undefined>(ASIDE) ?? null;
/** The title of the part around, for what it puts aside. */
export const namePart = (title: () => string) => setContext(PART, title);
export const partAround = (): string[] => {
	const title = getContext<(() => string) | undefined>(PART);
	return title ? [title()] : [];
};
/** Puts aside what a part has to say about itself. false: nobody collects, so it has to be said there. */
export function putAside(words: string, about?: string[]): boolean {
	const to = aside();
	to?.put(words, about ?? partAround());
	return to !== null;
}

const FLAT = Symbol('flat');
/** Below a tab the parts are open: the tab is what opens. */
export const flatten = () => setContext(FLAT, true);
export const isFlat = () => getContext(FLAT) === true;
