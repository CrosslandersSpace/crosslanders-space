import { otherSide, START, START_BELOW, START_PERSON, turned, writeLook, type Look, type Shown, type Wardrobe } from '../lib/models/scene.ts';
import type { DyePlace } from '../lib/contracts/assets.ts';
import { TOO_LONG } from '../client/bring.ts';
import { avatarOf, figureIn, keepFigure, keptFigure } from '../client/figure.ts';
import type { Dyeing, DyesOf } from '../client/dyeing.ts';
import { tell } from '../client/told.ts';
import { type Shift, shifted, shiftedAt } from '../lib/models/closer.ts';
import { openStage, type Source } from './stage.ts';

const STEP: Record<string, Parameters<typeof turned>[1]> = {
	left: { turn: -15 },
	right: { turn: 15 },
	up: { lift: 10 },
	down: { lift: -10 },
	nearer: { near: 1.25 },
	farther: { near: 0.8 }
};
/** From one view to the next, in milliseconds. */
const GLIDE = 420;
/** Of the one turn at the beginning, in milliseconds. */
const TURN = 7000;
const KEYS: Record<string, string> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'nearer', '=': 'nearer', '-': 'farther', '0': 'reset' };

/** What the page of the outfits gives: it has asked for everything already. */
export type Outfit = { wardrobe: Wardrobe; look: Pick<Look, 'things'> & Partial<Look>;
	/** Turns once around at the beginning, until the reader does something. */
	turning?: boolean;
};

/** One for the whole visit, and it moves to the place that is open: a browser has only a few of them, and takes the oldest away. */
let only: { canvas: HTMLCanvasElement; stage: ReturnType<typeof openStage> } | null = null;
function stageIn(place: HTMLElement): NonNullable<typeof only> {
	clearTimeout(unused);
	const there = place.querySelector('canvas')!;
	if (!only) {
		const canvas = document.createElement('canvas');
		// Throws without WebGL.
		const stage = openStage(canvas);
		only = { canvas, stage };
		canvas.addEventListener('webglcontextlost', () => {
			stage.empty();
			// It cannot be drawn on again.
			if (only?.canvas === canvas) only = null;
		});
	}
	const { canvas } = only;
	for (const name of canvas.getAttributeNames()) canvas.removeAttribute(name);
	for (const { name, value } of there.attributes) canvas.setAttribute(name, value);
	there.replaceWith(canvas);
	return only;
}
/** Ends what is open. `next`: the place that opens. */
let leave: ((next: HTMLElement) => void) | null = null;
/** Milliseconds. If nothing else is opened by then, it goes too, with all that it holds. */
const UNUSED = 2000;
let unused = 0;
function putAway(): void {
	only?.stage.empty();
	clearTimeout(unused);
	unused = window.setTimeout(() => {
		void only?.stage.close();
		only = null;
	}, UNUSED);
}

/** Milliseconds: the graphics need a moment before they can be had again. What is lost twice in so short a time stays away until the reader asks. */
const RETURNS = 400;
const AGAIN = 20_000;
let lostAt = -AGAIN;
/** When the page is seen: a browser takes the graphics mostly from pages that are not. */
const whenSeen = () =>
	new Promise<void>((done) => {
		const ask = () => {
			if (document.hidden) return;
			document.removeEventListener('visibilitychange', ask);
			setTimeout(done, RETURNS);
		};
		document.addEventListener('visibilitychange', ask);
		ask();
	});

