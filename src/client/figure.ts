/**
 * How the reader wants the figure that wears things: chosen once, it stays so with everything that is opened later. Only
 * on the device. When a reader has a profile with a character of their own, that one goes before it.
 */
export type Figure = { pose?: string; skin?: string | null };
const PLACE = 'figure';
const isName = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9_-]{1,40}$/.test(value);

export function keptFigure(): Figure {
	try {
		const { pose, skin } = JSON.parse(localStorage.getItem(PLACE) ?? '{}') as Record<string, unknown>;
		return { ...(isName(pose) && { pose }), ...(isName(skin) && { skin }) };
	} catch {
		return {};
	}
}
export function keepFigure(figure: Figure): void {
	try {
		localStorage.setItem(PLACE, JSON.stringify({ ...keptFigure(), ...figure }));
	} catch {
		// Then it is as the reader wants it only until the next thing.
	}
}
/**
 * Whose avatar somebody has who does something in the viewer. The only place that answers this. Nobody can sign in yet,
 * so there is no avatar of an account: the reader is the standard one, as they have it on this device. When an account has
 * one, it is given here for the `reader`. Everybody else is always the standard one.
 */
export const avatarOf = (who: 'reader' | 'other'): Pick<Figure, 'skin'> => (who === 'reader' ? { skin: keptFigure().skin ?? null } : { skin: null });
/** What of it there is: another release can have other poses. The first pose is the usual one. */
export function figureIn(figure: Figure, there: { poses: { id: string }[]; skins: { id: string }[] }): { pose: string; skin: string | null } {
	return { pose: (there.poses.find((p) => p.id === figure.pose) ?? there.poses[0]!).id, skin: there.skins.find((s) => s.id === figure.skin)?.id ?? null };
}
