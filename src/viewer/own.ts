import type { Texture } from 'three';
import { SRGBColorSpace, Vector2, Vector3, Vector4 } from 'three';
import { EVEN, type Program } from './light.ts';

/**
 * What the shaders of some materials do beyond a strip of colours, layers and lines (glTF `extras.own`, made by
 * tools/web_own.py of the data builder). Every calculation here is READ from the game's compiled shaders; its numbers and
 * colours (linear) come with the model. `uv`: sets of coordinates. `values.place`: a point of the file times the fourth number
 * plus the first three is its place in metres. The game counts from its world, a piece here from its own origin.
 */
type Value = number | number[] | number[][];
/** `pictures`: textures by their number in the file. `plain`: those whose numbers are no colours. */
export type Own = { kind: keyof typeof KINDS; uv?: number[]; plain?: string[]; pictures?: Record<string, number>; values: Record<string, Value>; /** And the picture that a material of the file, by its number, has just now: that of a dye, if it wears one. */ maps?: Record<string, number> };

/** `head`: functions. `colour`: after the colour of the strip, changes `diffuseColor.rgb`. `facing`: changes `normal`. `seen`: when the way a point looks is known, changes `diffuseColor.rgb` and `ownGlow`, which is light of its own. */
type Code = { head?: string; colour?: string; facing?: string; seen?: string; stirs?: true };

/** Places in centimetres along the axes of the game: x to the front, y to the right, z up. */
const PLACE = `
vec3 ownToGame(vec3 v) { return vec3(v.z, -v.x, v.y); }
vec3 ownAt() { return ownToGame(ownPoint * place.w + place.xyz) * 100.0; }
`;
const BY_PLACE = `${PLACE}
/** 0 where the sheets for near things are seen, 1 where those for far ones are. */
float ownFarAt(float away) { return clamp(((away - beyond) * 100.0 + blend.x) / blend.y, 0.0, 1.0); }
float ownFar() { return ownFarAt(vViewPosition.z); }
/** Nothing that is shown is near enough, or far enough, for the one kind: then it is not looked up at all. The same for the whole picture, so that all is asked as before. */
bool ownNoNear() { return ownFarAt(reach.x) >= 1.0; }
bool ownNoFar() { return ownFarAt(reach.y) <= 0.0; }
vec3 ownBump(sampler2D from, vec2 at) { vec2 xy = texture2D(from, at).rg * 2.0 - 1.0; return vec3(-xy, sqrt(max(1.0 - dot(xy, xy), 0.0))); }
`;
const BARK = `
/** A normal map from three sides, in the axes of the game. */
vec3 ownThree(sampler2D from, vec3 at, vec3 up) {
	vec3 a = ownBump(from, at.xz), b = ownBump(from, at.yz), c = ownBump(from, at.xy);
	vec3 side = mix(vec3(a.x, a.z * up.y, a.y), vec3(b.z * up.x, b.x, b.y), min(abs(up.x), 1.0));
	return normalize(mix(side, vec3(c.xy, c.z * up.z), min(abs(up.z), 1.0)));
}`;
const GROUND = `
/** The same with one picture for all upright sides. */
vec3 ownSides(sampler2D from, vec2 at, vec3 up) {
	vec3 a = ownBump(from, at), c = ownBump(from, at.xx);
	vec3 side = mix(vec3(a.x, a.z * up.y, a.y), vec3(a.z * up.x, a.x, a.y), min(abs(up.x), 1.0));
	return normalize(mix(side, vec3(c.xy, c.z * up.z), min(abs(up.z), 1.0)));
}`;
/** The ruins: a normal map from three sides, turned into the frame that the shader makes of each (axes of the game). */
const RUINS = `${PLACE}
float ownTop(vec3 up) { return clamp(up.z * 0.5 * sharp + start, 0.0, 1.0); }
vec3 ownLevel(sampler2D from, vec2 at) { vec2 xy = texture2D(from, at).rg * 2.0 - 1.0; return vec3(xy, sqrt(max(1.0 - dot(xy, xy), 0.0))); }
vec3 ownAlong(vec3 t, vec3 up, vec3 n) { float wide = dot(t, t); if (wide < 0.000001) return up * n.z; t /= sqrt(wide); return t * n.x + cross(t, up) * n.y + up * n.z; }
vec3 ownLaid(vec3 by, vec3 a, vec3 b, vec3 c) {
	vec3 up = normalize(by);
	vec3 side = mix(a * vec3(by.y < 0.0 ? 1.0 : -1.0, -1.0, 1.0), b * vec3(by.x < 0.0 ? -1.0 : 1.0, -1.0, 1.0), min(abs(by.x), 1.0));
	return mix(ownAlong(vec3(up.y, -up.x, 0.0), up, side), ownAlong(vec3(-up.z, 0.0, up.x), up, c * vec3(by.z < 0.0 ? -1.0 : 1.0, -1.0, 1.0)), min(abs(by.z), 1.0));
}
vec3 ownBent() {
	vec3 at = ownAt(), by = ownToGame(ownLooks);
	vec3 ground = at / -800.0;
	vec3 bent = ownLaid(by, ownLevel(level, ground.xz), ownLevel(level, ground.yz), ownLevel(level, ground.xy));
	#ifdef HAS_STONE
		vec2 on = vec2(at.x + at.y, at.z) / size;
		vec3 wall = ownLevel(bumps, on);
		bent = mix(ownLaid(by, wall, wall, ownLevel(bumps, on.xx)), bent, ownTop(by));
	#endif
	return normalize(mix(bent, normalize(by), plainer));
}`;
/** From the axes of the game back to those of the picture. */
const TURN = `normal = normalize(normalMatrix * vec3(-bent.y, bent.z, bent.x));
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif`;

