import { Color, type MeshToonMaterial } from 'three';

/**
 * The tone of the 3D view (src/viewer/light.ts, which also says what was measured and what was not) for the living scene:
 * the same numbers, with the lights of the scene. 1.37 is measured on furniture; 1.25 for residents is FITTED to two
 * pictures of two bears, not read from the game; how both fade out in very strong colours is not measured.
 */
export type Tone = 'thing' | 'resident';
const SPREAD: Record<Tone, number> = { thing: 1.37, resident: 1.25 };

/** What the lights of the scene give to a white thing. */
export const SUNSHINE = new Color().setRGB(0.55, 0.44, 0.31).multiplyScalar(1.06);
export const FIRELIGHT = new Color('#ff9a3c');

const TONED = `
uniform float spread;
uniform vec3 sunshine, firelight;
vec3 bent(vec3 c) {
	vec3 soft = 1.0 - 0.143 * exp((0.857 - max(c, 0.857)) / 0.143);
	return mix(soft, c, vec3(lessThan(c, vec3(0.857))));
}
const vec3 PARTS = vec3(0.2126, 0.7152, 0.0722);
/** How far a colour is spread from its brightness: less where a strong colour would lose a channel. */
float held(vec3 colour, float strong) {
	float weak = 1.0 - min(min(colour.r, colour.g), colour.b) / max(dot(colour, PARTS), 0.000001);
	if (weak <= 0.5) return strong;
	float least = mix(strong * 0.5, 1.0, (weak - 0.5) * 2.0) / weak;
	return mix(strong, least, clamp((max(max(colour.r, colour.g), colour.b) - UNTIL) / (NONE - UNTIL), 0.0, 1.0));
}
/** \`direct\`: what the sun and the fire give to a white thing here. Both have one colour, so each can be told from the sum. */
vec3 toned(vec3 colour, vec3 direct) {
	float sun = clamp((direct.b * firelight.r - direct.r * firelight.b) / (sunshine.b * firelight.r - sunshine.r * firelight.b), 0.0, 1.0);
	vec3 light = mix(vec3(0.26, 0.3, 0.36), vec3(1.0), sun) + max(direct - sunshine * sun, 0.0);
	vec3 seen = colour * light * 1.82;
	vec3 shown = max(mix(vec3(dot(seen, PARTS)), seen, held(colour, spread)), 0.0);
	return sRGBTransferEOTF(vec4(bent(sRGBTransferOETF(vec4(shown, 1.0)).rgb), 1.0)).rgb;
}
`
	// 207 and 235 of 255, as light.
	.replaceAll('UNTIL', new Color().setRGB(207 / 255, 0, 0, 'srgb').r.toFixed(6))
	.replaceAll('NONE', new Color().setRGB(235 / 255, 0, 0, 'srgb').r.toFixed(6));

/** Gives a material this tone. Its own colour has to be white. */
export function giveTone(material: MeshToonMaterial, tone: Tone): MeshToonMaterial {
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, { spread: { value: SPREAD[tone] }, sunshine: { value: SUNSHINE }, firelight: { value: FIRELIGHT } });
		const change = (from: string, to: string) => {
			if (!shader.fragmentShader.includes(from)) throw new Error(`three.js has no ${from}`);
			shader.fragmentShader = shader.fragmentShader.replace(from, () => to);
		};
		change('void main() {', `${TONED}\nvoid main() {`);
		// The lights are added up as if the thing was white.
		change('#include <lights_toon_fragment>', 'ToonMaterial material;\nmaterial.diffuseColor = vec3(1.0);');
		change('#include <opaque_fragment>', 'outgoingLight = toned(diffuseColor.rgb, reflectedLight.directDiffuse);\n#include <opaque_fragment>');
	};
	// One program for both: they differ in a number.
	material.customProgramCacheKey = () => 'toned';
	return material;
}
