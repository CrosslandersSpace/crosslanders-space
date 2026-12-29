import type { HostedId, PlaceId } from './places.ts';

/**
 * What stands where in the garden. Metres; the front is +Z, the fire is at 0, 0. Each place is laid out once, in its own
 * axes, and each plan puts the places where they are seen well: one for a wide window and one for a high one.
 */
export type PlanId = 'wide' | 'high';
export type At = { x: number; z: number; turn?: number; scale?: number; /** Metres above the ground. */ up?: number };
/** `tint`: this one is dyed so. */
export type Placed = At & { model: string; tint?: string };
const at = (model: string, x: number, z: number, turn = 0, more: Omit<At & { tint?: string }, 'x' | 'z' | 'turn'> = {}): Placed => ({ model, x, z, turn, ...more });

/** Who lives here. */
export type Resident = 'eudora' | 'nibbit' | 'housebear' | 'djbear' | 'painterbear' | 'candlewic' | 'marj' | 'clothingbear';
export const HOST: Record<HostedId, Resident> = {
	world: 'eudora',
	start: 'nibbit',
	items: 'candlewic',
	furniture: 'housebear',
	fashion: 'clothingbear',
	photos: 'painterbear',
	questions: 'marj',
	songs: 'djbear'
};

type Place = {
	things: Placed[];
	host: At;
	/** Metres from the ground to the eyes of the host, before `size`. */
	eyes: number;
	/** From the eyes to the top of the head, with what is on it. */
	hat: number;
	/** Where the name hangs: to the right, above the ground, to the front. */
	sign: [right: number, up: number, ahead: number];
	/** Another post in the garden of a phone. */
	signHigh?: [right: number, up: number, ahead: number];
	/** Flower beds: middle, half width, half depth, colours. */
	beds: [x: number, z: number, wide: number, deep: number, ...colours: string[]][];
	/** Pictures of players: to the right, above the ground, to the front. */
	photos?: [number, number, number][];
};
/** On a wooden floor. */
const FLOOR = 0.36;
const on = (model: string, x: number, z: number, turn = 0, more: Omit<At, 'x' | 'z' | 'turn'> = {}): Placed => at(model, x, z, turn, { ...more, up: FLOOR + (more.up ?? 0) });

