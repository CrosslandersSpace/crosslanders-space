import {
	ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, LinearMipmapNearestFilter, type MagnificationTextureFilter, type MinificationTextureFilter, MirroredRepeatWrapping, NearestFilter, NearestMipmapLinearFilter,
	NearestMipmapNearestFilter, RepeatWrapping, Texture
} from 'three';
import type { GLTFLoaderPlugin, GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';

const FILTERS: Record<number, MinificationTextureFilter> = { 9728: NearestFilter, 9729: LinearFilter, 9984: NearestMipmapNearestFilter, 9985: LinearMipmapNearestFilter, 9986: NearestMipmapLinearFilter, 9987: LinearMipmapLinearFilter };
const WRAPS = { 33071: ClampToEdgeWrapping, 33648: MirroredRepeatWrapping, 10497: RepeatWrapping };
type Json = {
	textures: { source?: number; sampler?: number; extensions?: { EXT_texture_webp?: { source: number } } }[];
	images: { bufferView: number; mimeType: string }[];
	samplers?: { magFilter?: number; minFilter?: number; wrapS?: keyof typeof WRAPS; wrapT?: keyof typeof WRAPS }[];
};

/**
 * Reads the pictures of a model where they lie. The loader itself makes an address for each and asks for it, and a
 * thread may only ask the site itself. In the place of the loader's own reader of WebP pictures, whose name it needs.
 */
export const texturesFromHere = (parser: GLTFParser): GLTFLoaderPlugin => ({
	name: 'EXT_texture_webp',
	async loadTexture(index: number): Promise<Texture> {
		const { textures, images, samplers } = parser.json as Json;
		const { source, sampler, extensions } = textures[index]!;
		const { bufferView, mimeType } = images[extensions?.EXT_texture_webp?.source ?? source!]!;
		const bytes = (await parser.getDependency('bufferView', bufferView)) as ArrayBuffer;
		const texture = new Texture(await createImageBitmap(new Blob([bytes], { type: mimeType }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
		const { magFilter = 9729, minFilter = 9987, wrapS = 10497, wrapT = 10497 } = samplers?.[sampler ?? -1] ?? {};
		Object.assign(texture, { flipY: false, magFilter: FILTERS[magFilter] as MagnificationTextureFilter, minFilter: FILTERS[minFilter], wrapS: WRAPS[wrapS], wrapT: WRAPS[wrapT], needsUpdate: true });
		parser.associations.set(texture, { textures: index });
		return texture;
	}
});
