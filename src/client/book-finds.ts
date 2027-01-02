import type { LibrarySet, LibraryShelf, LibrarySlot, Word } from '../lib/book/make.ts';
import type { BookWords } from '../lib/book/words.ts';
import { LUNKER_GRADE } from '../lib/contracts/book.ts';
import { element } from './page.ts';

/*
 * The finds stand as in the library of the game: kind, season, set, and in a set one place for each grade. So a reader can
 * go through both side by side. A press on the circle notes one place, and the button of a set all of them.
 */
type Page = {
	w: BookWords;
	number: Intl.NumberFormat;
	list: HTMLElement;
	index: HTMLElement;
	seasons: HTMLElement;
	chosen: { shelf: string; season: string; q: string; own: string; limit: string; tag: string };
	changed(): void;
	fits(slot: LibrarySlot): boolean;
	has(slot: LibrarySlot): boolean;
	set(slots: LibrarySlot[], yes: boolean): void;
	/** Follows the marks until the next list. */
	paints(show: () => void): void;
	pictureOf(id: string, size: number): HTMLElement;
	named(word: Word, tag?: 'b' | 'span'): HTMLElement;
	itemName(id: string): Word;
	placeName(id: string): Word;
	starsOf(slot: LibrarySlot): number;
	look(slot: LibrarySlot): void;
	empty(): HTMLElement;
};
export const pictureKey = ([id, grade]: LibrarySlot) => (grade === undefined ? id : `${id}.${grade}`);
const slotsIn = (sets: LibrarySet[]) => sets.flatMap((s) => s.slots);