export const LAID: Record<PlaceId, Place> = {
	// The Shrineworks, with Eudora before them.
	world: {
		things: [at('beacon-guild', 0, -3, 0, { scale: 0.5, up: -1 }), at('stone-lantern', -4.6, 1.2, 25, { scale: 1 }), at('stone-lantern', 4.6, 1.2, -25, { scale: 1 })],
		host: { x: -1.6, z: 2.7, turn: 10, scale: 2 },
		eyes: 0.94,
		hat: 1.0,
		sign: [-4.2, 2.1, 1.6],
		signHigh: [1.9, 0.9, 2.7],
		beds: [[-3.6, 2.6, 1.2, 0.6, '#ffffff', '#c7a7ff'], [3.4, 2.7, 1.3, 0.6, '#ffffff', '#c7a7ff']]
	},
	// The stop, with the train behind it.
	start: {
		things: [at('1461', -1.5, -0.6, 0, { scale: 0.8 }), at('1461', 1.6, -0.6, 0, { scale: 0.8 }), at('station-cover-iron', 0, -0.9, 0, { scale: 0.68, up: 0.3 }), at('1427', 1.5, -1.1, 0, { up: 0.4, scale: 0.9 }), at('sign', -2.6, 1.3, 15, { scale: 1.1 }), at('675', 0.1, 0.4, 20, { up: 0.4 }), at('1474', -0.9, -0.5, 10, { up: 0.4, scale: 0.8 })],
		host: { x: 0.5, z: 1.7, turn: -5, scale: 1.65 },
		eyes: 0.81,
		hat: 0.8,
		sign: [0, 3.6, 0.8],
		beds: [[-3.4, 0.2, 0.6, 1.2, '#ffd94f', '#ffffff']]
	},
	// The library: shelves under a lattice with ivy.
	items: {
		things: [
			at('1461', -1.9, -0.7, 0, { up: -0.14 }), at('1461', 1.9, -0.7, 0, { up: -0.14 }),
			on('556', -1.75, -2.3, 0, { scale: 0.8 }), on('556', 1.55, -2.3, 0, { scale: 0.8 }), on('1198', -3.35, -1, 75, { scale: 0.85 }),
			on('3077', -3.7, -2.4, 0, { scale: 0.74 }), on('3077', 3.7, -2.4, 0, { scale: 0.74 }), on('3077', -3.7, 0.9, 0, { scale: 0.74 }), on('3077', 3.7, 0.9, 0, { scale: 0.74 }),
			on('3079', -2.6, -1.9, 90, { scale: 0.92, up: 3.7 }), on('3079', 1.1, -1.9, 90, { scale: 0.92, up: 3.7 }), on('3079', 2.5, -1.9, 90, { scale: 0.92, up: 3.71 }), on('3054', -2.3, -0.5, 0, { scale: 0.75, up: 1.75 }),
			on('559', -0.6, 0.2, 0, { scale: 0.62, up: 0.02 }), on('1199', 1.7, -0.2, -8, { scale: 0.62 }), on('555', 1.3, -0.2, 0, { scale: 0.9, up: 0.62 }), on('552', 2.3, -0.3, 0, { scale: 0.9, up: 0.62 }), on('551', 3.1, -1.3, 0, { scale: 0.45 }), on('977', -2.6, 0.6, 30)
		],
		host: { x: -0.7, z: 0.6, turn: 6, scale: 1.08, up: FLOOR },
		eyes: 2.05,
		hat: 0.25,
		sign: [-0.2, 2.65, 1],
		signHigh: [0.3, 3.6, 1],
		beds: [[-2.6, 1.9, 1.3, 0.45, '#7fa8ff', '#ffffff'], [2.7, 1.9, 1.2, 0.45, '#7fa8ff', '#ffffff']]
	},
	// The workshop: a room without walls, half set up.
	furniture: {
		things: [
			at('1400', -1.95, -0.6, 0, { up: -0.14 }), at('1400', 1.95, -0.6, 0, { up: -0.14 }),
			on('1462', -1.9, -2.3, 0, { scale: 0.72 }), on('1462', 1.1, -2.3, 0, { scale: 0.72 }), on('1369', -1.9, -2.15, 0, { up: 1.5 }),
			on('1337', -1.9, -1.4, 0, { scale: 0.95 }), on('1357', -3.6, -1.6), on('1350', -1.7, 0.2, 0, { scale: 0.75, up: 0.02 }), on('1334', -1.8, 0.1, 0, { scale: 0.7 }), on('1227', -1.8, 0.1, 0, { scale: 0.8, up: 0.35 }),
			on('574', 2.2, -1.1, -12, { scale: 1.05 }), on('903', 1.8, -1.1, 0, { up: 1 }), on('571', 2.5, -1.1, 0, { up: 1 }), on('903', 3.4, 0.2, 40), on('924', 3.5, -1.9)
		],
		host: { x: 0.8, z: 0.5, turn: -4, scale: 2, up: FLOOR },
		eyes: 1.35,
		hat: 0.6,
		sign: [0, 3.4, -1],
		signHigh: [1.4, 3.4, -1],
		beds: [[-2.8, 2, 1.2, 0.45, '#ff9f5a', '#ffd94f'], [2.8, 2, 1.1, 0.45, '#ff9f5a', '#ffd94f']]
	},
	// The atelier: cloth and awning, dress forms, a mirror.
	fashion: {
		things: [
			at('1400', -1.95, -0.6, 0, { up: -0.14 }), at('1400', 1.95, -0.6, 0, { up: -0.14 }),
			on('1484', -3.6, -2.2, 0, { scale: 0.85 }), on('1484', 3.6, -2.2, 0, { scale: 0.85 }), on('1341', 0, -2.2, 0, { scale: 0.98, up: 0.1 }), on('2984', -1.85, -1.7, 0, { up: 2.9, scale: 0.95 }), on('2984', 1.85, -1.7, 0, { up: 2.9, scale: 0.95 }),
			on('1381', -3, 0.2, 25, { scale: 1.25 }), on('1381', -2.1, -0.8, 10, { scale: 1.25 }), on('1387', 0.9, -1.4, 0), on('1385', 0.7, -1.4, 0, { up: 1, scale: 0.8 }), on('1382', 3.2, 0.7, -20), on('1386', 0, 0.2, 0, { scale: 0.7, up: 0.02 }), on('1', 2.7, -0.7, -30, { scale: 1.25 })
		],
		host: { x: 0, z: 0.5, turn: 0, scale: 1.12, up: FLOOR },
		eyes: 0.92,
		hat: 1.1,
		sign: [0, 3.4, 0],
		beds: [[-2.7, 2, 1.2, 0.45, '#ff8fb8', '#ffffff'], [2.7, 2, 1.2, 0.45, '#ff8fb8', '#ffffff']]
	},
	// The gallery: easels along a hedge.
	photos: {
		things: [
			at('3047', -3.4, -1.7), at('3048', 0, -1.7, 0, { scale: 0.8 }), at('3047', 3.4, -1.7),
			at('579', -2.8, -0.3, 14, { scale: 1.15 }), at('579', -1.2, -0.7, 5, { scale: 1.15 }), at('579', 2.9, -0.4, -14, { scale: 1.15 }), at('570', 1.6, -0.7, -10), at('576', 1.9, 0.2)
		],
		host: { x: 0.6, z: 0.6, turn: 0, scale: 1.6 },
		eyes: 0.87,
		hat: 0.65,
		sign: [0, 3.1, -1.5],
		beds: [[-3.2, 1.1, 1, 0.4, '#ffd94f', '#ff8fb8', '#ffffff'], [3.2, 1.1, 0.9, 0.4, '#ffd94f', '#ff8fb8', '#ffffff']],
		photos: [[-2.8, 1.45, -0.16], [-1.2, 1.45, -0.56], [2.9, 1.45, -0.26]]
	},
	// The cafe.
	questions: {
		things: [
			on('1475', -2.7, -2.2, 0, { scale: 0.8, up: -FLOOR }), on('1475', 2.7, -2.2, 0, { scale: 0.8, up: -FLOOR }), at('3100', 0, -1.7, 0, { up: 2.9, tint: '#ffb84d' }),
			at('586', -1, -1.2), at('586', 1, -1.2), at('594', -1.3, -1.2, 0, { up: 1 }), at('596', 1.5, -1.2, 180, { up: 1, scale: 0.8 }), at('597', 0, -2.4, 0, { up: 1 }), at('1408', 3.5, -0.8, -15, { up: 0.5 }),
			at('1411', -2.6, 0.9), at('1413', -2.6, 0.9, 20, { up: 1 }), at('1419', -3.7, 1), at('1419', -1.6, 1.4), at('1411', 2.7, 1), at('583', 2.7, 1, 0, { up: 1, scale: 0.8 }), at('1419', 3.8, 1.1), at('1419', 1.8, 1.6), at('1234', 3.7, -1.9, -30)
		],
		host: { x: 0, z: 0.1, turn: 0, scale: 1 },
		eyes: 1.75,
		hat: 0.25,
		sign: [0, 3.7, 0],
		beds: [[-3.6, -1, 0.5, 0.9, '#ff6f61', '#ffffff']]
	},
	// The stage.
	songs: {
		things: [
			at('1028', -1.95, -0.6, 0, { up: 0.02 }), at('1028', 1.95, -0.6, 0, { up: 0.02 }), on('1424', 0, -2.3, 0, { scale: 1.25, up: 0.1 }),
			on('723', -3.6, -1.9, 0, { scale: 0.95 }), on('723', 3.6, -1.9, 0, { scale: 0.95 }), on('722', -1.8, -1.9, 90, { scale: 0.92, up: 3.5 }), on('722', 1.8, -1.9, 90, { scale: 0.92, up: 3.5 }), on('725', -1.8, -1.6, 0, { up: 3.1 }), on('725', 1.8, -1.6, 0, { up: 3.1 }),
			on('1026', -3.3, 0.4, 20, { scale: 1.5, up: 0.12 }), on('1026', 3.3, 0.4, -20, { scale: 1.5, up: 0.12 }), on('914', -1.9, -1.3, 10, { scale: 0.75, up: 0.12 }), on('1239', 1.6, -0.9, 0, { up: 0.12 }), on('553', 1.6, -0.9, -10, { up: 0.62, scale: 1.15 }), on('994', 2.6, -1.2, 0, { up: 0.12 }), on('1019', 0, 0, 0, { scale: 0.7, up: 0.15 })
		],
		host: { x: 0, z: 0.3, turn: 0, scale: 1.5, up: 0.52 },
		// In the middle of the dance, which goes up and down.
		eyes: 1.1,
		// Only the bow of the headphones is behind the header.
		hat: 0.4,
		sign: [0, 3.7, 0],
		signHigh: [0, 2.2, 0],
		beds: [[-2.8, 1.9, 1.1, 0.45, '#b48cff', '#ff8fb8'], [2.8, 1.9, 1.1, 0.45, '#b48cff', '#ff8fb8']]
	},
	// A desk with a book in it, for whoever comes in. Nobody lives there.
	records: {
		things: [at('973', 0, 0, 0, { scale: 1.15 }), at('555', -0.1, 0.05, 0, { up: 1.12, scale: 0.95 }), at('552', 0.8, -0.1, 0, { up: 1.12, scale: 0.9 }), at('1419', -0.2, 1.1)],
		host: { x: 0, z: 0 },
		eyes: 1.3,
		hat: 0.6,
		sign: [-0.6, 1.9, 0],
		signHigh: [0, 2.2, 0],
		beds: [[1.9, 0.3, 0.5, 0.6, '#ffd94f', '#ffffff']]
	}
};
/** The seats around the fire. */
const AROUND: Placed[] = [at('fire-bench', -3.4, 0, 90), at('fire-bench', 3.4, 0, -90), at('fire-stool', 2.3, -2.5, -140), at('fire-stool', -2.4, -2.4, 140)];

