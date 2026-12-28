/**
 * What the website may know about shared goals and bounties, controls and settings, signs, and the phrases of the chat.
 * The rules of `web.ts` hold here too: no string but IDs and words of a closed list. The words of the game that are
 * no name, title or description are labels.
 */
import type { StatedPeriod } from './recorded.ts';
import type { Claim, ClaimState } from './systems.ts';
import type { LabelRef, Slot, Target } from './web.ts';

type Unread = 'given_not_understood';

/** What is open about a goal and a bounty alike. `not_marked`: there are numbers, and nothing says which one is the target. */
type Open = { availability: 'not_read'; schedule: 'not_read'; targetQuantity: 'not_marked' };
/** What tells goals with one name apart, as far as anybody could read it. */
export const GOAL_DIFFERENCES = ['numbers'] as const;
export type WebSharedGoal = {
	type: 'shared_goal';
	id: string;
	nameState: ClaimState;
	described: boolean;
	/** What counts for it. `second`: a further condition; how the two combine is said by nothing. */
	contribution: Claim<{ condition: Slot; second: Slot | null; expression: Unread | null; numbers: Unread | null }>;
	/** Quantities are the raw numbers of the entries. */
	rewards: Claim<Slot[]>;
	bounties: Target[];
	sameName: { target: Target; differsIn: (typeof GOAL_DIFFERENCES)[number][] }[];
} & Open;
/**
 * How often it can be redeemed. null: no limit. `second`: there is one more limit, over a time that nobody knows, so its
 * number would say something wrong.
 */
export type RedemptionLimits = { perDay: number | null; second: boolean };
export type WebBounty = {
	type: 'bounty';
	id: string;
	nameState: ClaimState;
	described: boolean;
	/** The shared goal that it asks to help with. */
	goal: Claim<{ goal: Target; numbers: Unread | null; limits?: RedemptionLimits | null }>;
	statedPeriods?: StatedPeriod[];
	rewards: Claim<Slot[]>;
} & Open;

export const DEVICES = ['keyboard', 'mouse', 'gamepad', 'android_button'] as const;
export type Device = (typeof DEVICES)[number];
/** Letters, digits and function keys are called by themselves; the digits of an ID never begin with 0, so it has a word. */
const LETTERS = [...'abcdefghijklmnopqrstuvwxyz'];
export const PLAIN_KEYS = [...LETTERS, 'digit_0', ...[...'123456789'].map((n) => `digit_${n}`), ...Array.from({ length: 12 }, (_, i) => `f${i + 1}`)];
export const NAMED_KEYS = [
	'escape', 'enter', 'space', 'tab', 'backspace', 'caps_lock', 'left_shift', 'right_shift', 'left_ctrl', 'right_ctrl', 'left_alt', 'right_alt',
	'up', 'down', 'left', 'right', 'insert', 'delete', 'home', 'end', 'page_up', 'page_down',
	'equals', 'hyphen', 'comma', 'period', 'slash', 'backslash', 'semicolon', 'apostrophe', 'tilde', 'left_bracket', 'right_bracket',
	'pad_add', 'pad_subtract', 'pad_multiply', 'pad_divide', 'pad_decimal',
	'left_button', 'right_button', 'middle_button', 'side_button_1', 'side_button_2', 'wheel_up', 'wheel_down',
	'left_shoulder', 'right_shoulder', 'left_trigger', 'right_trigger', 'left_stick_press', 'right_stick_press',
	'dpad_up', 'dpad_down', 'dpad_left', 'dpad_right', 'face_top', 'face_bottom', 'face_left', 'face_right', 'special_left', 'special_right',
	'back'
] as const;
export type NamedKey = (typeof NAMED_KEYS)[number];
/** `key`: one of `PLAIN_KEYS` or `NAMED_KEYS`. */
export type ControlKey = { device: Device; key: string };
export type WebControl = {
	type: 'control';
	id: string;
	nameState: ClaimState;
	/** Each once, whatever part of the game they are for: the export names no part. */
	keys: Claim<ControlKey[]>;
	/** Whether the screen for changing keys has it. null: not known. */
	onBindingScreen: boolean | null;
	/** `context`: when it works; `press`: whether a key is pressed, held or turned. */
	context: 'not_named';
	press: 'not_named';
	platform: 'not_given';
};

export type SettingPlace = { category: LabelRef; button: LabelRef | null; position: number; options: LabelRef[]; numbers: Unread | null };
export type WebSetting = {
	type: 'setting';
	id: string;
	/** Where the menu has it. */
	places: Claim<SettingPlace[]>;
	described: boolean;
	/** Which option it has at first. */
	first: 'not_named';
	platform: 'not_given';
};

export type WebSign = { type: 'sign'; id: string; titled: boolean; texts: LabelRef[]; location: 'not_read' };
/** Which of several texts is said, and which emote it belongs to, is open. */
export type WebChatExpression = { type: 'chat_expression'; id: string; texts: LabelRef[]; choice: 'not_named'; emote: 'not_decided' };

export type ListedEntity = WebSharedGoal | WebBounty | WebControl | WebSetting | WebSign | WebChatExpression;
export const LISTED_TYPES = ['shared_goal', 'bounty', 'control', 'setting', 'sign', 'chat_expression'] as const satisfies readonly ListedEntity['type'][];
export type ListedType = (typeof LISTED_TYPES)[number];
export const isListed = <E extends { type: string }>(e: E): e is Extract<E, { type: ListedType }> => (LISTED_TYPES as readonly string[]).includes(e.type);
/** Those with a page of their own. */
export type GoalEntity = WebSharedGoal | WebBounty;
export const isGoal = <E extends { type: string }>(e: E): e is Extract<E, { type: GoalEntity['type'] }> => e.type === 'shared_goal' || e.type === 'bounty';

/** Words of these records that stand for a state and nothing else. */
export const LISTED_STATES = ['not_marked', 'not_named', 'not_decided'] as const;
