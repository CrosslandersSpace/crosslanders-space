import { leads, type Columns } from './contracts/quest-graph.ts';
import type { QuestEdge } from './contracts/quest-relations.ts';

/* Where the boxes and lines of the map stand. Only numbers and paths, so that it needs no script and no style. */

const BOX = 184;
const SPACE = 88;
const BETWEEN = 14;
const PADDING = 12;
const LINE = 18;
/** The smallest box is a target of 44 px. */
const LEAST = 44;
const MARGIN = 8;
/** How far a line inside a column leaves it. */
const BULGE = 44;
/** Of the ring at the end of a line. */
export const RING = 5;

/** Letters of about the width of the font size: those of Chinese, Japanese and Korean. */
const WIDE = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/u;
/** A line of a box, in widths of a wide letter. The others are taken as a little wider than they mostly are. */
const ROOM = (BOX - 2 * PADDING) / 14;
const letterWidth = (c: string) => (WIDE.test(c) ? 1 : /[MW]/.test(c) ? 0.95 : /[\p{Lu}mw]/u.test(c) ? 0.75 : /[fijlrt .,:'’!|()-]/.test(c) ? 0.38 : 0.58);
const widthOf = (text: string) => [...text].reduce((sum, c) => sum + letterWidth(c), 0);

/**
 * The lines of a text in a box. A word that is too long is cut, because the box cannot grow. Joined they are the text
 * again: a line keeps the space that it ends with.
 */
export function wrap(text: string): string[] {
	const lines: string[] = [];
	let line = '';
	for (const piece of text.trim().match(new RegExp(`${WIDE.source}|(?:(?!${WIDE.source})[^\\s-])+-*|-+|\\s+`, 'gu')) ?? []) {
		if (/^\s/.test(piece) || widthOf(line + piece) <= ROOM) {
			line += piece;
			continue;
		}
		if (line) lines.push(line);
		line = '';
		for (const c of piece) {
			if (widthOf(line + c) > ROOM) {
				lines.push(line);
				line = '';
			}
			line += c;
		}
	}
	return line ? [...lines, line] : lines;
}

/** A point of a line between two columns, so that the letters of lines side by side do not cover each other. */
const along = (from: { x: number; y: number }, half: number, to: { x: number; y: number }, t: number) => {
	const [a, b, c, d] = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
	return { x: (a * from.x + (b + c) * half + d * to.x), y: (a + b) * from.y + (c + d) * to.y };
};

export type Box = { id: string; x: number; y: number; width: number; height: number; /** Of each line: its height on the page. */ lines: number[] };
export type Line = Pick<QuestEdge, 'kind' | 'stage'> & { path: string; /** The arrowhead; null: neither of the two comes first. */ head: string | null; /** Of a guidance: at the quest that it points to. */ ring: { x: number; y: number } | null; middle: { x: number; y: number } };
export type Drawing = { width: number; height: number; boxes: Box[]; lines: Line[] };

/** What stands in a column: a box, or the place where a line passes between the boxes. */
type Place = { key: string; height: number; at: number };

/** `linesOf`: how many lines of text the box of a quest has. */
export function draw({ columns }: Pick<Columns, 'columns'>, edges: QuestEdge[], linesOf: (id: string) => number): Drawing {
	const columnOf = new Map(columns.flatMap((ids, c) => ids.map((id) => [id, c] as const)));
	const heightOf = (id: string) => Math.max(LEAST, linesOf(id) * LINE + 2 * PADDING);
	const places: Place[][] = columns.map((ids) => ids.map((id) => ({ key: id, height: heightOf(id), at: 0 })));

	// Lines go from left to right. One without a direction may be turned around.
	const routes = edges.map((edge, n) => {
		const back = columnOf.get(edge.from)! > columnOf.get(edge.to)!;
		const [start, end] = back ? [edge.to, edge.from] : [edge.from, edge.to];
		const via: string[] = [];
		for (let c = columnOf.get(start)! + 1; c < columnOf.get(end)!; c++) {
			const key = `${n}/${c}`;
			via.push(key);
			places[c]!.push({ key, height: LINE, at: 0 });
		}
		return { edge, stops: [start, ...via, end] };
	});

	// Each place beside those it is joined with, once to the right and once back, so that few lines cross.
	const joined = new Map<string, string[]>();
	for (const { stops } of routes)
		stops.forEach((key, i) => joined.set(key, [...(joined.get(key) ?? []), ...stops.slice(Math.max(0, i - 1), i), ...stops.slice(i + 1, i + 2)]));
	const settle = (column: Place[], beside: Place[] | undefined) => {
		const order = new Map(beside?.map((p, i) => [p.key, i / beside.length]));
		const wish = (p: Place, i: number) => {
			const near = joined.get(p.key)!.flatMap((key) => order.get(key) ?? []);
			return near.length > 0 ? near.reduce((a, b) => a + b, 0) / near.length : i / column.length;
		};
		const wishes = new Map(column.map((p, i) => [p, wish(p, i)]));
		column.sort((a, b) => wishes.get(a)! - wishes.get(b)!);
	};
	places.forEach((column, c) => c > 0 && settle(column, places[c - 1]));
	for (let c = places.length - 2; c >= 0; c--) settle(places[c]!, places[c + 1]);

	const lengthOf = (column: Place[]) => column.reduce((sum, p) => sum + p.height + BETWEEN, -BETWEEN);
	const height = Math.max(...places.map(lengthOf));
	const spots = new Map<string, { x: number; middle: number }>();
	places.forEach((column, c) => {
		let y = MARGIN + (height - lengthOf(column)) / 2;
		for (const p of column) {
			p.at = y;
			spots.set(p.key, { x: MARGIN + c * (BOX + SPACE), middle: y + p.height / 2 });
			y += p.height + BETWEEN;
		}
	});

	// Several lines between the same two quests lie beside each other.
	const seen = new Map<string, number>();
	const lines = routes.map(({ edge, stops }): Line => {
		const pair = [edge.from, edge.to].sort().join();
		const n = seen.get(pair) ?? 0;
		seen.set(pair, n + 1);
		const shift = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 10;
		const [first, last] = [spots.get(stops[0]!)!, spots.get(stops.at(-1)!)!];
		const headed = leads(edge);
		const ringed = edge.kind === 'guide_step';
		if (first.x === last.x) {
			const x = first.x + BOX;
			const own = edge.from === edge.to;
			const [y1, y2] = [first.middle + (own ? -10 : shift), last.middle + (own ? 10 : shift)];
			// Beside the last column there is room, so that a long line can keep away from the short ones.
			const far = columnOf.get(edge.from) === columns.length - 1 ? Math.min(240, Math.abs(y2 - y1) / 4) : 0;
			const out = x + BULGE + n * 14 + far;
			return {
				kind: edge.kind, stage: edge.stage,
				path: `M${x} ${y1}C${out} ${y1} ${out} ${y2} ${x} ${y2}`,
				head: headed ? `M${x} ${y2}l8 -5v10z` : null,
				ring: ringed ? { x: x + RING, y: y1 } : null,
				middle: { x: x + (out - x) * 0.75, y: (y1 + y2) / 2 }
			};
		}
		let path = `M${first.x + BOX} ${first.middle + shift}`;
		let middle: Line['middle'] | null = null;
		let from = { x: first.x + BOX, y: first.middle + shift };
		stops.slice(1).forEach((key) => {
			const { x, middle: y } = spots.get(key)!;
			const to = { x, y: y + shift };
			const half = (from.x + to.x) / 2;
			path += `C${half} ${from.y} ${half} ${to.y} ${to.x} ${to.y}`;
			middle ??= along(from, half, to, Math.min(0.85, 0.5 + n * 0.2));
			from = to;
			// Straight on past the boxes of a column on the way.
			if (key !== stops.at(-1)) path += `H${(from = { x: x + BOX, y: to.y }).x}`;
		});
		// It is at the quest that the connection comes from, on whichever side that stands.
		const back = stops[0] !== edge.from;
		const ring = back ? { x: from.x - RING, y: from.y } : { x: first.x + BOX + RING, y: first.middle + shift };
		return { kind: edge.kind, stage: edge.stage, path, head: headed ? `M${from.x} ${from.y}l-8 -5v10z` : null, ring: ringed ? ring : null, middle: middle! };
	});

	const boxes = places.flatMap((column) =>
		column
			.filter((p) => columnOf.has(p.key))
			.map((p): Box => {
				const count = linesOf(p.key);
				const top = p.at + (p.height - count * LINE) / 2 + LINE * 0.75;
				return { id: p.key, x: spots.get(p.key)!.x, y: p.at, width: BOX, height: p.height, lines: Array.from({ length: count }, (_, i) => top + i * LINE) };
			})
	);
	const loops = Math.max(0, ...lines.map((l) => l.middle.x + 24));
	return {
		width: Math.max(2 * MARGIN + columns.length * (BOX + SPACE) - SPACE, loops),
		height: height + 2 * MARGIN,
		boxes,
		lines
	};
}
export const BOX_PADDING = PADDING;