type Plan = {
	/** Where each place is, how high the ground is there, and how large all of it is. */
	places: Record<PlaceId, { x: number; z: number; turn: number; high: number; size: number }>;
	fire: { scale: number; round: number };
	/** The first car of the train. The second follows. */
	train: { x: number; z: number; turn: number; up: number; scale: number };
	/** Trees and bushes that are walls between the places. */
	grove: Placed[];
	/** How far the ground goes to the back. Then there is sky. */
	edge: number;
};
const [NUT, FRUIT, LOW, LOW2, BUSH, BUSH2, BLOSSOMS, LEAVES] = ['tree-nut-big', 'tree-fruit-big', 'tree-nut', 'tree-fruit', '3061', '3062', 'shrub-2', '3039'];
export const PLANS: Record<PlanId, Plan> = {
	wide: {
		places: {
			world: { x: 0, z: -7.4, turn: 0, high: 0.9, size: 1 },
			records: { x: 6.2, z: -3.1, turn: -12, high: 0.4, size: 1 },
			items: { x: -11, z: -6.6, turn: 18, high: 0.9, size: 1 },
			start: { x: 9, z: -7.4, turn: -8, high: 0.9, size: 1 },
			furniture: { x: -11.4, z: 1.9, turn: 14, high: 0.3, size: 0.95 },
			songs: { x: 12.4, z: 0.2, turn: -16, high: 0.4, size: 0.95 },
			fashion: { x: -8.4, z: 8.7, turn: 10, high: 0, size: 0.92 },
			photos: { x: 0.2, z: 8.2, turn: 0, high: 0, size: 0.95 },
			questions: { x: 8.6, z: 8.2, turn: -12, high: 0, size: 0.95 }
		},
		fire: { scale: 0.62, round: 4.5 },
		train: { x: 9.4, z: -11.6, turn: -4, up: 1.2, scale: 0.85 },
		grove: [
			at(NUT, -18.6, -10.4, 20), at(FRUIT, -15, -14.4, 90, { scale: 1.05 }), at(NUT, -8.4, -14.8, 200), at(FRUIT, -5.6, -17, 40), at(NUT, 5.8, -16.6, 60), at(FRUIT, 22.4, -10, 210, { scale: 0.95 }), at(NUT, -19.8, -3.4, 10, { scale: 0.9 }),
			at(LOW2, -5.9, -8.6, 0), at(LOW, -18, 5.4, 10), at(LOW2, 18.4, 3.2, 40), at(LOW2, -7.2, -2.2, 0, { scale: 0.8 }),
			at(LEAVES, -17.4, -5.6, 10, { scale: 0.7 }), at(LEAVES, 18.2, -4.8, -20, { scale: 0.7 }), at(BUSH, -6.4, -5.6), at(BUSH, -13.4, 6, 90), at(BLOSSOMS, 14.4, 4.4, 20), at(BUSH, -3.9, 7.4, 40), at(BLOSSOMS, 4.6, 7.2, 200), at(BUSH, -14.2, 10.4), at(BUSH, 15, 9.6),
			// Beside the places, for windows of other shapes.
			at(NUT, -26, -13, 70), at(FRUIT, 26.5, -13, 0), at(FRUIT, -24.5, 0.5, 120, { scale: 0.9 }), at(NUT, 24.5, 1.5, 30, { scale: 0.9 }), at(BUSH, -21, 8.6, 30), at(LOW2, 21.6, 10, 0), at(LOW, -21.4, 15, 0),
			at(BUSH2, -14, 17, 10), at(LOW2, -9.4, 19.4, 0), at(BUSH, 11, 17, 60), at(LOW, 14.6, 20, 40), at(BUSH2, 3, 23, 0), at(LEAVES, -3, 18.4, 0, { scale: 0.5 })
		],
		edge: -19
	},
	high: {
		places: {
			world: { x: -3, z: -14.8, turn: 6, high: 1.6, size: 0.8 },
			records: { x: 5.3, z: 0.2, turn: -10, high: 0, size: 0.8 },
			start: { x: 4.6, z: -16.2, turn: -8, high: 1.6, size: 0.76 },
			items: { x: -4.3, z: -5.3, turn: 8, high: 0.7, size: 0.76 },
			songs: { x: 4.3, z: -6.2, turn: -8, high: 0.7, size: 0.76 },
			furniture: { x: -4.2, z: 6.8, turn: 8, high: 0, size: 0.76 },
			fashion: { x: 4.2, z: 6, turn: -8, high: 0, size: 0.76 },
			photos: { x: -4, z: 13.6, turn: 6, high: 0, size: 0.78 },
			questions: { x: 4.1, z: 13.2, turn: -8, high: 0, size: 0.8 }
		},
		fire: { scale: 0.55, round: 3.7 },
		train: { x: 3, z: -20.4, turn: -4, up: 1.6, scale: 0.8 },
		grove: [
			at(NUT, -9.6, -15, 20), at(FRUIT, -7, -20.6, 90), at(NUT, 10, -14, 200, { scale: 0.9 }), at(LOW, 0.2, -9, 0, { scale: 0.8 }), at(LOW, -8.6, 0.4, 0), at(LEAVES, 0, 9.4, 0, { scale: 0.5 }),
			at(BUSH, -8.4, 10.4), at(BUSH2, 8.6, 9.8), at(BUSH, 0.2, 14.6), at(BUSH2, -8.8, -10.8), at(BUSH, 8.6, -11.4),
			at(FRUIT, -15.5, -9, 60), at(NUT, 15, -4, 10, { scale: 0.9 }), at(NUT, -14, 4.5, 130, { scale: 0.85 }), at(LOW2, 13, 7, 0), at(BUSH, -12.6, 13, 20), at(BUSH2, 13, 14.6, 0), at(LOW, -14.6, 19, 0), at(LOW2, 10.6, 20.4, 0), at(BUSH, -4.4, 20.6, 0), at(BUSH2, 4.6, 21, 0)
		],
		edge: -24
	}
};

