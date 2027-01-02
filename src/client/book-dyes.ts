import type { BookWords } from '../lib/book/words.ts';
import { byColour, COLOURS, familyOf, type Colour } from '../lib/colours.ts';
import { dyeingIn, type Dyeing } from './dyeing.ts';
import { element } from './page.ts';

/*
 * Choosing a dye by what the thing looks like in it: the thing itself stands there once for every colour, drawn by the
 * device while the reader looks. The other way shows only the colours, close together.
 */
type Page = {
	w: BookWords;
	fill(words: string, values: Record<string, number>): string;
	hasDye(dye: string): boolean;
	noteDye(dye: string): void;
	/** Only while a board is made. */
	making(): boolean;
	countOn(id: string, dye: string | null): number;
	pin(id: string, dye: string | null, dyeing: Dyeing): void;
	chosen(): void;
};
export type Dyes = {
	/** Closes what is open. True: something was. */
	close(): boolean;
	/** The thing at the side is another one. `change`: the colour of something on a board is being chosen. */
	begin(id: string, name: string, change?: { from: string | null; to(dye: string | null, dyeing: Dyeing): void }): void;
	/** The colours of something that the figure wears. On a phone they stand in `host`. */
	of(worn: Worn): void;
	/** Nothing is at the side any more. */
	end(): void;
	/** The colour of the thing at the side. */
	now(): { dye: string | null; dyeing: Dyeing } | null;
	paint(): void;
};
/** `places`: what else of it takes a dye. `everywhere`: gives a dye to all that is worn. */
export type Worn = { id: string; name: string; dyeing: Dyeing; host: HTMLElement; places: { words: string; isOn: boolean; go(): void }[]; everywhere(dye: string | null): void };
type Way = 'finished' | 'dyes';

