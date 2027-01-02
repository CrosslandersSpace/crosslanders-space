/**
 * Choices without a name, if a group has several: a reader could not tell one from another, so they are not offered.
 * An address that names one goes on working.
 */
export function alike<T>(choices: T[], groupOf: (choice: T) => string, isNameless: (choice: T) => boolean): Set<T> {
	const groups = Map.groupBy(choices.filter(isNameless), groupOf);
	return new Set([...groups.values()].filter((g) => g.length > 1).flat());
}
