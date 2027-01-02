/**
 * What the website may know about landmarks, tournaments, tutorials and announcements. Each record is
 * a definition in the game files: not a tournament that is held, and not a message somebody was shown.
 * The rules of `web.ts` hold here too: no string but IDs and words of a closed list.
 */
import type { Activity, LandmarkFacts, StatedPeriod } from './recorded.ts';
import type { SeenInGame } from './seen.ts';
import type { StandingThere, Stands } from './stands.ts';
import type { Claim, ClaimState } from './systems.ts';
import type { Slot, Target, TextField } from './web.ts';

/** `not_read`: the game files may say something, and nobody has read it. Never the same as "none". */
export type WebLandmark = {
	type: 'landmark';
	id: string;
	nameState: ClaimState;
	location: 'not_read';
	discovery: 'not_read';
	facilities: 'not_read';
} & LandmarkFacts & Stands & StandingThere & SeenInGame;

/** What a number of a place counts is inferred. `top_percent`: the best so many percent. */
export const PLACE_KINDS = ['rank', 'top_percent'] as const;
export type Place = {
	placeKind: (typeof PLACE_KINDS)[number];
	number: number;
	/** Quantities are the raw numbers of the entries. null: the list of rewards was not found. */
	rewards: Slot[] | null;
};
/** What tells tournaments with the same title apart. An empty list: nothing in the export does. */
export const DIFFERENCES = ['description', 'entry', 'rewards'] as const;
/** Which of two things handed in counts as the better one. */
export const BETTER = ['lower', 'higher'] as const;
/**
 * What the game client checks before it offers a thing to hand in: that it was obtained after the start, which is
 * so many seconds before the end, and that it is better than what the player has handed in already. Not a rule of
 * the server, and nothing about who wins.
 */
export type EntryChecks = { lengthSeconds: number; better: (typeof BETTER)[number] };
export type SameTitle = { target: Target; differsIn: (typeof DIFFERENCES)[number][] };
export type WebTournament = {
	type: 'tournament';
	id: string;
	nameState: ClaimState;
	/** Whether the game files name a description. The text itself is in the text rows. */
	described: boolean;
	/** A condition on what is handed in, not on the player. */
	entry: Claim<Slot>;
	/** null: nobody has read any, which does not mean that there is none. Absent: the export has no such field. */
	entryChecks?: EntryChecks | null;
	statedPeriods?: StatedPeriod[];
	rewards: Claim<Place[]>;
	sameTitle: SameTitle[];
	schedule: 'not_read';
	limits: 'not_read';
	playerRequirements: 'not_read';
	/** null: the export says nothing about it here. Absent: it has no such field. */
	activity?: Activity | null;
} & SeenInGame;

/** `tests_read`: what the client tests, not when somebody sees the text. `tests_partly_read`: open as a whole. */
export const CONDITIONS_READ = ['given_not_understood', 'tests_read', 'tests_partly_read'] as const;
/** For which device a text is meant, as inferred from the name of its key. */
export const INPUTS = ['default', 'gamepad', 'keyboard', 'touch'] as const;
export type Input = (typeof INPUTS)[number];
export const messageField = (input: Input) => `message_${input}` as const satisfies TextField;
/** `position` counts the messages of all steps and names the part of the text rows. `step` is from 0. */
export type TutorialMessage = { position: number; inputs: Input[] };
export type WebTutorial = {
	type: 'tutorial';
	id: string;
	/** Which text describes and which one is a hint cannot be told apart. */
	texts: Claim<{ step: number; messages: TutorialMessage[] }[]>;
	hint: Claim<never>;
	/** That there are conditions and how far the tests of the game client were read, never what they are. */
	conditions: Claim<(typeof CONDITIONS_READ)[number]>;
	inputKinds: 'inferred_from_key_names';
	playerGroup: 'not_given';
	/** Which function of the game it explains. Absent: the export has no such field. */
	feature?: 'not_given';
	/** As of a tournament. */
	activity?: Activity | null;
};

/** A text in the client. Nothing says whether, where or when it is or was shown. */
export type WebAnnouncement = {
	type: 'announcement';
	id: string;
	/** Which texts the game files name. */
	text: Claim<{ title: boolean; description: boolean; button: boolean }>;
	origin: 'client_definition';
	/** `not_read`: a number is there that nobody has interpreted. It need not be a region or a period. */
	region: 'not_given' | 'not_read';
	period: 'not_given' | 'not_read';
	currentlyShown: 'not_given';
	/** What it says about an event. null: the export does not count it as one. Absent: it has no such field. */
	activity?: Activity | null;
	/** `true`: settings of an activity are likely its own, going by their names. */
	scenario?: Claim<true> | null;
};

export type GuidanceEntity = WebLandmark | WebTournament | WebTutorial | WebAnnouncement;
export const GUIDANCE_TYPES = ['landmark', 'tournament', 'tutorial', 'announcement'] as const satisfies readonly GuidanceEntity['type'][];
export type GuidanceType = (typeof GUIDANCE_TYPES)[number];
export const isGuidance = <E extends { type: string }>(e: E): e is Extract<E, { type: GuidanceType }> =>
	(GUIDANCE_TYPES as readonly string[]).includes(e.type);

/** Words of these records that stand for a state and nothing else. */
export const GUIDANCE_STATES = ['not_read', 'given_not_understood', 'inferred_from_key_names', 'client_definition'] as const;
