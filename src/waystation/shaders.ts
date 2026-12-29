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

/** `position` holds three numbers from 0 to 1: where a spark begins, how fast it rises, and when. */
export const SPARKS_RISE = `uniform float time, size;
varying float left;
void main() {
	float age = fract(time * (.16 + .12 * position.y) + position.z);
	left = 1. - age;
	float turn = position.x * 40.;
	vec3 to = vec3(cos(turn), 0., sin(turn)) * (.2 + .5 * position.y + .4 * age) + vec3(.25 * sin(time * 1.7 + turn), 1.4 + 3.6 * age, 0.);
	gl_Position = projectionMatrix * modelViewMatrix * vec4(to, 1.);
	gl_PointSize = max(2., size * (.05 + .05 * position.x) * left * projectionMatrix[1][1] / gl_Position.w * .5);
}`;
export const SPARKS_GLOW = `varying float left;
void main() {
	if (length(gl_PointCoord - .5) > .5) discard;
	gl_FragColor = vec4(1., .62, .16, min(1., left * 3.));
}`;

/** \`way\`: metres to the edge of what is paved, the same as \`toWay\` of the scene. */
export const GROUND_TOOLS = `varying vec3 at;
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float cloudy(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3. - 2. * f);
	return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y);
}
uniform sampler2D distances;
uniform vec4 box;
uniform float edge;
/** Metres to what is paved, and to a flower bed. */
vec2 away(vec2 p) { return (texture2D(distances, (p - box.xy) / box.zw).rg * 255. - 128.) / 60.; }`;
/** Flat patches with clear edges: two greens beside the first, a dark hem, rings of slabs with moss between them, and earth with single slabs on the paths. */
export const GROUND_COLOUR = `{
	vec2 p = at.xz;
	float w = fwidth(p.x) + fwidth(p.y) * .5 + .004;
	float a = cloudy(p * .42 + 3.) * .7 + cloudy(p * 1.3) * .3;
	float b = cloudy(p * .36 + 40.) * .7 + cloudy(p * 1.5 + 9.) * .3;
	vec3 grass = vec3(.300, .468, .098);
	grass = mix(grass, vec3(.400, .550, .128), smoothstep(.60 - w * .4, .60 + w * .4, a));
	grass = mix(grass, vec3(.215, .386, .088), smoothstep(.64 - w * .4, .64 + w * .4, b));
	float r = length(p) + .1 * (cloudy(p * 1.1 + 5.) - .5);
	vec2 far = away(p);
	float d = far.x + .5 * (cloudy(p * 1.7) - .5) + .16 * (cloudy(p * 5.) - .5);
	vec3 floored;
	if (r < edge + .3) {
		float ring = floor(r / 1.3);
		float many = max(5., floor(6.28318 * (ring + .5) * 1.3 / 1.75));
		float around = fract(atan(p.y, p.x) / 6.28318 + dice(vec2(ring, 2.))) * many;
		vec2 id = vec2(floor(around), ring);
		vec2 q = vec2((fract(around) - .5) * 6.28318 * r / many, (fract(r / 1.3) - .5) * 1.3);
		vec2 size = vec2(3.14159 * r / many, .65) - .22;
		float slab = length(max(abs(q) - size, 0.)) - .15 + .05 * cloudy(p * 4.);
		vec3 stone = mix(vec3(.62, .62, .54), vec3(.72, .69, .57), dice(id)) * (.93 + .1 * dice(id + 7.));
		float moss = smoothstep(.62 - w * .4, .62 + w * .4, cloudy(p * .8 + 20.) * .7 + cloudy(p * 2.6) * .3);
		floored = mix(vec3(.330, .420, .170), stone, smoothstep(w * .7, -w * .7, slab));
		floored = mix(floored, vec3(.360, .500, .130), moss);
	} else {
		floored = vec3(.74, .60, .36);
		vec2 q = p * vec2(.62, 1.02) + vec2(cloudy(p * .7) * .5, cloudy(p * .7 + 7.) * .5);
		vec2 row = vec2(step(.5, fract(q.y * .5)) * .5, 0.);
		vec2 id = floor(q + row);
		float slab = length(max(abs(fract(q + row) - .5) - vec2(.34, .3), 0.)) - .07;
		if (dice(id) > .4) floored = mix(floored, vec3(.68, .66, .55) * (.95 + .1 * dice(id + 3.)), smoothstep(w * .7, -w * .7, slab));
	}
	vec3 colour = mix(grass, vec3(.175, .32, .075), smoothstep(.17 + w * .6, .17 - w * .6, d));
	float bed = far.y + .12 * (cloudy(p * 3.) - .5);
	colour = mix(colour, mix(vec3(.46, .44, .38), vec3(.16, .10, .06), smoothstep(-.06 + w * .5, -.06 - w * .5, bed)), smoothstep(.07 + w * .5, .07 - w * .5, bed));
	diffuseColor.rgb = mix(colour, floored, smoothstep(.09 + w * .6, .09 - w * .6, d));
}`;

export const COPY = `varying vec2 place;
void main() {
	place = uv;
	gl_Position = vec4(position.xy, 0., 1.);
}`;
/** The same picture. */
export const SAME = `uniform sampler2D picture;
varying vec2 place;
void main() { gl_FragColor = texture2D(picture, place); }`;
/** The same picture with the same distances. */
export const AGAIN = `uniform sampler2D picture, depth;
varying vec2 place;
void main() {
	gl_FragColor = vec4(texture2D(picture, place).rgb, 1.);
	gl_FragDepth = texture2D(depth, place).r;
}`;
/** Thin lines where a surface ends or folds. One divided by the distance is straight on every flat face, so only edges have a second difference. */
export const LINES = `uniform sampler2D picture, depth;
uniform vec2 step, range, part;
varying vec2 place;
float near(vec2 at) { return mix(1. / range.x, 1. / range.y, texture2D(depth, at).r); }
float bend(vec2 at, vec2 to, float here) { return abs(near(at + to * step) + near(at - to * step) - 2. * here); }
vec3 lined(vec2 at) {
	vec3 colour = texture2D(picture, at).rgb;
	float here = near(at);
	float far = 1. / here;
	float most = max(max(bend(at, vec2(1, 0), here), bend(at, vec2(0, 1), here)), max(bend(at, vec2(.7, .7), here), bend(at, vec2(.7, -.7), here)));
	// Far away a line is wide for what it goes around, so it is weaker there.
	float line = smoothstep(.006, .022, most * far) * smoothstep(95., 45., far) * mix(.8, .5, smoothstep(16., 40., far));
	return mix(colour, colour * vec3(.26, .23, .29), line);
}
void main() {
	// Where more is drawn than the screen has: the mean of four points for each of its own.
	gl_FragColor = vec4(lined(place + part), 1.);
	if (part.x > 0.) gl_FragColor.rgb = (gl_FragColor.rgb + lined(place - part) + lined(place + part * vec2(1, -1)) + lined(place + part * vec2(-1, 1))) / 4.;
	#include <colorspace_fragment>
}`;
