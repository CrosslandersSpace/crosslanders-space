/**
 * What a tree or a potted plant likes to have around it. The game files say it by tags, with points, and how high its
 * Happiness can go. How near a thing has to stand and whether two of a kind count twice is not known, so no page may say it.
 */
import type { Tags, Target } from './web.ts';

/** `tags`: what a thing must be. `examples`: a few of those that are, spread over all of them. */
export type PlantLike = { tags: Tags; examples: Target[]; /** It takes from the Happiness. */ disliked?: true };
/** Absent: the export says nothing about it. */
export type PlantLikes = {
	plant?: { /** null: not said, or not the same in all settings of it. */ highest: number | null; likes: PlantLike[] };
	/** The plants that like this thing. `total`: how many they are, with those that are no example. */
	likedBy?: { total: number; examples: Target[] };
};