/** Connects the parts of the page with the stage. All words are in the page. Nothing moves by itself. `again`: the browser took the graphics away while this was seen. */
async function open(place: HTMLElement, given: Outfit | null, again: Look | null = null, isReturn = false): Promise<void> {
	const part = <E extends HTMLElement>(name: string) => place.querySelector<E>(`[data-part="${name}"]`)!;
	leave?.(place);
	const button = part<HTMLButtonElement>('open');
	const say = (text: string | undefined) => {
		// Who sees the model needs no words for it.
		tell(part('status'), text, text !== undefined && text === place.dataset.loading, text !== place.dataset.ready && text !== place.dataset.loading);
	};
	const done = new AbortController();
	const { signal } = done;
	/** The place has a canvas of its own again, for the next time. */
	const release = () => {
		done.abort();
		leave = null;
		const canvas = place.querySelector('canvas')!;
		for (const name of ['shown', 'still', 'dark']) delete canvas.dataset[name];
		delete reflection?.dataset.drawn;
		if (canvas !== only?.canvas) return;
		canvas.replaceWith(canvas.cloneNode());
		putAway();
	};
	const end = (text: string | undefined) => {
		release();
		part('stage').hidden = true;
		button.hidden = false;
		button.disabled = false;
		say(text);
	};

	leave = (next) => (next === place ? release() : end(''));
	let canvas: HTMLCanvasElement;
	let stage: ReturnType<typeof openStage>;
	let seen: Look | null = again;
	let from: Source;
	let shown: Pick<Shown, 'models' | 'dyes' | 'person'> & Partial<Shown>;
	const cellsButton = place.querySelector<HTMLElement>('[data-part="cells"]');
	const sameButton = place.querySelector<HTMLElement>('[data-part="same"]');
	const darkButton = place.querySelector<HTMLElement>('[data-part="dark"]');
	const lampButton = place.querySelector<HTMLElement>('[data-part="lamp"]');
	const mirror = place.querySelector<HTMLElement>('[data-part="mirror"]');
	const reflection = mirror?.querySelector('canvas');
	const movesButton = place.querySelector<HTMLElement>('[data-part="moves"]');
	const playButton = place.querySelector<HTMLElement>('[data-part="play"]');
	const swapButton = place.querySelector<HTMLElement>('[data-part="swap"]');
	const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
	try {
		({ canvas, stage } = stageIn(place));
	} catch {
		end(isReturn ? place.dataset.failed : place.dataset.noWebgl);
		button.hidden = !isReturn;
		return;
	}
	canvas.addEventListener(
		'webglcontextlost',
		async () => {
			const now = performance.now();
			const isOften = now - lostAt < AGAIN;
			lostAt = now;
			if (isOften) return end(place.dataset.failed);
			release();
			let isLeft = false;
			leave = (next) => {
				isLeft = true;
				if (next === place) leave = null;
				else end('');
			};
			say(place.dataset.loading);
			await whenSeen();
			if (isLeft) return;
			// The reader has gone on to another thing.
			if (!place.checkVisibility()) return end('');
			leave = null;
			await open(place, given && { wardrobe: given.wardrobe, look: seen ?? given.look }, seen, true);
		},
		{ signal }
	);
	const close = () => {
		if (signal.aborted) return;
		end('');
	};
	// The reader goes on to another thing: this one would go on drawing where nobody sees it, and keep its memory.
	document.addEventListener('screen-out', (event) => (event as CustomEvent<Element[]>).detail.some((e) => e.contains(place)) && close(), { signal });
	try {
		if (given) shown = { models: [], dyes: {}, person: given.wardrobe.person };
		else {
			const answer = await fetch(place.dataset.model!, { signal: AbortSignal.any([signal, AbortSignal.timeout(TOO_LONG)]) });
			if (!answer.ok) throw new Error(String(answer.status));
			shown = (await answer.json()) as Shown;
			// Without a lamp of its own, but it glows or can take a dye that does.
			if (darkButton && !darkButton.dataset.lamp && (shown.models.some((m) => m.glow) || Object.values(shown.dyes).some((d) => d.glow))) {
				darkButton.dataset.lamp = 'glow';
				darkButton.hidden = false;
			}
		}
		if (signal.aborted) return;
		from = { find: (id) => (given ? { models: [given.wardrobe.models[id]!], dyes: given.wardrobe.dyes } : shown), person: shown.person, flames: shown.flames, effects: shown.effects, seasons: shown.seasons, filled: Boolean(given), closer: shown.dyed !== undefined || (!given && !shown.acting && shown.person !== null), ...(shown.acting && { acting: { ...shown.acting, reader: 0, other: avatarOf('other').skin ?? null } }) };
		canvas.setAttribute('aria-label', place.dataset.picture!.replace('{name}', () => shown.name ?? ''));
		const { person, acting } = shown;
		// It plays at once, unless the reader has asked their device for calm.
		if (playButton) {
			playButton.hidden = !acting;
			playButton.ariaPressed = String(!calm);
		}
		if (swapButton) swapButton.hidden = (acting?.roles.length ?? 0) < 2;
		// What is on the back is seen from behind.
		const isBehind = !given && shown.models[0]?.covers.length === 1 && shown.models[0].covers[0] === 'back';
		let start: Pick<Look, 'turn' | 'lift' | 'near'> = shown.view ? { ...(person ? START_PERSON : START), ...shown.view } : person ? { ...START_PERSON, turn: acting?.view ?? START_PERSON.turn + (isBehind ? 180 : 0) } : shown.held === 'ceiling' || shown.below ? START_BELOW : START;
		let look: Look = { things: acting ? [] : [{ id: shown.id ?? '', model: 0, dyes: shown.dyed ?? {} }], ...start, ...(person && { person: figureIn({ ...keptFigure(), ...avatarOf('reader') }, person) }), ...given?.look, ...(again && { things: again.things }) };
		/** For the address of an outfit. */
		const note = () => {
			seen = look;
			place.dataset.look = writeLook(look);
			place.dispatchEvent(new CustomEvent('model-look'));
		};
		const enter = () => {
			// Only a thing with a light has the button, also where the thing before had one.
			const kind = darkButton?.dataset.lamp;
			const dark = Boolean(kind) && darkButton?.ariaPressed === 'true';
			canvas.toggleAttribute('data-dark', dark);
			if (lampButton) lampButton.hidden = kind !== 'switch';
			const moves = shown.models.some((m) => m.turning);
			if (movesButton) movesButton.hidden = !moves;
			const about = place.querySelector<HTMLElement>('[data-part="moves-note"]');
			if (about) about.hidden = !moves;
			stage.enter({ moving: acting ? playButton?.ariaPressed === 'true' : moves && movesButton?.ariaPressed === 'true', dark, on: kind !== 'switch' || lampButton?.ariaPressed === 'true', calm });
		};
		/** What is pressed stays while the page is open, also when the view was closed. */
		const arrange = () => {
			const same = Boolean(shown.beside) && sameButton?.ariaPressed === 'true';
			const withCells = cellsButton?.ariaPressed === 'true' && !cellsButton.hidden;
			const line = place.querySelector<HTMLElement>('[data-part="size"]');
			if (line) line.hidden = !withCells || line.textContent === '';
			stage.arrange({ held: shown.held ?? null, cells: (withCells && shown.cells) || null, beside: (same && shown.beside) || null, tone: (shown.beside && figureIn(keptFigure(), shown.beside).skin) || null, below: shown.held === 'ceiling' || shown.below === true });
		};
		arrange();
		enter();
		stage.mirror(reflection ?? null);
		// Without its size nothing can be drawn.
		part('stage').hidden = false;
		place.querySelector('[data-part="views"]')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
		/** From where the small pictures of its dyes are seen. */
		let dyedFrom: Pick<Look, 'turn' | 'lift'> = start;
		if (!given && !person && shown.held !== 'wall' && shown.held !== 'ceiling' && !shown.below) {
			// A wall takes its dye on one side only, and who chooses one has to see it. The view itself stays that of its picture.
			dyedFrom = { ...start, turn: start.turn + (await stage.face(look, from, start)) };
			if (!shown.view) look = { ...look, ...(start = { ...start, ...dyedFrom }) };
			if (signal.aborted) return;
		}
		from.turn = start.turn;
		look = await stage.show(look, from);
		start = { ...start, near: look.near };
		if (signal.aborted) return;
		enter();
		button.hidden = true;
		say(place.dataset.ready);
		canvas.dataset.shown = '';
		note();

		let shift: Shift = { x: 0, y: 0 };
		let gliding = 0;
		const turnTo = (to: Look, moved = shift) => {
			cancelAnimationFrame(gliding);
			shift = shifted(moved, to.near);
			stage.turnTo((look = to), shift);
			place.toggleAttribute('data-moved', shift.x !== 0 || shift.y !== 0 || (['turn', 'lift', 'near'] as const).some((k) => Math.abs(look[k] - start[k]) > 0.001));
			note();
		};
		/** The same, but seen on its way, so that one does not lose the thing. The look is at its end at once. */
		const glideTo = (to: Look, moved = shift) => {
			const [from, was] = [look, shift];
			turnTo(to, moved);
			if (calm) return;
			const [end, there] = [look, shift];
			const turn = ((((end.turn - from.turn) % 360) + 540) % 360) - 180;
			const began = performance.now();
			let last = began;
			const next = (time: number) => {
				// Where drawing is slow it is at its end at once.
				const share = time - last > 90 ? 1 : Math.min(1, Math.max(0, time - began) / GLIDE);
				last = time;
				const left = (1 - share) ** 3;
				stage.turnTo({ ...look, turn: end.turn - turn * left, lift: end.lift + (from.lift - end.lift) * left, near: end.near * (from.near / end.near) ** left }, { x: there.x + (was.x - there.x) * left, y: there.y + (was.y - there.y) * left });
				if (share < 1) gliding = requestAnimationFrame(next);
			};
			stage.turnTo({ ...look, turn: from.turn, lift: from.lift, near: from.near }, was);
			gliding = requestAnimationFrame(next);
		};
		signal.addEventListener('abort', () => cancelAnimationFrame(gliding));
		place.removeAttribute('data-moved');
		stage.turnTo(look, shift);
		const reset = () => glideTo({ ...look, ...start }, { x: 0, y: 0 });
		const step = (name: string) => (name === 'reset' ? reset() : glideTo(turned(look, STEP[name]!)));
		/** Where on the picture, from its middle, in halves of its height. */
		const at = ({ clientX, clientY }: { clientX: number; clientY: number }): Shift => {
			const { left, top, width, height } = canvas.getBoundingClientRect();
			return { x: (clientX - left - width / 2) / (height / 2), y: -(clientY - top - height / 2) / (height / 2) };
		};
		/** What is under the pointer stays there. */
		const closer = (times: number, where: Shift, go = turnTo) => {
			const to = turned(look, { near: times });
			go(to, shiftedAt(shift, where, to.near / look.near));
		};
		/** A page that scrolls keeps the wheel and the finger that goes up and down. */
		const scrolls = () => {
			for (let e = canvas.parentElement; e; e = e.parentElement) {
				const isPage = e === document.scrollingElement;
				if (e.scrollHeight > e.clientHeight + 1 && (isPage ? getComputedStyle(e).overflowY !== 'hidden' : /auto|scroll/.test(getComputedStyle(e).overflowY))) return true;
			}
			return false;
		};
		canvas.toggleAttribute('data-free', !scrolls());
		for (const control of place.querySelectorAll<HTMLElement>('[data-step]')) control.addEventListener('click', () => step(control.dataset.step!), { signal });
		mirror?.addEventListener('click', () => glideTo({ ...look, turn: otherSide(look).turn }), { signal });
		canvas.addEventListener(
			'keydown',
			(event) => {
				const name = KEYS[event.key];
				if (!name || event.ctrlKey || event.metaKey || event.altKey) return;
				event.preventDefault();
				step(name);
			},
			{ signal }
		);
		// Escape closes only the hint, not what lies around it.
		place.addEventListener('keydown', (event) => event.key === 'Escape' && place.querySelector(':popover-open') && event.stopPropagation(), { signal });
		canvas.addEventListener(
			'wheel',
			(event) => {
				// A page that scrolls goes on with that until the reader has clicked on the picture.
				if (document.activeElement !== canvas && scrolls()) return;
				event.preventDefault();
				closer(Math.exp(-event.deltaY / 600), at(event));
			},
			{ signal, passive: false }
		);
		const fingers = new Map<number, { clientX: number; clientY: number }>();
		const apart = () => {
			const [a, b] = [...fingers.values()];
			return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
		};
		const between = () => {
			const [a, b] = [...fingers.values()];
			return at(a && b ? { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 } : a!);
		};
		/** Moves the picture and does not turn it. */
		let moves = false;
		/** Degrees in a millisecond, and when that was. */
		let speed = { turn: 0, at: 0 };
		canvas.addEventListener(
			'pointerdown',
			(event) => {
				cancelAnimationFrame(gliding);
				stage.turnTo(look, shift);
				speed = { turn: 0, at: 0 };
				moves = event.button > 0 || event.shiftKey;
				fingers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
				canvas.setPointerCapture(event.pointerId);
				canvas.toggleAttribute('data-held', true);
			},
			{ signal }
		);
		canvas.addEventListener(
			'pointermove',
			(event) => {
				const last = fingers.get(event.pointerId);
				if (!last) return;
				const [before, was] = [apart(), between()];
				fingers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
				const is = between();
				if (fingers.size > 1 || moves) {
					const to = turned(look, { near: fingers.size > 1 && before > 0 ? apart() / before : 1 });
					const there = shiftedAt(shift, was, to.near / look.near);
					return turnTo(to, { x: there.x + is.x - was.x, y: there.y + is.y - was.y });
				}
				const turn = (last.clientX - event.clientX) / 2;
				const passed = Math.max(1, event.timeStamp - speed.at);
				speed = { turn: passed > 100 ? 0 : speed.turn * 0.6 + (turn / passed) * 0.4, at: event.timeStamp };
				turnTo(turned(look, { turn, lift: event.pointerType === 'touch' && !canvas.hasAttribute('data-free') ? 0 : (event.clientY - last.clientY) / 3 }));
			},
			{ signal }
		);
		for (const type of ['pointerup', 'pointercancel'] as const)
			canvas.addEventListener(
				type,
				(event) => {
					if (!fingers.delete(event.pointerId) || fingers.size > 0) return;
					canvas.toggleAttribute('data-held', false);
					// It goes on a little, as something that is pushed.
					if (type === 'pointerup' && !calm && !moves && event.timeStamp - speed.at < 60 && Math.abs(speed.turn) > 0.05) glideTo(turned(look, { turn: Math.max(-90, Math.min(90, speed.turn * (GLIDE / 3))) }));
				},
				{ signal }
			);
		canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
		canvas.addEventListener('dblclick', (event) => (place.hasAttribute('data-moved') ? reset() : closer(2, at(event), glideTo)), { signal });

		const words = JSON.parse(place.dataset.places!) as Record<string, string>;
		// Several materials can take the same dye: one choice for all of them.
		const rows = shown.models[0]?.places.filter((p, i, all) => p.dyes.length > 0 && all.findIndex((q) => q.place === p.place) === i) ?? [];
		/** In another pose the first view of what is worn is from another distance. Who has moved meanwhile stays there. */
		const refit = (to: Look, { near }: Look) => {
			if (!from.closer || near === to.near) return;
			start = { ...start, near };
			if (look.near === to.near) look = { ...look, near };
			note();
		};
		const change = (to: Look) => {
			look = to;
			note();
			stage.show(look, from).then((done) => refit(to, done), () => say(place.dataset.failed));
		};
		const rearrange = (then = () => {}) => {
			arrange();
			say(place.dataset.loading);
			const to = look;
			stage.show(look, from).then(
				(done) => {
					refit(to, done);
					say(place.dataset.ready);
					then();
				},
				() => say(place.dataset.failed)
			);
		};
		for (const button of [sameButton, cellsButton])
			button?.addEventListener(
				'click',
				() => {
					button.ariaPressed = String(button.ariaPressed !== 'true');
					// Beside a figure all is seen, not only the piece.
					if ((from.closer || start.near > 1) && button === sameButton) look = { ...look, near: button.ariaPressed === 'true' ? 1 : start.near };
					rearrange();
				},
				{ signal }
			);
		darkButton?.addEventListener(
			'click',
			() => {
				darkButton.ariaPressed = String(darkButton.ariaPressed !== 'true');
				enter();
				rearrange(enter);
			},
			{ signal }
		);
		movesButton?.addEventListener(
			'click',
			() => {
				movesButton.ariaPressed = String(movesButton.ariaPressed !== 'true');
				enter();
			},
			{ signal }
		);
		playButton?.addEventListener(
			'click',
			() => {
				playButton.ariaPressed = String(playButton.ariaPressed !== 'true');
				enter();
			},
			{ signal }
		);
		swapButton?.addEventListener(
			'click',
			() => {
				const { roles, reader } = from.acting!;
				const next = (reader + 1) % roles.length;
				from.acting!.reader = next;
				// The reader's figure is seen as before. Where both look the same way, from its other side.
				const turn = roles[next]!.turn - roles[0]!.turn;
				change({ ...look, ...start, turn: turn === 0 && next % 2 === 1 ? -start.turn : start.turn + turn });
			},
			{ signal }
		);
		lampButton?.addEventListener(
			'click',
			() => {
				lampButton.ariaPressed = String(lampButton.ariaPressed !== 'true');
				enter();
			},
			{ signal }
		);
		place.addEventListener('model-wear', (event) => change({ ...look, things: (event as CustomEvent<Look['things']>).detail }), { signal });
		const choice = (key: string, name: string, options: HTMLOptionElement[], value: string, chosen: (value: string) => Look) => {
			const label = document.createElement('label');
			const select = document.createElement('select');
			select.dataset.place = key;
			select.append(...options);
			select.value = value;
			label.append(name, ' ', select);
			select.addEventListener('change', () => change(chosen(select.value)));
			return label;
		};
		const original = () => new Option(place.dataset.original!, '');
		if (!given) {
			const nameOf = ({ form: { stage, rarity } }: Shown['models'][number], i: number) =>
				[stage, rarity].flatMap((key) => (key ? [words[`form-${key}`]!] : [])).join(' · ') || words['form-number']!.replace('0', String(i + 1));
			part('forms').hidden = shown.models.length < 2;
			part('forms').replaceChildren(
				choice('form', words.form!, shown.models.map((m, i) => new Option(nameOf(m, i), String(i))), String(look.things[0]?.model ?? 0), (model) => ({ ...look, things: [{ ...look.things[0]!, model: Number(model) }] }))
			);
			part('dyes').hidden = rows.length === 0;
			part('dye-note').hidden = rows.length === 0 && !shown.dyed;
			part('accent').hidden = ![...rows.flatMap((r) => r.dyes), ...(shown.dyed ? Object.keys(shown.dyes) : [])].some((id) => shown.dyes[id]!.accent);
			part('places').replaceChildren(
				...rows.map(({ place: at, dyes }) =>
					choice(at, words[at] ?? words['part-0']!.replace('0', at.slice(5)), [original(), ...dyes.map((id) => new Option(shown.dyes[id]!.name, id))], again?.things[0]?.dyes[at] ?? '', (dye) => {
						const dyed: Partial<Record<DyePlace, string>> = { ...look.things[0]!.dyes };
						if (dye) dyed[at] = dye;
						else delete dyed[at];
						return { ...look, things: [{ ...look.things[0]!, dyes: dyed }] };
					})
				)
			);
		}
		const inDye = (dyes: Partial<Record<DyePlace, string>>, at: DyePlace, dye: string | null) => {
			const now = { ...dyes };
			if (dye) now[at] = dye;
			else delete now[at];
			return now;
		};
		if (given)
			place.addEventListener(
				'model-dyes-of',
				(event) => {
					const { id, at, dyes, choose, give } = (event as CustomEvent<DyesOf>).detail;
					const { models, dyes: strips } = given.wardrobe;
					const which = () => look.things.findIndex((t) => t.id === id);
					if (which() < 0 || !models[id]?.places.some((p) => p.place === at)) return;
					const there = dyes.filter((d) => Object.hasOwn(strips, d.id));
					const back = models[id].covers.every((c) => c === 'back');
					give({
						place: at,
						dyes: there.map((d) => ({ ...d, pattern: strips[d.id]!.pattern !== null && models[id]!.pattern.length > 0 })),
						chosen: () => look.things[which()]?.dyes[at] ?? null,
						choose,
						form: () => 0,
						draw: (dye, to, until) => stage.sample({ ...look, things: look.things.map((t) => (t.id === id ? { ...t, dyes: inDye(t.dyes, at, dye) } : t)) }, from, which(), { ...START_PERSON, turn: START_PERSON.turn + (back ? 180 : 0) }, to, AbortSignal.any([signal, until])),
						tints: () => stage.tints(which(), at, new Map(there.map((d) => [d.id, strips[d.id]!.path])))
					});
				},
				{ signal }
			);
		const [main] = rows;
		if (main && !given) {
			const { place: at, dyes } = main;
			const dyedIn = (dye: string | null): Look => ({ ...look, things: [{ ...look.things[0]!, dyes: inDye(look.things[0]!.dyes, at, dye) }] });
			const dyeing: Dyeing = {
				place: at,
				dyes: dyes.map((id) => ({ id, name: shown.dyes[id]!.name, pattern: shown.dyes[id]!.pattern !== null && shown.models.some((m) => m.pattern.length > 0) })),
				chosen: () => look.things[0]!.dyes[at] ?? null,
				choose: (dye) => {
					const select = part('places').querySelector<HTMLSelectElement>(`[data-place="${at}"]`)!;
					select.value = dye ?? '';
					select.dispatchEvent(new Event('change', { bubbles: true }));
				},
				form: () => look.things[0]!.model,
				draw: (dye, to, until) => stage.sample(dyedIn(dye), from, 0, dyedFrom, to, AbortSignal.any([signal, until])),
				tints: () => stage.tints(0, at, new Map(dyes.map((id) => [id, shown.dyes[id]!.path])))
			};
			place.addEventListener('model-dyes', (event) => (event as CustomEvent<(dyeing: Dyeing) => void>).detail(dyeing), { signal });
		}
		part('person').hidden = !person;
		const aboutPerson = place.querySelector<HTMLElement>('[data-part="person-note"]');
		if (aboutPerson) aboutPerson.hidden = !person;
		if (person) {
			const poses = person.poses.map(({ id }, i) => new Option(words[`pose-${id}`] ?? words.pose!.replace('0', String(i + 1)), id));
			part('figure').replaceChildren(
				...(acting ? [] : [choice('pose', words.poses!, poses, look.person!.pose, (pose) => (keepFigure({ pose }), { ...look, person: { ...look.person!, pose } }))]),
				...(person.skins.length > 0 ? [choice('skin', words.skin!, [original(), ...person.skins.map((s, i) => new Option(words.tone!.replace('0', String(i + 1)), s.id))], look.person!.skin ?? '', (skin) => (keepFigure({ skin: skin || null }), { ...look, person: { ...look.person!, skin: skin || null } }))] : [])
			);
		}
		place.querySelector('[data-part="close"]')?.addEventListener(
			'click',
			() => {
				close();
				button.focus();
			},
			{ signal }
		);
		if (again) turnTo({ ...look, turn: again.turn, lift: again.lift, near: again.near });
		if (given?.turning && !calm) {
			const from = look.turn;
			const began = performance.now();
			let [last, slow, frame] = [began, 0, 0];
			const halt = () => cancelAnimationFrame(frame);
			const next = (now: number) => {
				// Where drawing is slow it stands at once where it would end.
				slow = now - last > 60 ? slow + 1 : 0;
				last = now;
				const share = slow > 4 ? 1 : Math.min(1, Math.max(0, now - began) / TURN);
				turnTo({ ...look, turn: (from + 360 * share * share * (3 - 2 * share)) % 360 });
				if (share < 1) frame = requestAnimationFrame(next);
			};
			frame = requestAnimationFrame(next);
			for (const type of ['pointerdown', 'keydown', 'model-wear', 'change'] as const) place.addEventListener(type, halt, { signal, capture: true });
			signal.addEventListener('abort', halt);
		}
	} catch {
		if (signal.aborted) return;
		end(place.dataset.failed);
	}
}

// Also of a place that comes with a later step.
document.addEventListener('model-open', (event) => void open(event.target as HTMLElement, (event as CustomEvent<Outfit | null>).detail ?? null), { capture: true });
