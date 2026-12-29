/** The names under which the processor draws in place of a graphics card: Chrome, Mesa, Windows. */
const PROCESSOR = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/**
 * Whether the processor draws, though the browser did not say so. `failIfMajorPerformanceCaveat` alone is not enough: some
 * browsers have no caveat there. The first drawing of a scene then keeps the whole browser waiting, also on the page after it:
 * measured on 2026-12-30, up to 7 s with four processors.
 */
export function drawnByProcessor(gl: WebGL2RenderingContext): boolean {
	// Firefox says it here, and warns of the extension.
	const plain = String(gl.getParameter(gl.RENDERER));
	const info = /^webkit/i.test(plain) ? gl.getExtension('WEBGL_debug_renderer_info') : null;
	return PROCESSOR.test(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : plain);
}
