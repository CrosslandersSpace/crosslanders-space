import { bringScripts, bringStyles, pageFrom } from './bring.ts';
import { element } from './page.ts';

/** The place at the side for the thing that is open: its small picture at once, then the large one or its model. */
export function openLook(place: HTMLElement, closed: () => void) {
	const stage = place.querySelector<HTMLElement>('[data-part="stage"]')!;
	const facts = place.querySelector<HTMLElement>('[data-part="facts"]')!;
	let asked: AbortController | null = null;
	let shown: string | null = null;
	/** Which of its looks is wanted. */
	let wanted: number | undefined;
	const choose = () => wanted !== undefined && stage.querySelectorAll<HTMLInputElement>('[data-looks] input')[wanted]?.click();
	const leave = () => {
		asked?.abort();
		document.dispatchEvent(new CustomEvent('screen-out', { detail: [stage] }));
		stage.replaceChildren();
	};
	const close = () => {
		leave();
		shown = null;
		place.hidden = true;
		closed();
	};
	place.querySelector('[data-part="close"]')!.addEventListener('click', close);
	document.addEventListener('keydown', (event) => event.key === 'Escape' && !place.hidden && !document.querySelector('dialog[open]') && close());
	return {
		close,
		show(id: string, address: string, small: string | undefined, about: HTMLElement[], look?: number) {
			wanted = look;
			facts.replaceChildren(...about);
			facts.scrollTop = 0;
			place.hidden = false;
			if (shown === id) return void choose();
			shown = id;
			leave();
			if (small) stage.append(element('img', { src: small, alt: '', className: 'soon' }));
			const now = (asked = new AbortController());
			void (async () => {
				const answer = await fetch(address, { signal: now.signal, headers: { accept: 'text/html' } });
				if (!answer.ok) return;
				const page = pageFrom(await answer.text(), answer.url);
				const thing = page.querySelector('[data-look-of]');
				await bringStyles(page);
				if (!thing || now.signal.aborted) return;
				stage.replaceChildren(document.importNode(thing, true));
				choose();
				bringScripts(page);
				document.dispatchEvent(new CustomEvent('screen-in', { detail: [stage] }));
				// Without its large picture the small one stays.
			})().catch(() => {});
		}
	};
}
