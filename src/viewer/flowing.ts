import { type Material, type Texture, Vector3, Vector4 } from 'three';

/**
 * Water, the foam of water that falls, and a flame that is a part of a thing (glTF `extras.flows`): pictures that run over
 * each other and are cut at a value, READ from the pixel shaders of the game's PC version. What was read stands in the model
 * as numbers; places are in metres from the origin of the thing, which stands for its place in the world.
 */
export type Flows =
	/** Pictures: waves, drops, spots, slopes. For the numbers see `WATER`. Colours: the spots against the light, the crests, the water, the bubbles. */
	| { water: { pictures: [number, number, number, number]; numbers: Four[]; colours: Three[] } }
	/** Pictures: foam, flecks, slopes. So often a second the foam and the flecks go along the second place. */
	| { foam: { pictures: [number, number, number]; speeds: [number, number] } }
	/** Pictures: shape, noise, colours. `scale`: how often the noise lies on it, `speed`: how fast it goes. */
	| { fire: { pictures: [number, number, number]; top: Three; bottom: Three; scale: number; speed: number } };
type Three = [number, number, number];
type Four = [number, number, number, number];
/** With its pictures, which are loaded. */
export type Flowing = { flows: Flows; maps: Texture[]; /** The middle and the size of the numbers in which the file has its places. */ grid: Vector4 };
/** Which of the pictures of a kind are in sRGB. */
const CODED = { water: [false, false, true, false], foam: [true, true, false], fire: [true, false, true] } as const;
const kindOf = (flows: Flows) => ('water' in flows ? 'water' : 'foam' in flows ? 'foam' : 'fire');
export const picturesOf = (flows: Flows): { texture: number; isCoded: boolean }[] => {
	const { pictures } = 'water' in flows ? flows.water : 'foam' in flows ? flows.foam : flows.fire;
	return pictures.map((texture, i) => ({ texture, isCoded: CODED[kindOf(flows)][i]! }));
};
export const flowingOf = (material: Material) => material.userData.flowing as Flowing | undefined;

/** The first picture is `flow0`. Each says what the colour is before any light falls on it. */
const COLOUR = {
	/**
	 * flowIs: 0 slopes (often, two speeds, how steep), 1 drops (often, speed, times) and how often bubbles, 2 speed of the
	 * bubbles, spots (often, power), times of the sun, 3 how the spots are bent (often, speed, how far) and how often waves,
	 * 4 what counts as a spot, by how far it turns away (power, times, least), and as a crest, 5 the same against the light,
	 * 6 the way of the waves (two speeds) and how they are bent (often, speed), 7 how far.
	 */
	water: `{
	vec2 at = flowAt;
	float slow = 0.008 * seconds;
	vec3 toEye = normalize(vViewPosition);
	// Two sheets of bubbles, one against the other.
	float bubbles = texture2D(flow1, flowIs[2].x * seconds + at * flowIs[1].w).r * texture2D(flow1, slow - at * flowIs[1].w).r;
	float drops = clamp(texture2D(flow1, flowIs[1].y * seconds + at * flowIs[1].x).r * texture2D(flow1, slow - at * flowIs[1].x).r * flowIs[1].z, 0.0, 1.0);
	vec2 bend = ROUND * (seconds * flowIs[3].y + at.yx * flowIs[3].x);
	float spots = texture2D(flow2, at * flowIs[2].y + vec2(cos(bend.x), sin(bend.y)) * flowIs[3].z).r;
	vec2 one = texture2D(flow3, seconds * flowIs[0].y + at * flowIs[0].x).rg * 2.0 - 1.0;
	vec2 two = texture2D(flow3, seconds * flowIs[0].z + at * flowIs[0].x).rg * 2.0 - 1.0;
	float high = sqrt(max(1.0 - dot(one, one), 0.0)) + sqrt(max(1.0 - dot(two, two), 0.0));
	vec3 slope = normalize(normalize(flowFront) * (one.x + two.x) * flowIs[0].w + normalize(flowSide) * (one.y + two.y) * flowIs[0].w + normalize(flowUp) * high);
	float shine = clamp(dot(2.0 * dot(slope, toEye) * slope - toEye, sunFrom), 0.0, 1.0);
	float much = (shine > 0.0 ? pow(shine, flowIs[2].z) : 0.0) * spots + drops;
	float turned = max(1.0 - max(dot(normalize(vNormal), toEye), 0.0), 0.0001);
	vec3 light = step(1.0 - (pow(turned, flowIs[4].x) * flowIs[4].y + flowIs[4].z), much) * flowIs[2].w * flowSun;
	light += past(1.0 - (pow(turned, flowIs[5].x) * flowIs[5].y + flowIs[5].z), much) * flowColours[0];
	vec2 sway = ROUND * (at.yx * flowIs[6].z + seconds * flowIs[6].w);
	float crest = past(flowIs[4].w, texture2D(flow0, at * flowIs[3].w + vec2(cos(sway.x), sin(sway.y)) * flowIs[7].x + seconds * flowIs[6].xy).r);
	diffuseColor.rgb = (light + mix(flowColours[2], flowColours[1], crest)) * mix(vec3(1.0), flowColours[3], past(0.1, bubbles));
}`,
	foam: `float flowDown = flowUv.y > 0.0 ? pow(flowUv.y, 0.05) * 16.0 : 0.0;
vec2 flowFoam = vec2(flowUv.x, flowDown + flowIs[0].x * seconds);
if ((texture2D(flow0, flowFoam).r + texture2D(flow1, vec2(flowUv.x, flowDown + flowIs[0].y * seconds)).r) * sqrt(max(flowUv.y, 0.0)) < 0.25) discard;`,
	fire: `{
	float noise = texture2D(flow1, flowUv * flowIs[0].x + vec2(0.25, 0.5) * flowIs[0].y * seconds).r;
	float bend = (1.0 - flowUv.y) * 0.2 * sin(2.0 * ROUND * (flowIs[0].y * seconds + flowUv.y));
	float much = pow(noise, 1.25) * texture2D(flow0, flowUv + vec2(bend, 0.0)).r;
	if (much < 0.125) discard;
	// From one band of its colours to the next there is no way between, nor may the picture be a smaller one there.
	vec3 band = textureLod(flow2, vec2(clamp(1.0 - 2.0 * much, 0.0, 1.0), 0.0), 0.0).rgb;
	diffuseColor.rgb = mix(flowColours[0], flowColours[1], flowUv.y > 0.0 ? flowUv.y * flowUv.y : 0.0) * band * 3.0;
}`
} as const;
/** The slopes of the foam turn the way a point looks, by the two ways in which its picture lies on it. */
const SLOPE = `{
	vec3 along = dFdx(-vViewPosition), over = dFdy(-vViewPosition);
	vec2 byX = dFdx(flowUv), byY = dFdy(flowUv);
	vec3 right = cross(over, normal), down = cross(normal, along);
	vec3 first = right * byX.x + down * byY.x, second = right * byX.y + down * byY.y;
	float most = max(dot(first, first), dot(second, second));
	vec2 by = texture2D(flow2, flowFoam).rg * 2.0 - 1.0;
	if (most > 0.0) normal = normalize((first * by.x + second * by.y) / sqrt(most) + normal * sqrt(max(1.0 - dot(by, by), 0.0)));
}`;