/** The place of a sheet that is laid on a thing by place: on a side that looks along x, and on one that looks along z. */
const LAID = `
vec3 ownAt() { return (ownPoint * place.w + place.xyz) / wide; }
vec2 ownAlongX() { vec3 at = ownAt(); return vec2(at.z, 1.0 - at.y); }
vec2 ownAlongZ() { vec3 at = ownAt(); return vec2(-at.x, 1.0 - at.y); }`;
const KINDS = {
	/** Instruments and treats: colours where a channel of a sheet lies between two steps on some columns, then lines. */
	bands: {
		colour: `{
	vec3 strip = diffuseColor.rgb, colour = strip;
	int column = int(vMapUv.x * float(textureSize(map, 0).x));
	vec3 here = texture2D(pattern, ownUv0).rgb;
	for (int i = 0; i < BANDS; i++) {
		float much = ((int(bands[i].y) >> column) & 1) == 1 ? here[int(bands[i].x)] : 0.0;
		float on = past(bands[i].z, much) * (1.0 - past(bands[i].w, much));
		colour = mix(colour, bandPaint[i] < 0.0 ? strip * 0.2 : paints[int(bandPaint[i])], on);
	}
	#ifdef EDGES
	for (int i = 0; i < EDGES; i++) {
		float much = ((int(edges[i].y) >> column) & 1) == 1 ? here[int(edges[i].x)] : 0.0;
		colour *= 1.0 - past(edges[i].z, much) * (1.0 - past(edges[i].w, much)) + paints[int(edgePaint[i])] * edgeTimes;
	}
	float lineHere = texture2D(lines, ownUv1).g;
	#else
	float lineHere = texture2D(pattern, ownUv1).g;
	#endif
	diffuseColor.rgb = mix(colour, line, past(lineFrom, lineHere));
}`
	},
	/** The pattern of a glider (colours 1, 0, 2 of the strip where red, blue, green are) with the lines around it, and the other lines only where there is no pattern. */
	glider: {
		colour: `{
	// The sheet stands in the place of the one for shade.
	vec3 marks = texture2D(aoMap, vAoMapUv).rgb;
	vec3 on = vec3(past(0.5, marks.r), past(0.5, marks.g), past(0.5, marks.b));
	vec3 line = max(vec3(past(0.2, marks.r), past(0.2, marks.g), past(0.2, marks.b)) - on, 0.0);
	float hatched = past(0.1, texture2D(lines, ownUv1).g);
	vec3 colour = mix(diffuseColor.rgb, texelFetch(map, ivec2(1, 0), 0).rgb, on.r);
	colour = mix(colour, texelFetch(map, ivec2(0, 0), 0).rgb, on.b);
	colour = mix(colour, texelFetch(map, ivec2(2, 0), 0).rgb, on.g);
	float left = mix(1.0 - hatched, 1.0 - line.r, (1.0 - on.g) * (1.0 - on.b));
	left *= mix(left, 1.0 - line.b, 1.0 - on.g) * (1.0 - line.g);
	diffuseColor.rgb = colour * left;
}`
	},
	/** The trunks of trees: four colours by three sheets that are laid on by place, from afar two by one. */
	bark: {
		head: BY_PLACE + BARK,
		colour: `{
	vec3 at = ownAt();
	vec2 on = vec2(at.x + at.y, at.z);
	vec3 near = vec3(0.0), far = vec3(0.0);
	if (!ownNoNear()) {
		near = mix(colours[1], colours[0], texture2D(mask0, on / sizes.x).rgb);
		near = mix(colours[2], near, texture2D(mask1, on / sizes.y).rgb);
		near = mix(colours[3], near, texture2D(mask2, on / sizes.z).rgb);
	}
	if (!ownNoFar()) far = mix(colours[1], colours[0], texture2D(mask3, on / sizes.w).rgb);
	diffuseColor.rgb = mix(near, far, ownFar());
}`,
		facing: `{
	vec3 at = ownAt(), up = ownToGame(normalize(ownLooks));
	vec3 bentNear = ownNoNear() ? vec3(0.0) : ownThree(near, at / bumps.x, up);
	vec3 bentFar = ownNoFar() ? vec3(0.0) : ownThree(far, at / bumps.y, up);
	vec3 bent = normalize(mix(bentNear, bentFar, ownFar()));
	${TURN}
}`
	},
	/** Rock and ground: four colours by one sheet on the sides, grass above, darker below. */
	ground: {
		head: BY_PLACE + GROUND,
		colour: `{
	vec3 at = ownAt(), up = ownToGame(normalize(ownLooks));
	vec2 on = vec2(at.x + at.y, at.z);
	vec3 much = texture2D(cliff, on / sizes[0]).rgb;
	vec3 colour = mix(cliffs[3], mix(cliffs[2], mix(cliffs[1], cliffs[0], much.b), much.g), much.r);
	colour = mix(colour, mix(cliffs[5], cliffs[4], texture2D(cliffFar, on / sizes[1]).b), ownFar());
	vec3 green = mix(grass[1], grass[0], texture2D(grass0, at.xy / sizes[2]).rgb);
	vec2 more = texture2D(grass1, at.xy / sizes[3]).rg;
	green = mix(mix(grass[3], mix(grass[2], green, more.r), more.g), grass[0], ownUv0.x);
	colour = mix(colour, green, past(above, up.z));
	vec3 below = mix(cliffs[1], cliffs[0], sqrt(texture2D(cliff, at.xy / sizes[4]).b)) * dark;
	diffuseColor.rgb = mix(colour, below, past(0.65, -up.z));
}`,
		facing: `{
	vec3 at = ownAt(), up = ownToGame(normalize(ownLooks));
	vec2 on = vec2(at.x + at.y, at.z);
	vec3 bentNear = ownNoNear() ? vec3(0.0) : ownSides(near, on / bumps.x, up);
	vec3 bentFar = ownNoFar() ? vec3(0.0) : ownSides(far, on / bumps.y, up);
	vec3 bent = mix(bentNear, bentFar, ownFar());
	bent = normalize(mix(bent, up, smoothstep(0.5, 0.7, abs(up.z))));
	${TURN}
}`
	},
	/** Grass over ruins: three colours, each as much as a picture says. Where it says nothing the colour stays. */
	meadow: {
		colour: `{
	vec3 much = texture2D(weights, ownUv0).rgb;
	float all = much.r + much.g + much.b;
	if (all > 0.0) diffuseColor.rgb = (colours[0] * much.r + colours[1] * much.g + colours[2] * much.b) / all;
}`
	},
	/** Stone of the ruins, or the grass on it. By night lines shine in it, where a wave of light passes. */
	ruins: {
		stirs: true,
		head: RUINS,
		colour: `{
	vec3 at = ownAt(), by = ownToGame(ownLooks);
	#ifdef HAS_STONE
		vec2 on = vec2(at.x + at.y, at.z) / size;
		vec3 here = mix(stones[0], stones[1], texture2D(stone, on).rgb);
		#ifdef HAS_LINES
			vec3 much = texture2D(lines, on).rgb * texture2D(waves, at.xy / 5000.0 + 0.05 * seconds).rgb;
			here += much * ((night > 0.0 ? MOON_TINT * shine * strong : vec3(0.0)) - here);
		#endif
		here = mix(here, mix(stones[0], stones[1], texture2D(stone, at.xy / size).rgb), ownTop(by));
		vec3 below = mix(stones[0], stones[1], texture2D(stone, at.xy / deep).rgb);
		here = mix(below, here, clamp((ownBent().z * 0.5 + 0.5) * 2200.0 - 300.0, 0.0, 1.0));
		diffuseColor.rgb = min(here, 1.0);
		ownGlow = (here - diffuseColor.rgb) * aroundOn(0.0);
	#else
		vec3 here = mix(grass[1], grass[0], texture2D(grass0, at.xy / grassSizes.x).rgb);
		here = mix(grass[2], here, texture2D(grass1, at.xy / grassSizes.y).r);
		diffuseColor.rgb = mix(here, grass[0], ownUv0.x);
	#endif
}`,
		facing: `{
	vec3 bent = ownBent();
	${TURN}
}`
	},
	/** The floor of a dance: a pattern that wanders under glass, which mirrors a picture of a window. It shines `strong` times as much as the light around it. */
	floor: {
		stirs: true,
		seen: `{
	vec3 to = normalize(vViewPosition);
	vec3 back = reflect(-to, normal);
	vec3 drawn = texture2D(pattern, ownUv0 * often + seconds * moves).rgb;
	diffuseColor.rgb = mix(first, (drawn.r + drawn.g + drawn.b) * tint + second, texture2D(mirror, vec2(back.x, -back.y) * 0.5 + 0.5).rgb);
	float high = dot(normal, upwards);
	ownGlow = diffuseColor.rgb * (aroundOn(0.0) + (night > 0.0 ? 0.0 : ${EVEN.toFixed(1)})) * (strong - 1.0);
	ownGlow += 0.05 * strong * smoothstep(0.25, 0.75, 1.0 - max(dot(normal, to), 0.0)) * aroundOn(high);
}`
	},
	/** A belt whose sheet runs along: two colours by its picture, and its bumps, which lie along the sheet. */
	belt: {
		stirs: true,
		head: `
vec2 ownAlong() { return ownUv0 + 1.0 - fract(moves * 10.0 * fract(0.1 * seconds)); }`,
		colour: `diffuseColor.rgb = mix(second, first, texture2D(sheet, ownAlong()).rgb);`,
		facing: `{
	vec3 atX = dFdx(-vViewPosition), atY = dFdy(-vViewPosition);
	vec2 uvX = dFdx(ownUv0), uvY = dFdy(ownUv0);
	vec3 crossX = cross(normal, atX), crossY = cross(atY, normal);
	vec3 along = crossY * uvX.x + crossX * uvY.x, down = crossY * uvX.y + crossX * uvY.y;
	float size = max(dot(along, along), dot(down, down));
	vec2 xy = texture2D(bumps, ownAlong()).rg * 2.0 - 1.0;
	if (size > 0.0) normal = normalize((xy.x * along + xy.y * down) * inversesqrt(size) + sqrt(max(1.0 - dot(xy, xy), 0.0)) * normal);
}`
	},
	/** One colour that is its own light and goes out once a second, `pulse` of the way: for the lower half of a sine it stays at 0.03. */
	blinks: {
		stirs: true,
		seen: `{
	vec3 here = first * strong * mix(1.0, max(sin(2.0 * PI * seconds), 0.03), pulse);
	diffuseColor.rgb = min(here, 1.0);
	ownGlow = here - diffuseColor.rgb * (aroundOn(0.0) + (night > 0.0 ? 0.0 : ${EVEN.toFixed(1)}));
}`
	},
	/** Two sheets of fine strokes over the colours of the strip. */
	paper: {
		colour: `diffuseColor.rgb *= min(texture2D(fine, ownUv0 * 3.0 * often).rgb + 0.5, 1.0) * min(texture2D(marks, ownUv0 * vec2(1.0, 2.0) * often).rgb + markColour, 1.0);`
	},
	/** Glass: two colours by a picture of a window that it mirrors, and a light edge. A window of a house has the colour of the sun for the first, and some shine by night. */
	glass: {
		seen: `{
	vec3 to = normalize(vViewPosition);
	vec3 back = reflect(-to, normal);
	vec3 from = first + sun * (night > 0.0 ? vec3(0.0) : SUN_TINT);
	diffuseColor.rgb = mix(from, second, texture2D(mirror, vec2(back.x, -back.y) * 0.5 + 0.5).rgb);
	ownGlow = past(0.5, pow(1.0 - max(dot(normal, to), 0.0), 4.0)) * 1.25 * aroundOn(dot(normal, upwards));
	ownGlow += night > 0.0 ? moon * MOON_TINT : vec3(0.0);
}`
	},
	/**
	 * A sheet that lies on a wall by place, `wide` metres wide and high: on a side that looks along x, on one that looks along z
	 * and on a level one. Between them it is mixed, and the more a face is level the more it has of one plain colour: `level`, or
	 * the column `slot` of the strip. Its bumps go over into the plain face in the same way.
	 */
	mixed: {
		head: LAID,
		colour: `{
	vec3 at = ownAt(), up = abs(ownLooks);
	vec4 here = mix(texture2D(sheet, ownAlongX()), texture2D(sheet, ownAlongZ()), clamp(3.0 * up.z - 1.0, 0.0, 1.0));
	here = mix(here, texture2D(sheet, vec2(at.z, -at.x)), clamp(3.0 * up.y - 1.0, 0.0, 1.0));
	#ifdef HAS_STRIP
		vec3 level = texelFetch(strip, ivec2(int(slot), 0), 0).rgb;
	#endif
	diffuseColor.rgb = mix(here.rgb, level, min(up.y, 1.0));
	if (shineInPattern) diffuseColor.a = here.a;
}`,
		facing: `{
	#ifdef HAS_BUMPS
	vec3 a = texture2D(bumps, ownAlongX()).rgb * 2.0 - 1.0, b = texture2D(bumps, ownAlongZ()).rgb * 2.0 - 1.0;
	vec3 bent = mix(vec3(a.z * ownLooks.x, a.y, a.x), vec3(-b.x, b.y, b.z * ownLooks.z), min(abs(ownLooks.z), 1.0));
	normal = normalize(normalMatrix * mix(bent, ownLooks, min(abs(ownLooks.y), 1.0)));
	#endif
}`
	},
	/** The same of a floor: on a level face lies the sheet too, and no plain colour. */
	laid: {
		head: LAID,
		colour: `{
	vec3 at = ownAt(), up = clamp(3.0 * abs(ownLooks) - 1.0, 0.0, 1.0);
	vec4 here = mix(texture2D(sheet, ownAlongX()), texture2D(sheet, ownAlongZ()), up.z);
	here = mix(here, texture2D(sheet, vec2(at.z, -at.x)), up.y);
	diffuseColor.rgb = here.rgb;
	if (shineInPattern) diffuseColor.a = here.a;
}`,
		facing: `{
	#ifdef HAS_BUMPS
	vec3 at = ownAt(), up = min(abs(ownLooks), 1.0);
	vec3 a = texture2D(bumps, ownAlongX()).rgb * 2.0 - 1.0, b = texture2D(bumps, ownAlongZ()).rgb * 2.0 - 1.0, c = texture2D(bumps, vec2(at.z, -at.x)).rgb * 2.0 - 1.0;
	vec3 bent = mix(vec3(a.z * ownLooks.x, a.y, a.x), vec3(-b.x, b.y, b.z * ownLooks.z), up.z);
	normal = normalize(normalMatrix * mix(bent, vec3(-c.y, c.z * ownLooks.y, c.x), up.y));
	#endif
}`
	},
	/** Water of the spirits that turns slowly about the middle of its face, between two colours. */
	eddies: {
		stirs: true,
		colour: `{
	vec2 from = ownUv0 - 0.5;
	float away = length(from);
	float inner = max(1.0 - 2.0 * away, 0.0);
	float much = 1.0 - exp(-pow(2.333 * inner, 2.0));
	float turned = 2.0 * PI * (fract(-0.01 * seconds) - 0.1 * much);
	float s = sin(turned), c = cos(turned);
	float wide = sin(2.0 * PI * (away + fract(-0.04 * seconds))) * 2.0 / 3.0;
	vec3 here = much * texture2D(eddies, (vec2(from.x * c - from.y * s, from.x * s + from.y * c) + 0.5) * wide).rgb;
	here *= here;
	diffuseColor.rgb = mix(first, second, vec3(past(0.1, here.r), past(0.1, here.g), past(0.1, here.b)));
}`
	},
	/** The pipes of the spirits. What rises in them rises with `seconds`. */
	pipes: {
		stirs: true,
		head: PLACE,
		seen: `{
	float away = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
	float edged = away * 0.96 + 0.04;
	float up = normalize(ownLooks).y * 0.25 + 0.75;
	float large = texture2D(bubbles, ownUv0 + seconds * moves.xy).r;
	float small = texture2D(bubbles, 4.0 * (ownUv0 + seconds * moves.zw)).r;
	float much = max(past(1.0 - up * rims.y, edged), smoothstep(0.45, 0.47, (1.0 - pow(max(away, 0.0001), rims.z)) * large));
	diffuseColor.rgb = mix(speck, mix(body, bubble, much), smoothstep(0.26, 0.27, small));
	vec3 tint = mix(low, top, clamp(((ownAt().z - rise.x) * rise.y + 0.5) * 0.5, 0.0, 1.0));
	ownGlow = pow(max(tint, 0.0), vec3(4.0)) + rimTint * past(1.0 - up * rims.x, edged);
}`
	}
} satisfies Record<string, Code>;

