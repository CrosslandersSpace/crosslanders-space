/** Families of colours as people name them, in the order in which they stand: around the circle, then without a hue. */
export const COLOURS = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'brown', 'white', 'grey', 'black'] as const;
export type Colour = (typeof COLOURS)[number];

/** Lightness and strength from 0 to 1, and the hue in degrees, as the eye sees them (Oklab). */
function seen(colour: string): { light: number; strength: number; hue: number } {
	const [r, g, b] = [1, 3, 5].map((at) => {
		const part = parseInt(colour.slice(at, at + 2), 16) / 255;
		return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	}) as [number, number, number];
	const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt) as [number, number, number];
	const [x, y] = [1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
	return { light: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, strength: Math.hypot(x, y), hue: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360 };
}

/** `colour` as `#rrggbb`. */
export function familyOf(colour: string): Colour {
	const { light, strength, hue } = seen(colour);
	if (light < 0.2 || (light < 0.32 && strength < 0.03)) return 'black';
	// The game draws white things in a light grey.
	if (strength < 0.03 && light > 0.75) return 'white';
	if (strength < 0.025) return 'grey';
	if (hue < 12 || hue >= 345) return light > 0.5 ? 'pink' : 'red';
	if (hue < 40) return light > 0.74 ? 'pink' : light < 0.5 && strength < 0.075 ? 'brown' : 'red';
	if (hue < 78) return light < 0.52 || strength < 0.09 ? 'brown' : 'orange';
	if (hue < 112) return light < 0.55 || (light < 0.72 && strength < 0.09) ? 'brown' : 'yellow';
	if (hue < 165) return 'green';
	if (hue < 215) return 'teal';
	if (hue < 285) return 'blue';
	if (hue < 325) return 'purple';
	return light > 0.55 ? 'pink' : 'purple';
}

/** By family, then from light to dark. */
export function byColour(a: string, b: string): number {
	return COLOURS.indexOf(familyOf(a)) - COLOURS.indexOf(familyOf(b)) || seen(b).light - seen(a).light;
}
