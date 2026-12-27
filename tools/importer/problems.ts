/** `rejected`: the package is wrong. `held`: it may be right, but a person has to decide first. */
export type Issue = { level: 'rejected' | 'held' | 'warning'; code: string; where?: string };

/** Messages name datasets, lines and fields, never the values found there. */
export class Rejected extends Error {
	readonly issue: Issue;
	/** What a record names and the package lacks. Never shown: it may be an internal name. */
	readonly missing: string | null;
	constructor(code: string, where?: string, missing: string | null = null) {
		super(where ? `${code}: ${where}` : code);
		this.missing = missing;
		this.issue = { level: 'rejected', code, ...(where ? { where } : {}) };
	}
}

export class Problems {
	readonly #issues = new Map<string, Issue & { count: number }>();
	/** Fields that a package may lack, and whether any record had them. */
	readonly #optional = new Map<string, boolean>();

	#add(level: Issue['level'], code: string, where?: string) {
		const key = `${level}|${code}|${where ?? ''}`;
		const known = this.#issues.get(key);
		if (known) known.count++;
		else this.#issues.set(key, { level, code, ...(where ? { where } : {}), count: 1 });
	}
	hold(code: string, where?: string) {
		this.#add('held', code, where);
	}
	/** Of another package that was read for this one. */
	pass(code: string, where: string) {
		this.#add('held', code, where);
	}
	warn(code: string, where?: string) {
		this.#add('warning', code, where);
	}
	optional(where: string, present: boolean) {
		if (present || !this.#optional.has(where)) this.#optional.set(where, present);
	}
	/** Fields that no record had although their place was there. */
	get absent() {
		return [...this.#optional].filter(([, present]) => !present).map(([where]) => where);
	}
	get held() {
		return [...this.#issues.values()].some((i) => i.level === 'held');
	}
	list() {
		return [...this.#issues.values()];
	}
}
