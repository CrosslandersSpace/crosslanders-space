import type { Texture } from 'three';
import { Vector2, Vector3, Vector4 } from 'three';

/**
 * What the shaders of some materials do beyond a strip of colours, layers and lines (glTF `extras.own`, made by
 * tools/web_own.py of the data builder). Every calculation here is READ from the game's compiled shaders; its numbers and
 * colours (linear) come with the model. `uv`: sets of coordinates. `values.place`: a point of the file times the fourth number
 * plus the first three is its place in metres. The game counts from its world, a piece here from its own origin.
 */
type Value = number | number[] | number[][];
export type Own = { kind: OwnKind; uv: number[]; pictures: Record<string, Texture>; values: Record<string, Value> };
export type OwnKind = keyof typeof KINDS;

/** `head`: functions. `colour`: after the colour of the strip, changes `diffuseColor.rgb`. `facing`: changes `normal`. `seen`: when the way a point looks is known, changes `diffuseColor.rgb` and `ownGlow`, which is light of its own. */
type Code = { head?: string; colour?: string; facing?: string; seen?: string };

/** Places in centimetres along the axes of the game: x to the front, y to the right, z up. */
const BY_PLACE = `
vec3 ownToGame(vec3 v) { return vec3(v.z, -v.x, v.y); }
vec3 ownAt() { return ownToGame(ownPoint * place.w + place.xyz) * 100.0; }
/** 0 where the sheets for near things are seen, 1 where those for far ones are. */
float ownFarAt(float away) { return clamp((away * 100.0 + blend.x) / blend.y, 0.0, 1.0); }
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
/** From the axes of the game back to those of the picture. */
const TURN = `normal = normalize(normalMatrix * vec3(-bent.y, bent.z, bent.x));
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif`;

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
	/** The pipes of the spirits. What rises in them rises with \`ownTime\`, in seconds. */
	pipes: {
		head: BY_PLACE.replace(/\/\*\* 0 where[^]*$/, ''),
		seen: `{
	float away = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
	float edged = away * 0.96 + 0.04;
	float up = normalize(ownLooks).y * 0.25 + 0.75;
	float large = texture2D(bubbles, ownUv0 + ownTime * moves.xy).r;
	float small = texture2D(bubbles, 4.0 * (ownUv0 + ownTime * moves.zw)).r;
	float much = max(past(1.0 - up * rims.y, edged), smoothstep(0.45, 0.47, (1.0 - pow(max(away, 0.0001), rims.z)) * large));
	diffuseColor.rgb = mix(speck, mix(body, bubble, much), smoothstep(0.26, 0.27, small));
	vec3 tint = mix(low, top, clamp(((ownAt().z - rise.x) * rise.y + 0.5) * 0.5, 0.0, 1.0));
	ownGlow = pow(max(tint, 0.0), vec3(4.0)) + rimTint * past(1.0 - up * rims.x, edged);
}`
	}
} satisfies Record<string, Code>;

const numbers = (v: unknown): v is number[] => Array.isArray(v) && typeof v[0] === 'number';
const vector = (v: number[]) => (v.length === 2 ? new Vector2(...(v as [number, number])) : v.length === 3 ? new Vector3(...(v as [number, number, number])) : new Vector4(...(v as [number, number, number, number])));

/** What `patch` in light.ts puts into the program of a material. `time`: for what moves. */
export function ownOf(own: Own | undefined, time: { value: number }) {
	if (!own) return { key: '', uniforms: {}, vertex: { head: '', body: '' }, head: '', colour: '', facing: '', seen: '' };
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
	const uniforms: Record<string, { value: unknown }> = { ownTime: time };
	const lines = ['uniform float ownTime;', 'varying vec3 ownPoint;', 'varying vec3 ownLooks;', 'uniform mat3 normalMatrix;', 'vec3 ownGlow = vec3(0.0);', ...defines];
	for (const [name, map] of Object.entries(own.pictures)) {
		uniforms[name] = { value: map };
		lines.push(`uniform sampler2D ${name};`);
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
	const sets = own.uv.map((set, i) => ({ set, name: `ownUv${i}` }));
	const needs = [...new Set(own.uv.filter((k) => k > 0))];
	return {
		key: `${own.kind}|${own.uv}|${lines.join('')}`,
		uniforms,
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
