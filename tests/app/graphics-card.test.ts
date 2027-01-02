import { expect, it } from 'vitest';
import { drawnByProcessor } from '../../src/lib/graphics-card.ts';
import { askToDraw } from '../../src/waystation/scene.ts';

/** `plain`: what is said without the extension, which Firefox does not want to be asked for. */
const drawing = (plain: string, unmasked: string | null) => {
	const asked: string[] = [];
	const gl = {
		RENDERER: 1,
		getParameter: (what: number) => (what === 1 ? plain : unmasked),
		getExtension: (name: string) => (asked.push(name), unmasked === null ? null : { UNMASKED_RENDERER_WEBGL: 2 })
	} as unknown as WebGL2RenderingContext;
	return { gl, asked };
};
it.each([
	['WebKit WebGL', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', true],
	['WebKit WebGL', 'ANGLE (Mesa, llvmpipe (LLVM 20.1.2, 256 bits), OpenGL 4.5)', true],
	['WebKit WebGL', 'ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)', true],
	['WebKit WebGL', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)', false],
	['WebKit WebGL', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', false],
	['WebKit WebGL', null, false],
	['llvmpipe, or similar', null, true],
	['Mali-G78, or similar', null, false]
])('%s, %s: the processor draws: %s', (plain, unmasked, is) => {
	const { gl, asked } = drawing(plain, unmasked);
	expect(drawnByProcessor(gl)).toBe(is);
	expect(asked).toEqual(plain.startsWith('WebKit') ? ['WEBGL_debug_renderer_info'] : []);
	// The plaza keeps its picture there, and what it asks for says so before a model is fetched.
	const canvas = { getContext: () => gl } as unknown as OffscreenCanvas;
	if (is) expect(() => askToDraw(canvas)).toThrow('no WebGL');
	else expect(() => askToDraw(canvas)).not.toThrow();
});