/** The parts of a program for a material that flows. `sun`: the colour of the sun by day, by night there is none. */
export function flowOf(flowing: Flowing | undefined, sun: string) {
	if (!flowing) return { key: '', uniforms: {}, vertex: { head: '', body: '' }, head: '', body: '', normal: '', light: '' };
	const { flows, maps, grid } = flowing;
	const kind = kindOf(flows);
	const numbers: Four[] = 'water' in flows ? flows.water.numbers : 'foam' in flows ? [[...flows.foam.speeds, 0, 0]] : [[flows.fire.scale, flows.fire.speed, 0, 0]];
	const colours: Three[] = 'water' in flows ? flows.water.colours : 'foam' in flows ? [[0, 0, 0]] : [flows.fire.top, flows.fire.bottom];
	const turned = ['flowFront', 'flowSide', 'flowUp'];
	return {
		key: kind,
		uniforms: {
			...Object.fromEntries(maps.map((map, i) => [`flow${i}`, { value: map }])),
			flowGrid: { value: grid },
			flowIs: { value: numbers.map((four) => new Vector4(...four)) },
			flowColours: { value: colours.map((three) => new Vector3(...three)) }
		},
		vertex: {
			head: kind === 'water' ? `uniform vec4 flowGrid;\nvarying vec2 flowAt;\n${turned.map((name) => `varying vec3 ${name};`).join('\n')}` : 'varying vec2 flowUv;',
			// The front of the thing is +z in the file, its right side -x.
			body: kind === 'water' ? `flowAt = vec2(position.z * flowGrid.w + flowGrid.z, -(position.x * flowGrid.w + flowGrid.x));\nflowFront = normalMatrix * vec3(0.0, 0.0, 1.0);\nflowSide = normalMatrix * vec3(-1.0, 0.0, 0.0);\nflowUp = normalMatrix * vec3(0.0, 1.0, 0.0);` : 'flowUv = uv;'
		},
		head: `#define ROUND 6.283185
${maps.map((_, i) => `uniform sampler2D flow${i};`).join('\n')}
uniform vec4 flowIs[${numbers.length}];
uniform vec3 flowColours[${colours.length}];
${kind === 'water' ? `varying vec2 flowAt;\n${turned.map((name) => `varying vec3 ${name};`).join('\n')}\n#define flowSun (night > 0.0 ? vec3(0.0) : ${sun})` : 'varying vec2 flowUv;'}`,
		body: COLOUR[kind],
		normal: kind === 'foam' ? SLOPE : '',
		// A flame has no other light than its own.
		light: kind === 'fire' ? 'falling = colour;' : ''
	};
}
