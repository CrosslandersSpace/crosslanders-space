export const ARCHED = `varying vec3 seen;
void main() {
	seen = normalize(position);
	gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;
export const SKY = `uniform vec3 high, middle, low;
varying vec3 seen;
void main() {
	vec3 colour = mix(low, middle, smoothstep(-.03, .10, seen.y));
	gl_FragColor = vec4(mix(colour, high, smoothstep(.06, .36, seen.y)), 1.);
	#include <colorspace_fragment>
}`;

export const CROWN = `#include <fog_pars_vertex>
varying vec3 facing;
varying float up;
void main() {
	facing = normalize(mat3(instanceMatrix) * normal);
	up = normalize(position).y;
	vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.);
	gl_Position = projectionMatrix * mvPosition;
	#include <fog_vertex>
}`;
export const CLOUDS = `#include <fog_pars_fragment>
uniform vec3 sun, lit, middle, dark;
varying vec3 facing;
varying float up;
void main() {
	float light = dot(normalize(facing), sun) * .8 + up * .3;
	vec3 colour = mix(dark, middle, smoothstep(-.30, -.26, light));
	gl_FragColor = vec4(mix(colour, lit, smoothstep(.26, .30, light)), 1.);
	#include <fog_fragment>
	#include <colorspace_fragment>
}`;

/** \`way\`: metres to the edge of the paved way, the same as \`toWay\` of the scene. */
export const GROUND_TOOLS = `varying vec3 at;
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float cloudy(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3. - 2. * f);
	return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y);
}
float way(vec2 p) {
	float across = abs(p.y - (3.1 + .9 * sin(p.x * .28))) - .95;
	float front = p.y > 2. ? abs(p.x - (1.2 + .8 * sin(p.y * .5))) - 1. : 9.;
	return min(min(across, front), length(vec2(p.x - .5, (p.y - 2.2) * 1.15)) - 3.3);
}`;
/** Flat patches with clear edges: two greens beside the first, a dark hem, earth, and slabs on it. */
export const GROUND_COLOUR = `if (vColor.r > .985) {
	vec2 p = at.xz;
	float w = fwidth(p.x) + fwidth(p.y) * .5 + .004;
	float a = cloudy(p * .42 + 3.) * .7 + cloudy(p * 1.3) * .3;
	float b = cloudy(p * .36 + 40.) * .7 + cloudy(p * 1.5 + 9.) * .3;
	vec3 colour = vec3(.300, .468, .098);
	colour = mix(colour, vec3(.400, .550, .128), smoothstep(.60 - w * .4, .60 + w * .4, a));
	colour = mix(colour, vec3(.215, .386, .088), smoothstep(.64 - w * .4, .64 + w * .4, b));
	float d = way(p) + .5 * (cloudy(p * 1.7) - .5) + .16 * (cloudy(p * 5.) - .5);
	vec3 earth = vec3(.74, .60, .36);
	vec2 q = p * vec2(.62, 1.02) + vec2(cloudy(p * .7) * .5, cloudy(p * .7 + 7.) * .5);
	vec2 row = vec2(step(.5, fract(q.y * .5)) * .5, 0.);
	vec2 id = floor(q + row);
	float slab = length(max(abs(fract(q + row) - .5) - vec2(.34, .3), 0.)) - .07;
	if (dice(id) > .45) earth = mix(earth, vec3(.80, .70, .50) * (.95 + .1 * dice(id + 3.)), smoothstep(w * .7, -w * .7, slab));
	colour = mix(colour, vec3(.175, .32, .075), smoothstep(.17 + w * .6, .17 - w * .6, d));
	diffuseColor.rgb = mix(colour, earth, smoothstep(.09 + w * .6, .09 - w * .6, d));
} else if (vColor.r > .9) diffuseColor.rgb = vec3(.215, .386, .088);`;

export const COPY = `varying vec2 place;
void main() {
	place = uv;
	gl_Position = vec4(position.xy, 0., 1.);
}`;
/** Thin lines where a surface ends or folds. One divided by the distance is straight on every flat face, so only edges have a second difference. */
export const LINES = `uniform sampler2D picture, depth;
uniform vec2 step, range;
varying vec2 place;
float near(vec2 to) { return mix(1. / range.x, 1. / range.y, texture2D(depth, place + to * step).r); }
float bend(vec2 to, float here) { return abs(near(to) + near(-to) - 2. * here); }
void main() {
	vec3 colour = texture2D(picture, place).rgb;
	float here = near(vec2(0));
	float far = 1. / here;
	float most = max(max(bend(vec2(1, 0), here), bend(vec2(0, 1), here)), max(bend(vec2(.7, .7), here), bend(vec2(.7, -.7), here)));
	float line = smoothstep(.006, .022, most * far) * smoothstep(95., 45., far);
	gl_FragColor = vec4(mix(colour, colour * vec3(.26, .23, .29), line * mix(.8, .5, smoothstep(16., 40., far))), 1.);
	#include <colorspace_fragment>
}`;