export function openLibrary(library: LibraryShelf[], page: Page) {
	const { w, chosen, number } = page;
	const howMany = (slots: LibrarySlot[]) => slots.filter((s) => page.has(s)).length;
	const countShown = (slots: LibrarySlot[]) => {
		const place = element('small');
		page.paints(() => (place.textContent = chosen.own === 'no' && howMany(slots) < slots.length ? w.leftOver.replace('{n}', number.format(slots.length - howMany(slots))) : `${number.format(howMany(slots))} / ${number.format(slots.length)}`));
		return place;
	};
	const gradeWords = (slot: LibrarySlot) => (slot[1] === LUNKER_GRADE ? w.lunker : '★'.repeat(page.starsOf(slot)));
	/** One place in the library. `named`: its name stands below it, else below several. */
	function placeShown(slot: LibrarySlot, named: boolean): HTMLElement {
		const name = page.itemName(slot[0]);
		const grade = gradeWords(slot);
		const said = `${name[0]}${grade ? ` ${grade}` : ''}`;
		const open = element('button', { type: 'button', className: 'open', ariaLabel: said }, page.pictureOf(pictureKey(slot), 90), ...(named ? [page.named(name, 'b')] : []));
		open.addEventListener('click', () => page.look(slot));
		const mark = element('button', { type: 'button', className: 'mark', ariaLabel: `${w.given}: ${said}`, title: w.given });
		mark.addEventListener('click', () => page.set([slot], !page.has(slot)));
		const shown = element('li', { className: named ? 'place named' : 'place' }, open, mark, ...(grade ? [element('i', { className: 'stars', textContent: grade })] : []));
		shown.dataset.id = slot[0];
		if (slot[1] !== undefined) shown.dataset.grade = String(slot[1]);
		page.paints(() => {
			const has = page.has(slot);
			mark.setAttribute('aria-pressed', String(has));
			shown.classList.toggle('have', has);
		});
		return shown;
	}
	/** What the button of a set has noted by itself: a second press takes back only that. */
	const noted = new Map<string, LibrarySlot[]>();
	function setShown(set: LibrarySet): HTMLElement | null {
		const slots = set.slots.filter((s) => page.fits(s));
		if (slots.length === 0) return null;
		const name = page.placeName(set.id);
		const whole = element('button', { type: 'button', className: 'whole' });
		whole.addEventListener('click', () => {
			const open = set.slots.filter((s) => !page.has(s));
			if (open.length > 0) {
				noted.set(set.id, open);
				page.set(open, true);
			} else {
				page.set(noted.get(set.id) ?? set.slots, false);
				noted.delete(set.id);
			}
		});
		const gets = element('span', { className: 'gets', title: w.setGives });
		for (const { id, amount } of set.gets ?? []) gets.append(element('span', { title: page.itemName(id)[0] }, page.pictureOf(id, 28), element('span', { className: 'raw', textContent: page.itemName(id)[0] }), amount === undefined ? '' : `×${number.format(amount)}`));
		const shown = element('section', { className: 'set' }, element('header', {}, page.named(name, 'b'), countShown(set.slots), ...(gets.childElementCount > 0 ? [gets] : []), whole));
		shown.dataset.set = set.id;
		page.paints(() => {
			const full = howMany(set.slots) === set.slots.length;
			whole.textContent = full ? `✓ ${w.wholeSet}` : w.allOfIt;
			whole.ariaLabel = `${full ? w.wholeSet : w.allOfIt}: ${name[0]}`;
			whole.setAttribute('aria-pressed', String(full));
			shown.classList.toggle('full', full);
		});
		// The same thing in several grades beside each other has its name once.
		const runs: { id: string; slots: LibrarySlot[] }[] = [];
		for (const slot of slots) {
			if (runs.at(-1)?.id === slot[0]) runs.at(-1)!.slots.push(slot);
			else runs.push({ id: slot[0], slots: [slot] });
		}
		const each = slots.length < set.slots.length || runs.length === slots.length;
		const places = element('ul', { className: each ? 'places each' : 'places' }, ...slots.map((s) => placeShown(s, each)));
		if (!each && !(runs.length === 1 && page.itemName(runs[0]!.id)[0] === name[0]))
			for (const run of runs) {
				const who = element('li', { className: 'who' }, page.named(page.itemName(run.id)));
				who.style.gridColumn = `span ${run.slots.length}`;
				places.append(who);
			}
		shown.append(places);
		return shown;
	}

	/** Looked for in all of the library. */
	const isSearched = () => chosen.q !== '' || chosen.limit !== '' || chosen.tag !== '';
	const shelfNow = () => library.find((s) => s.id === chosen.shelf) ?? library[0]!;
	const seasonNow = (shelf: LibraryShelf) => shelf.groups.find((g) => g.id === chosen.season) ?? shelf.groups[0]!;
	function chooseShelf(shelf: LibraryShelf) {
		// The same season stays, if this kind has it.
		const before = page.placeName(seasonNow(shelfNow()).id)[0];
		chosen.shelf = shelf.id;
		chosen.season = shelf.groups.find((g) => page.placeName(g.id)[0] === before)?.id ?? '';
		chosen.q = chosen.limit = chosen.tag = '';
		page.changed();
	}
	function seasonsShown(shelf: LibraryShelf): HTMLElement[] {
		if (shelf.groups.length < 2) return [];
		return shelf.groups.map((group) => {
			const button = element('button', { type: 'button' }, page.named(page.placeName(group.id)), countShown(slotsIn(group.sets)));
			button.dataset.value = group.id;
			button.setAttribute('aria-pressed', String(!isSearched() && group === seasonNow(shelf)));
			button.addEventListener('click', () => {
				chosen.season = group.id;
				chosen.q = chosen.limit = chosen.tag = '';
				page.changed();
			});
			return button;
		});
	}
	return {
		slots: library.flatMap((s) => s.groups.flatMap((g) => slotsIn(g.sets))),
		/** Returns how many places it shows. */
		show(): number {
			const now = shelfNow();
			const searched = isSearched();
			const groups = searched ? library.flatMap((shelf) => shelf.groups.map((group) => ({ shelf, group }))) : [{ shelf: now, group: seasonNow(now) }];
			let places = 0;
			const sections = groups.flatMap(({ shelf, group }) => {
				const sets = group.sets.map(setShown).filter((s) => s !== null);
				if (sets.length === 0) return [];
				places += group.sets.reduce((sum, s) => sum + s.slots.filter((slot) => page.fits(slot)).length, 0);
				const several = shelf.groups.length > 1;
				return [element('section', {}, element('h2', {}, page.named(page.placeName(shelf.id)), ...(several ? [' ', page.named(page.placeName(group.id))] : []), countShown(slotsIn(group.sets))), element('div', { className: 'sets' }, ...sets))];
			});
			const row = element('div', { className: 'seasons', role: 'group', ariaLabel: w.season }, ...seasonsShown(now));
			page.list.replaceChildren(...(row.childElementCount > 0 ? [row] : []), ...sections, ...(sections.length === 0 ? [page.empty()] : []));
			page.seasons.replaceChildren(...seasonsShown(now));
			page.seasons.hidden = now.groups.length < 2;
			page.index.replaceChildren(
				...library.map((shelf) => {
					const all = shelf.groups.flatMap((g) => slotsIn(g.sets));
					const button = element('button', { type: 'button' }, page.pictureOf(pictureKey(all[0]!), 50), element('span', {}, page.named(page.placeName(shelf.id), 'b'), countShown(all)));
					button.dataset.key = shelf.id;
					if (!searched && shelf === now) button.setAttribute('aria-current', 'true');
					button.addEventListener('click', () => chooseShelf(shelf));
					return button;
				})
			);
			page.index.hidden = false;
			page.list.scrollTop = 0;
			// What is chosen is in sight. Only once, and after the counts are there: they make the row longer.
			let moved = false;
			page.paints(() => {
				if (moved) return;
				moved = true;
				for (const place of [row, page.index]) {
					const on = place.querySelector('[aria-pressed=true], [aria-current]')?.getBoundingClientRect();
					const all = place.getBoundingClientRect();
					if (on) place.scrollLeft += on.left + on.width / 2 - all.left - all.width / 2;
				}
			});
			return places;
		},
		/** In the details of a thing that has several grades: its places from all sets. */
		gradesOf(id: string, grades: number[], follow: (show: () => void) => void): HTMLElement {
			return element('ul', { className: 'places grades', ariaLabel: w.given }, ...grades.map((grade) => {
				const slot: LibrarySlot = [id, grade];
				const words = gradeWords(slot) || w.noStar;
				const button = element('button', { type: 'button', ariaLabel: `${w.given}: ${words}`, title: words }, ...[page.pictureOf(pictureKey(slot), 48)].filter((p) => p.className !== 'blank'), element('i', { className: 'stars', textContent: words }));
				button.addEventListener('click', () => page.set([slot], !page.has(slot)));
				follow(() => button.setAttribute('aria-pressed', String(page.has(slot))));
				return element('li', {}, button);
			}));
		}
	};
}
