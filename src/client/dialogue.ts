/**
 * A dialogue as in the game: one line after the other, with who speaks, and the answers of the player as buttons.
 * All lines are in the page already, in a list for each variant. This only walks through that list, and it knows no more
 * about the order than the list says: where that ends or is not proven, it stops and says what the list says there.
 *
 * It begins with a press. It is a step of its own: the button of the browser that goes back ends it.
 */
const steps = (list: Element | null | undefined) => (list ? [...list.children] : []);
/** Marks for the reader of the list. Here one goes on over them. */
const SILENT = ['joined'];

function begin(room: HTMLElement): void {
	const talk = room.querySelector<HTMLElement>('.talk')!;
	const [who, words, turn] = ['.who', '.words', '[data-turn]'].map((s) => talk.querySelector<HTMLElement>(s)!);
	const answers = room.querySelector<HTMLElement>('[data-answers]')!;
	const [before, next] = [...turn!.querySelectorAll<HTMLButtonElement>('[data-turn-by]')];
	const back = room.querySelector('[data-back]');
	const first = { lang: who!.getAttribute('lang'), words: [...words!.childNodes] };
	const heading = [...who!.childNodes];
	/** The look of what a resident says. */
	const like = words!.querySelector('[data-piece]')!.className;
	/** The lines that were shown, and the button that all began with. */
	let way: Element[] = [];
	let from: HTMLButtonElement | null = null;

	/** What stands behind this one: in its list, behind the choice that it is an answer of, or in the part it leads to. */
	function after(step: Element | null): Element | null {
		const at = step?.nextElementSibling ?? null;
		if (!at) {
			const choice = step?.parentElement?.closest('[data-step="choice"]') ?? null;
			return choice ? after(choice) : null;
		}
		return settle(at);
	}
	function settle(at: Element): Element | null {
		const kind = at.getAttribute('data-step')!;
		if (SILENT.includes(kind)) return after(at);
		if (kind !== 'go') return at;
		let part = document.getElementById(at.querySelector('a')!.hash.slice(1));
		while (part && !part.matches('ol')) part = part.nextElementSibling as HTMLElement | null;
		const start = steps(part)[0];
		return start ? settle(start) : null;
	}
	const chosen = (option: Element): Element | null => {
		const start = steps(option.querySelector(':scope > ol'))[0];
		return start ? settle(start) : after(option.closest('[data-step="choice"]'));
	};

	function show(step: Element): void {
		const line = step.getAttribute('data-step') === 'line' ? step : null;
		const name = line?.querySelector(':scope > strong');
		who!.hidden = !name;
		who!.replaceChildren(...(name ? [...name.cloneNode(true).childNodes] : []));
		const lang = name?.getAttribute('lang');
		if (lang) who!.setAttribute('lang', lang);
		else who!.removeAttribute('lang');
		const piece = document.createElement(line ? 'blockquote' : 'p');
		piece.className = like;
		for (const child of line ? [...line.children].filter((e) => e !== name) : step.getAttribute('data-step') === 'choice' ? step.querySelectorAll(':scope > .part') : [step]) {
			const p = document.createElement('p');
			if (child.matches('.note')) p.className = 'note';
			p.append(...child.cloneNode(true).childNodes);
			piece.append(p);
		}
		words!.replaceChildren(piece);
		words!.closest('[data-says]')!.scrollTop = 0;
		const choice = step.getAttribute('data-step') === 'choice' ? step : null;
		const on = choice ? null : after(step);
		// As in the game: the answers stand below the line that they answer.
		const asked = choice ?? (on?.getAttribute('data-step') === 'choice' ? on : null);
		const buttons = [...(asked?.querySelectorAll(':scope > ul > li') ?? [])].map((option) => {
			const button = document.createElement('button');
			button.type = 'button';
			button.append(...option.querySelector('.said, .turn > div')!.cloneNode(true).childNodes);
			button.addEventListener('click', () => {
				const to = chosen(option);
				if (to) go(to);
				else end();
			});
			return button;
		});
		answers.replaceChildren(...buttons);
		answers.hidden = buttons.length === 0;
		const had = document.activeElement;
		before!.disabled = way.length < 2;
		next!.disabled = buttons.length > 0 || !on;
		next!.onclick = () => on && go(on);
		if (!had?.isConnected || had === document.body || (had instanceof HTMLButtonElement && had.disabled)) (next!.disabled ? (answers.querySelector('button') ?? words!) : next!).focus({ preventScroll: true });
	}
	const go = (step: Element) => {
		way.push(step);
		show(step);
	};
	before!.addEventListener('click', () => {
		if (way.length < 2) return;
		way.pop();
		show(way.at(-1)!);
	});

	function play(button: HTMLButtonElement): void {
		const start = steps(document.getElementById(button.dataset['play']!)?.querySelector('ol'))[0];
		const at = start && settle(start);
		if (!at) return;
		from = button;
		way = [];
		room.dataset['playing'] = '';
		words!.setAttribute('aria-live', 'polite');
		words!.tabIndex = -1;
		turn!.hidden = false;
		go(at);
	}
	function end(): void {
		if (from) history.back();
	}
	function leave(): void {
		if (!from) return;
		delete room.dataset['playing'];
		words!.removeAttribute('aria-live');
		who!.hidden = false;
		who!.replaceChildren(...heading);
		if (first.lang) who!.setAttribute('lang', first.lang);
		else who!.removeAttribute('lang');
		words!.replaceChildren(...first.words);
		turn!.hidden = true;
		answers.hidden = true;
		from.focus();
		from = null;
	}
	for (const button of room.querySelectorAll<HTMLButtonElement>('[data-play]')) {
		button.hidden = false;
		button.addEventListener('click', () => {
			history.pushState({ dialogue: button.dataset['play'] }, '');
			play(button);
		});
	}
	const gone = new AbortController();
	const listen = { signal: gone.signal, capture: true };
	addEventListener(
		'popstate',
		(event) => {
			leave();
			const at = (event.state as { dialogue?: string } | null)?.dialogue;
			const button = at && [...room.querySelectorAll<HTMLButtonElement>('[data-play]')].find((b) => b.dataset['play'] === at);
			if (button) play(button);
		},
		listen
	);
	back?.addEventListener(
		'click',
		(event) => {
			if (!from) return;
			event.preventDefault();
			event.stopPropagation();
			end();
		},
		listen
	);
	document.addEventListener('screen-out', () => gone.abort(), { once: true });
	// A press on the words goes on, as in the game.
	words!.parentElement!.addEventListener('click', (event) => {
		if (from && !(event.target as Element).closest('a, button') && getSelection()?.isCollapsed !== false && !next!.disabled) next!.click();
	});
}
/** Only the screen itself comes with a step in place, not what stands around it on its page. */
const all = () => document.querySelectorAll<HTMLElement>('[data-screen] [data-answers]:not([data-live])').forEach((answers) => {
	answers.dataset['live'] = '';
	begin(answers.closest<HTMLElement>('[data-screen]')!);
});
all();
document.addEventListener('screen-in', all);
