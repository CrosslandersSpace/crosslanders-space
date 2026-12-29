import type { DyePlace } from '../lib/contracts/assets.ts';
import type { NameIndex } from '../lib/contracts/names.ts';
import * as model from '../lib/boards/model.ts';
import { boardMessagesOf } from '../lib/messages-boards.ts';
import { messagesOf } from '../lib/messages-records.ts';
import { wear } from '../lib/models/outfit.ts';
import { readLook, type Look, type Wardrobe } from '../lib/models/scene.ts';
import { thingsOf, type Things } from '../lib/records/overview.ts';
import { newKey } from './boards.ts';
import { loadNames } from './names.ts';
import { element, find, nameIn, say, shownIn } from './page.ts';
import type { Studio } from './studio.ts';
import { tell } from './told.ts';
import { openViewer } from './viewer.ts';

type Piece = Pick<model.Piece, 'key' | 'id' | 'colours'>;
const HASH = '#look=';

/**
 * Tries on what is on the open board, or what the address names. The outfit in an address stands behind the #, which
 * no browser sends. `studio` null: this browser keeps no boards.
 */
export function connectOutfit(place: HTMLElement, studio: Studio | null) {
	const m = boardMessagesOf(document).outfit;
	const r = messagesOf(document);
	const open = find<HTMLButtonElement>(place, 'open');
	const keep = find<HTMLButtonElement>(place, 'keep');
	const stage = find(place, 'stage');
	const address = find(place, 'address');
	let names: NameIndex | null = null;
	let things: Things | null = null;
	let wardrobe: Wardrobe | null = null;
	/** From the address. */
	let shared: Look | null = null;
	/** The address names an outfit, and it cannot be read. */
	let bad = false;
	/** What the reader took off, and what is put on before all else, the last one first. By the keys of the pieces. */
	let off = new Set<string>();
	let first: string[] = [];
	let about: string | null = null;

	const pieces = (): Piece[] => {
		if (shared) return shared.things.map((t, i) => ({ key: `shared-${i}`, id: t.id, colours: t.dyes as model.Colours }));
		const board = studio?.current();
		return board?.mode === 'outfit' ? board.pieces : [];
	};
	const nameOf = (id: string) => nameIn(r, things, { type: 'item', id });
	const coversOf = (id: string) => (Object.hasOwn(wardrobe!.models, id) ? wardrobe!.models[id]!.covers : null);

	/** What the viewer gets, and the list of all with the reasons. */
	function dress(): Look['things'] {
		const all = pieces();
		const order = [...first.flatMap((key) => all.filter((p) => p.key === key)), ...all.filter((p) => !first.includes(p.key))].filter((p) => !off.has(p.key));
		const instead = wear(order.map((p) => coversOf(p.id)));
		const active = document.activeElement?.id;
		find(place, 'pieces').replaceChildren(
			...all.map((piece) => {
				const at = order.indexOf(piece);
				const other = at < 0 ? null : instead[at]!;
				const fits = coversOf(piece.id) !== null;
				const box = element('input', { type: 'checkbox', id: `wear-${piece.key}`, checked: fits && other === at, disabled: !fits });
				box.addEventListener('change', () => {
					first = first.filter((key) => key !== piece.key);
					if (box.checked) {
						off.delete(piece.key);
						first.unshift(piece.key);
					} else off.add(piece.key);
					show();
				});
				const reason = !fits ? [m.noModel] : other !== null && other !== at ? [m.instead(nameOf(order[other]!.id).textContent!)] : [];
				return element('label', {}, box, ' ', nameOf(piece.id), ...shownIn(r, things, { type: 'item', id: piece.id }), ...reason.map((words) => element('small', {}, ` (${words})`)));
			})
		);
		if (active) document.getElementById(active)?.focus();
		return order.flatMap((p, i) =>
			instead[i] === i ? [{ id: p.id, model: 0, dyes: Object.fromEntries(Object.entries(p.colours ?? {}).filter(([, dye]) => Object.hasOwn(wardrobe!.dyes, dye))) as Partial<Record<DyePlace, string>> }] : []
		);
	}
	const show = () => {
		// An address that was made before says something else now.
		address.hidden = true;
		say(find(place, 'shared'), '');
		place.dispatchEvent(new CustomEvent('model-wear', { detail: dress() }));
	};

	function draw() {
		const board = studio?.current() ?? null;
		const now = shared ? HASH : (board?.key ?? null);
		if (now !== about) {
			about = now;
			off = new Set();
			first = [];
		}
		place.hidden = !shared && !bad && board?.mode !== 'outfit';
		find(place, 'from').textContent = bad ? m.badAddress : shared ? m.from(shared.things.length) : board ? m.board(board.name) : '';
		find(place, 'named').replaceChildren(...(shared ? shared.things.map(({ id }) => element('li', {}, nameOf(id), ...shownIn(r, things, { type: 'item', id }))) : []));
		keep.hidden = !shared || !studio;
		if (!stage.hidden && wardrobe) show();
	}
	open.addEventListener('click', async () => {
		open.disabled = true;
		const status = find(place, 'status');
		tell(status, m.loading, true);
		wardrobe ??= await fetch(place.dataset.outfit!, { credentials: 'omit', referrerPolicy: 'no-referrer' })
			.then((answer) => (answer.ok ? (answer.json() as Promise<Wardrobe>) : null))
			.catch(() => null);
		if (!wardrobe) {
			open.disabled = false;
			return say(status, m.failed);
		}
		const { person } = wardrobe;
		const view = shared && {
			turn: shared.turn,
			lift: shared.lift,
			near: shared.near,
			// What a later release does not have is left out.
			...(person.poses.some((p) => p.id === shared!.person?.pose) && { person: { pose: shared.person!.pose, skin: person.skins.some((s) => s.id === shared!.person!.skin) ? shared.person!.skin : null } })
		};
		openViewer(place, { wardrobe, look: { ...view, things: dress() } });
	});
	find(place, 'share').addEventListener('click', async () => {
		const field = address.querySelector('input')!;
		field.value = `${location.origin}${location.pathname}${location.search}${HASH}${place.dataset.look}`;
		address.hidden = false;
		field.select();
		const copied = await navigator.clipboard?.writeText(field.value).then(
			() => true,
			() => false
		);
		say(find(place, 'shared'), `${copied ? `${m.copied} ` : ''}${m.shared}`);
	});
	keep.addEventListener('click', async () => {
		const at = new Date().toISOString();
		const board = pieces().reduce(
			(now, { id, colours }): model.Board => ({ ...now, pieces: [...now.pieces, { key: newKey(), type: 'item', id, ...(Object.keys(colours ?? {}).length > 0 && { colours }) }] }),
			model.newBoard(newKey(), m.keptAs, 'outfit', at)
		);
		if (!(await studio!.keep(board))) return;
		history.replaceState(null, '', location.pathname + location.search);
		read();
	});

	function read() {
		const asked = location.hash.startsWith(HASH);
		let text = location.hash.slice(HASH.length);
		try {
			text = decodeURIComponent(text);
		} catch {
			text = '';
		}
		shared = asked ? readLook(text) : null;
		bad = asked && !shared;
		draw();
	}
	addEventListener('hashchange', read);
	studio?.onDraw(draw);
	read();
	void loadNames().then((index) => {
		names = index;
		things = names && thingsOf(names);
		draw();
		if (location.hash.startsWith(HASH)) find(place, 'from').previousElementSibling!.scrollIntoView();
	});
}
