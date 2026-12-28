import { Rejected, type Problems } from './problems.ts';

/** `at` is a field path such as `items[].id`; `line` locates the record in its file. */
export type Context = { problems: Problems; line: number };
export type Decoder<T> = (value: unknown, at: string, ctx: Context) => T;
export type Decoded<D> = D extends Decoder<infer T> ? T : never;

function wrong(at: string, ctx: Context): never {
	throw new Rejected('invalid_field', `${at} (line ${ctx.line})`);
}

export const text: Decoder<string> = (v, at, ctx) => (typeof v === 'string' ? v : wrong(at, ctx));

export const key: Decoder<string> = (v, at, ctx) =>
	typeof v === 'string' && v !== '' ? v : wrong(at, ctx);

/** Rejects what JSON.parse may have rounded, so no ID or quantity can silently change. */
export const int: Decoder<number> = (v, at, ctx) =>
	Number.isSafeInteger(v) ? (v as number) : wrong(at, ctx);

export const count: Decoder<number> = (v, at, ctx) => {
	const n = int(v, at, ctx);
	return n >= 0 ? n : wrong(at, ctx);
};

export const id: Decoder<number> = (v, at, ctx) => {
	const n = int(v, at, ctx);
	return n > 0 ? n : wrong(at, ctx);
};

/** Any finite one, for what is measured. */
export const number: Decoder<number> = (v, at, ctx) => (typeof v === 'number' && Number.isFinite(v) ? v : wrong(at, ctx));

export const flag: Decoder<boolean> = (v, at, ctx) => (typeof v === 'boolean' ? v : wrong(at, ctx));

export const ignored: Decoder<unknown> = (v) => v;

export function nullable<T>(inner: Decoder<T>): Decoder<T | null> {
	return (v, at, ctx) => (v === null ? null : inner(v, at, ctx));
}

/** The field may be absent. A field that is absent without this is an error. Absent everywhere is reported. */
export function optional<T>(inner: Decoder<T>): Decoder<T | undefined> {
	return (v, at, ctx) => {
		ctx.problems.optional(at, v !== undefined);
		return v === undefined ? undefined : inner(v, at, ctx);
	};
}

export function list<T>(inner: Decoder<T>): Decoder<T[]> {
	return (v, at, ctx) =>
		Array.isArray(v) ? v.map((x) => inner(x, `${at}[]`, ctx)) : wrong(at, ctx);
}

/** A new word may be a valid extension: hold the package instead of guessing its meaning. */
export function oneOf<const W extends readonly string[]>(words: W): Decoder<W[number]> {
	return (v, at, ctx) => {
		const word = text(v, at, ctx);
		if (!words.includes(word)) ctx.problems.hold('unknown_value', at);
		return word;
	};
}

/** Unknown fields are reported and dropped. They never reach the result. */
export function object<S extends Record<string, Decoder<unknown>>>(
	shape: S
): Decoder<{ [K in keyof S]: Decoded<S[K]> }> {
	const fields = Object.entries(shape);
	return (v, at, ctx) => {
		if (typeof v !== 'object' || v === null || Array.isArray(v)) wrong(at, ctx);
		const source = v as Record<string, unknown>;
		for (const name of Object.keys(source))
			if (!Object.hasOwn(shape, name)) ctx.problems.warn('unknown_field', `${at}.${/^[a-z_]{1,40}$/.test(name) ? name : '?'}`);
		const result: Record<string, unknown> = {};
		for (const [name, decoder] of fields)
			result[name] = decoder(
				Object.hasOwn(source, name) ? source[name] : undefined,
				`${at}.${name}`,
				ctx
			);
		return result as { [K in keyof S]: Decoded<S[K]> };
	};
}
