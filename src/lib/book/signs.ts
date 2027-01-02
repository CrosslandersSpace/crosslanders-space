import { assetPath, type AssetIndex } from '../contracts/assets.ts';

/** What a sign on a button or beside a fact stands for. Each has a drawing in signs.css. */
export const SIGNS = ['home', 'waystation', 'wilderness', 'small', 'medium', 'large', 'bin', 'undo', 'dye', 'pose', 'skin', 'night', 'share', 'wardrobe', 'pin', 'more', 'filter', 'pictures', 'sets', 'craft', 'recipe', 'turns', 'check', 'edit', 'lacks', 'left', 'right', 'nearer', 'farther', 'close', 'buy'] as const;
export type Sign = (typeof SIGNS)[number];
/** Those that the release has, with where they are. */
export const signPaths = (signs: AssetIndex['signs']): Partial<Record<Sign, string>> => Object.fromEntries(SIGNS.flatMap((s) => (signs[s] ? [[s, assetPath({ file: signs[s], media: 'image/webp' })]] : [])));