const numbers = (v: unknown): v is number[] => Array.isArray(v) && typeof v[0] === 'number';
const vector = (v: number[]) => (v.length === 2 ? new Vector2(...(v as [number, number])) : v.length === 3 ? new Vector3(...(v as [number, number, number])) : new Vector4(...(v as [number, number, number, number])));

export async function ownProgram(own: Own, texture: (number: number) => Promise<Texture>, mapOf: (material: number) => Texture | null): Promise<Program> {
	const pictures = await Promise.all(
		Object.entries(own.pictures ?? {}).map(async ([name, number]) => {
			const map = await texture(number);
			if (!own.plain?.includes(name) && map.colorSpace !== SRGBColorSpace) Object.assign(map, { colorSpace: SRGBColorSpace, needsUpdate: true });
			return [name, map] as const;
		})
	);
	const code: Code = KINDS[own.kind];
	const values: Record<string, Value> = { ...own.values };
	const defines: string[] = [];
	// A band is four numbers, and the number of its colour stands beside it.
	for (const [name, paint, size] of [['bands', 'bandPaint', 'BANDS'], ['edges', 'edgePaint', 'EDGES']] as const) {
		const rows = values[name] as number[][] | undefined;
		if (!rows) continue;
		defines.push(`#define ${size} ${rows.length}`);
		values[name] = rows.map((r) => r.slice(0, 4));
		values[paint] = rows.map((r) => [r[4]!]);
	}
	const uniforms: Record<string, { value: unknown }> = {};
	const lines = ['#define OWN_GLOW', 'varying vec3 ownPoint;', 'varying vec3 ownLooks;', 'uniform mat3 normalMatrix;', 'vec3 ownGlow = vec3(0.0);', ...defines];
	for (const [name, map] of pictures) {
		uniforms[name] = { value: map };
		lines.push(`#define HAS_${name.toUpperCase()}`, `uniform sampler2D ${name};`);
	}
	for (const [name, number] of Object.entries(own.maps ?? {})) {
		uniforms[name] = { get value() { return mapOf(number); } };
		lines.push(`#define HAS_${name.toUpperCase()}`, `uniform sampler2D ${name};`);
	}
	for (const [name, value] of Object.entries(values)) {
		if (!Array.isArray(value)) {
			uniforms[name] = { value };
			lines.push(`uniform float ${name};`);
		} else if (numbers(value)) {
			const isList = value.length > 4;
			uniforms[name] = { value: isList ? value : vector(value) };
			lines.push(isList ? `uniform float ${name}[${value.length}];` : `uniform vec${value.length} ${name};`);
		} else {
			const rows = value as number[][];
			const one = rows[0]!.length === 1;
			uniforms[name] = { value: one ? rows.map((r) => r[0]!) : rows.map(vector) };
			lines.push(`uniform ${one ? 'float' : `vec${rows[0]!.length}`} ${name}[${rows.length}];`);
		}
	}
	const sets = (own.uv ?? []).map((set, i) => ({ set, name: `ownUv${i}` }));
	const needs = [...new Set(sets.map(({ set }) => set).filter((k) => k > 0))];
	return {
		key: `${own.kind}|${own.uv ?? []}|${lines.join('')}`,
		uniforms,
		maps: pictures.map(([, map]) => map),
		stirs: code.stirs === true,
		vertex: {
			head: ['varying vec3 ownPoint;', 'varying vec3 ownLooks;', ...needs.map((k) => `#if !defined(USE_UV${k}) && !defined(OWN_UV${k})\n#define OWN_UV${k}\nattribute vec2 uv${k};\n#endif`), ...sets.map(({ name }) => `varying vec2 ${name};`)].join('\n'),
			body: ['ownPoint = position;', 'ownLooks = normal;', ...sets.map(({ set, name }) => `${name} = uv${set > 0 ? set : ''};`)].join('\n')
		},
		head: `${lines.join('\n')}\n${sets.map(({ name }) => `varying vec2 ${name};`).join('\n')}\n${code.head ?? ''}`,
		// Only in the passes that show a colour. For the sun the way a point looks is known already: see `into` in light.ts.
		colour: code.colour ? `if (phase > 2 && phase != 5) ${code.colour.startsWith('{') ? code.colour : `{ ${code.colour} }`}` : '',
		facing: code.facing ? `if (phase == 2) normal = texture2D(lightHere, gl_FragCoord.xy / lightSize).xyz;
else if (phase == 0 || phase == 3 || phase > 5) ${code.facing}` : '',
		seen: code.seen ? `if (phase > 2 && phase != 5) ${code.seen}` : ''
	};
}