const turned = (degrees: number) => [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)] as const;
/** From the axes of a place to those of the garden. */
export function inGarden(plan: PlanId, id: PlaceId, { x, z, turn = 0, scale = 1, up = 0 }: At): Required<At> {
	const to = PLANS[plan].places[id];
	const [c, s] = turned(to.turn);
	return { x: to.x + (x * c + z * s) * to.size, z: to.z + (z * c - x * s) * to.size, turn: to.turn + turn, scale: scale * to.size, up: up * to.size };
}

/** The ground: as high as each place wants it, and slopes between them. */
export function heightIn(plan: PlanId): (x: number, z: number) => number {
	const { places, fire, edge } = PLANS[plan];
	const levels = [...(Object.keys(places) as PlaceId[]).map((id) => ({ ...places[id], flat: (id === 'records' ? 1.4 : 3.4) * places[id].size })), { x: 0, z: 0, high: 0, flat: fire.round }];
	return (x, z) => {
		let [sum, all] = [0, 0];
		for (const level of levels) {
			const away = Math.max(0, Math.hypot(x - level.x, z - level.z) - level.flat) + 0.02;
			const much = 1 / away ** 3;
			sum += much * level.high;
			all += much;
		}
		const past = Math.max(0, edge + 1.2 * Math.sin(x * 0.35) - z);
		return sum / all - Math.min(9, past * past * 1.2);
	};
}

