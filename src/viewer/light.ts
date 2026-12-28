import type { MeshStandardMaterial } from 'three';

/**
 * The light of the pictures of the items, which follows the game's own drawings: a lit face is about 1.5 times as bright
 * (in sRGB) as its colour in the dye strip, and white stays below full white. It comes with the camera, so that every
 * side can be looked at.
 */
const LIT = 1.5;
const KNEE = 0.7;
/** From above, a little from the left: right, up and towards the eye. */
const FROM = [-0.25, 0.65, 0.65].map((c, _, all) => c / Math.hypot(...all)) as [number, number, number];
const AMBIENT = 125 / 230;
const DIRECT = 95 / 230;
const TOP = 12 / 230;

/** How much of the light a face gets that looks this way, seen from the camera. */
export const toneOf = ([x, y, z]: readonly [number, number, number]) => AMBIENT + DIRECT * Math.max(x * FROM[0] + y * FROM[1] + z * FROM[2], 0) + TOP * Math.max(y, 0);
/** One channel of a colour in sRGB, 0 to 1. */
export function lit(channel: number, tone: number): number {
	const c = channel * tone * LIT;
	return c < KNEE ? c : 1 - (1 - KNEE) * Math.exp((KNEE - c) / (1 - KNEE));
}

const n = (value: number) => value.toFixed(6);
/** The same two for the graphics card. The browser test holds them together. */
const SHADER = `#include <opaque_fragment>
{
	float tone = ${n(AMBIENT)} + ${n(DIRECT)} * max(dot(normal, vec3(${FROM.map(n).join(', ')})), 0.0) + ${n(TOP)} * max(normal.y, 0.0);
	vec3 c = sRGBTransferOETF(vec4(diffuseColor.rgb, 1.0)).rgb * tone * ${n(LIT)};
	vec3 soft = 1.0 - ${n(1 - KNEE)} * exp((${n(KNEE)} - max(c, ${n(KNEE)})) / ${n(1 - KNEE)});
	gl_FragColor.rgb = sRGBTransferEOTF(vec4(mix(soft, c, vec3(lessThan(c, vec3(${n(KNEE)})))), 1.0)).rgb;
}`;
export const lightUp: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
	shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', SHADER);
};
