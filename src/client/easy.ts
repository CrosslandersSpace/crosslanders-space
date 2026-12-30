/** On a slow or counted line, and on a weak device, a figure comes only when the reader asks for it. */
export function isEasy(): boolean {
	const { connection, deviceMemory } = navigator as { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
	return !connection?.saveData && !/2g|3g/.test(connection?.effectiveType ?? '') && (deviceMemory ?? 8) >= 4;
}