export function openDyes(root: HTMLElement, page: Page): Dyes {
	const { w } = page;
	const stage = root.querySelector<HTMLElement>('[data-part="stage"]')!;
	const list = root.querySelector<HTMLElement>('[data-part="list"]')!;
	const facts = root.querySelector<HTMLElement>('[data-part="facts"]')!;
	const narrow = matchMedia('(max-width: 45rem)');
	let thing: { id: string; name: string; change?: Parameters<Dyes['begin']>[2] } | null = null;
	let way: Way = 'finished';
	let open: { sheet: HTMLElement; over: AbortController; paint(): void } | null = null;
	const asked = () => {
		const model = stage.querySelector('[data-model]');
		return model && dyeingIn(model);
	};
	const button = () => stage.querySelector<HTMLElement>('[data-dye-open]');
	const close = () => {
		if (!open) return false;
		open.over.abort();
		open.sheet.remove();
		open = null;
		list.inert = false;
		root.classList.remove('dyeing');
		button()?.setAttribute('aria-expanded', 'false');
		return true;
	};
	const swatchOf = (tints: string[] | undefined) => {
		const dot = element('i', { className: 'dot' });
		const each = 100 / (tints?.length || 1);
		if (tints?.length) dot.style.setProperty('background', `linear-gradient(135deg, ${tints.map((t, i) => `${t} ${i * each}% ${(i + 1) * each}%`).join(', ')})`);
		return dot;
	};

	async function show(worn?: Worn): Promise<void> {
		const dyeing = worn?.dyeing ?? asked();
		const about = worn ?? thing;
		if (!about || !dyeing) return;
		close();
		const { id, name } = about;
		const change = worn ? undefined : thing?.change;
		const host = worn?.host ?? facts;
		const over = new AbortController();
		const sheet = element('section', { className: 'dye-sheet', ariaLabel: `${w.dyeing}: ${name}` });
		const paints: (() => void)[] = [];
		const mine = { sheet, over, paint: () => paints.forEach((one) => one()) };
		open = mine;
		root.classList.add('dyeing');
		button()?.setAttribute('aria-expanded', 'true');
		if (narrow.matches) host.prepend(sheet);
		else {
			list.after(sheet);
			list.inert = true;
		}
		const tints = await dyeing.tints().catch(() => new Map<string, string[]>());
		if (open !== mine) return;
		const mainOf = (dye: string) => tints.get(dye)?.[0];
		const family = new Map(dyeing.dyes.flatMap((d) => { const colour = mainOf(d.id); return colour ? [[d.id, familyOf(colour)] as const] : []; }));
		const dyes = [...dyeing.dyes].sort((a, b) => {
			const [one, two] = [mainOf(a.id), mainOf(b.id)];
			return one && two ? byColour(one, two) || Number(a.id) - Number(b.id) : Number(!one) - Number(!two);
		});
		let [colour, owned, plain]: [Colour | '', boolean, boolean] = ['', false, false];
		const cards = element('ul', { className: 'dye-cards' });
		const none = element('p', { className: 'none', textContent: w.none, hidden: true });
		const said = element('b', { className: 'dye-now' });

		const drawing = new IntersectionObserver((seen) => {
			for (const { isIntersecting, target } of seen) {
				if (!isIntersecting || way !== 'finished') continue;
				const canvas = target.querySelector('canvas')!;
				drawing.unobserve(target);
				void dyeing.draw((target as HTMLElement).dataset.dye || null, canvas, over.signal).then((was) => was && (canvas.dataset.drawn = ''), () => {});
			}
		}, { root: narrow.matches ? host : sheet, rootMargin: '150px 0px' });
		over.signal.addEventListener('abort', () => drawing.disconnect());

		const cardOf = (dye: { id: string; name: string } | null) => {
			const words = dye?.name ?? w.original;
			const choose = element('button', { type: 'button', className: 'open', title: words }, element('canvas', { width: 2, height: 2 }), swatchOf(dye ? tints.get(dye.id) : undefined), element('b', { textContent: words }));
			choose.addEventListener('click', () => {
				dyeing.choose(dye?.id ?? null);
				change?.to(dye?.id ?? null, dyeing);
				page.chosen();
				mine.paint();
			});
			const card = element('li', { className: 'piece' }, choose);
			card.dataset.dye = dye?.id ?? '';
			if (dye) {
				const mark = element('button', { type: 'button', className: 'mark', ariaLabel: `${w.haveDye}: ${words}`, title: w.haveDye });
				mark.addEventListener('click', () => page.noteDye(dye.id));
				card.append(mark);
				paints.push(() => {
					mark.setAttribute('aria-pressed', String(page.hasDye(dye.id)));
				});
			}
			const pin = element('button', { type: 'button', className: 'pin', ariaLabel: `${w.put}: ${words}`, textContent: '+' });
			pin.addEventListener('click', () => page.pin(id, dye?.id ?? null, dyeing));
			const count = element('i', { className: 'pins' });
			card.append(pin, count);
			paints.push(() => {
				const on = page.countOn(id, dye?.id ?? null);
				const isNow = dyeing.chosen() === (dye?.id ?? null);
				choose.setAttribute('aria-pressed', String(isNow));
				card.classList.toggle('chosen', isNow);
				if (isNow) said.textContent = words;
				count.textContent = String(on);
				count.hidden = on === 0 || !page.making();
			});
			return card;
		};
		const all = [{ card: cardOf(null), dye: null }, ...dyes.map((dye) => ({ card: cardOf(dye), dye }))];
		cards.append(...all.map((a) => a.card));
		const narrowed = () => {
			let n = 0;
			for (const { card, dye } of all) {
				card.hidden = dye === null ? colour !== '' || owned : !((colour === '' || family.get(dye.id) === colour) && (!owned || page.hasDye(dye.id)) && (!plain || !dye.pattern));
				if (!card.hidden) n++;
			}
			none.hidden = n > 0;
		};
		const switchOf = (words: string, className: string, isOn: () => boolean, act: () => void) => {
			const one = element('button', { type: 'button', className, textContent: words });
			one.addEventListener('click', () => {
				act();
				narrowed();
				mine.paint();
			});
			paints.push(() => one.setAttribute('aria-pressed', String(isOn())));
			return one;
		};
		const familyShown = (one: Colour) => {
			const made = switchOf('', 'hue', () => colour === one, () => (colour = colour === one ? '' : one));
			Object.assign(made, { ariaLabel: w.colours[one], title: w.colours[one] });
			made.dataset.hue = one;
			return made;
		};
		const everywhereShown = ({ everywhere }: Worn) => {
			const one = element('button', { type: 'button', className: 'everywhere', textContent: w.everywhere });
			one.addEventListener('click', () => everywhere(dyeing.chosen()));
			return one;
		};
		const present = new Set(family.values());
		const ways = element('div', { className: 'views' }, ...(['finished', 'dyes'] as const).map((one) => switchOf(w.dyeWays[one], '', () => way === one, () => {
			way = one;
			sheet.dataset.way = way;
		})));
		ways.setAttribute('role', 'group');
		ways.ariaLabel = w.view;
		const back = element('button', { type: 'button', className: 'back-to', textContent: w.backToList });
		back.addEventListener('click', () => {
			close();
			button()?.focus();
		});
		sheet.dataset.way = way;
		if (worn) sheet.dataset.worn = '';
		sheet.append(
			element('header', {}, back, element('h2', {}, name, element('small', { textContent: page.fill(w.colourCount, { n: dyes.length + 1 }) })), ways),
			...(change ? [element('p', { className: 'for-board', textContent: w.colourOnBoard })] : []),
			element('div', { className: 'hues' }, switchOf(w.all, '', () => colour === '' && !owned && !plain, () => ([colour, owned, plain] = ['', false, false])), ...COLOURS.filter((c) => present.has(c)).map(familyShown), switchOf(w.dyesHad, '', () => owned, () => (owned = !owned)), ...(dyes.some((d) => d.pattern) ? [switchOf(w.noPattern, '', () => plain, () => (plain = !plain))] : [])),
			...(worn && worn.places.length > 1 ? [element('div', { className: 'hues' }, ...worn.places.map(({ words, isOn, go }) => { const one = element('button', { type: 'button', textContent: words }); one.setAttribute('aria-pressed', String(isOn)); one.addEventListener('click', go); return one; }))] : []),
			element('p', { className: 'dye-line' }, w.dyeNow, said, ...(worn ? [everywhereShown(worn)] : [])),
			cards,
			none
		);
		mine.paint();
		for (const { card } of all) drawing.observe(card);
		if (dyeing.chosen()) cards.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' });
	}

	stage.addEventListener(
		'click',
		(event) => {
			if (!(event.target as Element).closest('[data-dye-open]')) return;
			// Without this list it is a link to a page of its own.
			event.preventDefault();
			event.stopPropagation();
			if (!close()) void show();
		},
		{ capture: true }
	);
	let first = false;
	stage.addEventListener(
		'model-look',
		() => {
			// It says that it is there just before one can ask it.
			setTimeout(() => {
				const dyeing = asked();
				if (!first || !dyeing || !thing) return;
				first = false;
				if (!thing.change) return;
				if (thing.change.from) dyeing.choose(thing.change.from);
				void show();
			});
		},
		{ capture: true }
	);
	// Another grade of the same thing looks otherwise.
	stage.addEventListener('change', (event) => (event.target as HTMLElement).matches('[data-looks] input') && open && setTimeout(() => void show(), 300));
	narrow.addEventListener('change', close);
	return {
		close,
		begin(id, name, change) {
			const isSame = thing?.id === id;
			thing = { id, name, ...(change && { change }) };
			close();
			stage.toggleAttribute('data-asked', change !== undefined);
			const dyeing = isSame ? asked() : null;
			first = !dyeing;
			if (!change) return;
			// Its picture stands there, and the model waits to be asked for.
			if (!dyeing) return isSame ? stage.querySelector<HTMLElement>('[data-part="open"]:not([hidden])')?.click() : undefined;
			dyeing.choose(change.from);
			void show();
		},
		of: (worn) => void show(worn),
		end() {
			close();
			thing = null;
		},
		now: () => {
			const dyeing = asked();
			return dyeing && { dye: dyeing.chosen(), dyeing };
		},
		paint: () => open?.paint()
	};
}
