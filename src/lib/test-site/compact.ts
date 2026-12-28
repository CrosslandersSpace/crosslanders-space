/**
 * A release says the same thing many thousand times. In this form every value that occurs is written once and named by
 * its number, which makes the data a tenth as long. What comes back shares its parts: it must never be changed.
 */
export type Compact = {
	/** The names of the fields of each kind of object. */
	fields: string[][];
	/** A plain value, a list as [-1, ...numbers] or an object as [number of its fields, ...numbers]. Parts come first. */
	values: (string | number | boolean | null | number[])[];
	root: number;
};

export function compact(whole: unknown): Compact {
	const fields = new Map<string, number>();
	const known = new Map<string, number>();
	const values: Compact['values'] = [];
	const numberOf = (all: Map<string, number>, key: string, add: () => void) => {
		let n = all.get(key);
		if (n === undefined) {
			all.set(key, (n = all.size));
			add();
		}
		return n;
	};
	const visit = (value: unknown): number => {
		let row: Compact['values'][number];
		if (Array.isArray(value)) row = [-1, ...value.map(visit)];
		else if (typeof value === 'object' && value !== null) {
			const own = Object.entries(value).filter(([, v]) => v !== undefined);
			row = [numberOf(fields, JSON.stringify(own.map(([name]) => name)), () => {}), ...own.map(([, v]) => visit(v))];
		} else row = value as string | number | boolean | null;
		return numberOf(known, JSON.stringify(row), () => values.push(row));
	};
	const root = visit(whole);
	return { fields: [...fields.keys()].map((names) => JSON.parse(names) as string[]), values, root };
}

export function whole<T>({ fields, values, root }: Compact): T {
	const made: unknown[] = [];
	for (const row of values) {
		if (!Array.isArray(row)) made.push(row);
		else if (row[0] === -1) made.push(row.slice(1).map((n) => made[n]));
		else {
			const names = fields[row[0]!]!;
			const object: Record<string, unknown> = {};
			for (let i = 1; i < row.length; i++) object[names[i - 1]!] = made[row[i]!];
			made.push(object);
		}
	}
	return made[root] as T;
}