/** A path from the round to the front of each place, as points of a curve. */
export function pathsIn(plan: PlanId): [x: number, z: number][][] {
	const { places, fire } = PLANS[plan];
	return (Object.keys(places) as PlaceId[]).map((id) => {
		const [near, far] = id === 'world' ? [2.4, 3.6] : id === 'records' ? [1, 1.8] : [1.9, 4.4];
		const door = inGarden(plan, id, { x: 0, z: near });
		const step = inGarden(plan, id, { x: 0, z: far });
		const out = Math.atan2(step.z, step.x);
		const from = [Math.cos(out) * fire.round * 0.9, Math.sin(out) * fire.round * 0.9] as const;
		return Array.from({ length: 13 }, (_, i): [number, number] => {
			const t = i / 12;
			const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
			return [a * from[0] + b * step.x + c * door.x, a * from[1] + b * step.z + c * door.z];
		});
	});
}

/** All that stands still in the garden. */
export function standing(plan: PlanId): Placed[] {
	const all = (Object.keys(LAID) as PlaceId[]).flatMap((id) => LAID[id].things.map((thing) => ({ model: thing.model, ...(thing.tint && { tint: thing.tint }), ...inGarden(plan, id, thing) })));
	const small = plan === 'high' ? 0.84 : 1;
	return [...all, ...AROUND.map((seat) => ({ ...seat, x: seat.x * small, z: seat.z * small, scale: 0.9 * small })), ...PLANS[plan].grove];
}
