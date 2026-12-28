/** Shared goals, bounties, controls, settings, signs and phrases of the chat: from source records to web records. */
import { PLAIN_KEYS, type ControlKey, type ListedEntity, type NamedKey } from '../../src/lib/contracts/listed.ts';
import type { LabelRef } from '../../src/lib/contracts/web.ts';
import { claimReader, type Resolver } from './claims.ts';
import type { ListedRecords } from './listed-source.ts';
import { periodsOf } from './recorded.ts';
import { Rejected } from './problems.ts';

/** What the program that the game is made with calls the keys, beside letters. */
const DIGITS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const KEYS: Record<string, NamedKey> = {
	Escape: 'escape', Enter: 'enter', SpaceBar: 'space', Tab: 'tab', BackSpace: 'backspace', CapsLock: 'caps_lock',
	LeftShift: 'left_shift', RightShift: 'right_shift', LeftControl: 'left_ctrl', RightControl: 'right_ctrl', LeftAlt: 'left_alt', RightAlt: 'right_alt',
	Up: 'up', Down: 'down', Left: 'left', Right: 'right', Insert: 'insert', Delete: 'delete', Home: 'home', End: 'end', PageUp: 'page_up', PageDown: 'page_down',
	Equals: 'equals', Hyphen: 'hyphen', Comma: 'comma', Period: 'period', Slash: 'slash', Backslash: 'backslash', Semicolon: 'semicolon',
	Apostrophe: 'apostrophe', Tilde: 'tilde', LeftBracket: 'left_bracket', RightBracket: 'right_bracket',
	Add: 'pad_add', Subtract: 'pad_subtract', Multiply: 'pad_multiply', Divide: 'pad_divide', Decimal: 'pad_decimal',
	LeftMouseButton: 'left_button', RightMouseButton: 'right_button', MiddleMouseButton: 'middle_button', ThumbMouseButton: 'side_button_1',
	ThumbMouseButton2: 'side_button_2', MouseScrollUp: 'wheel_up', MouseScrollDown: 'wheel_down',
	Gamepad_LeftShoulder: 'left_shoulder', Gamepad_RightShoulder: 'right_shoulder', Gamepad_LeftTrigger: 'left_trigger', Gamepad_RightTrigger: 'right_trigger',
	Gamepad_LeftThumbstick: 'left_stick_press', Gamepad_RightThumbstick: 'right_stick_press',
	Gamepad_DPad_Up: 'dpad_up', Gamepad_DPad_Down: 'dpad_down', Gamepad_DPad_Left: 'dpad_left', Gamepad_DPad_Right: 'dpad_right',
	Gamepad_FaceButton_Top: 'face_top', Gamepad_FaceButton_Bottom: 'face_bottom', Gamepad_FaceButton_Left: 'face_left', Gamepad_FaceButton_Right: 'face_right',
	Gamepad_Special_Left: 'special_left', Gamepad_Special_Right: 'special_right', Android_Back: 'back'
};
/** null: a key that nobody has a word for yet. */
function keyOf(input: string): string | null {
	const digit = DIGITS.indexOf(input);
	const plain = digit >= 0 ? `digit_${digit}` : /^[A-Z]$|^F\d+$/.test(input) ? input.toLowerCase() : null;
	if (plain !== null) return PLAIN_KEYS.includes(plain) ? plain : null;
	return Object.hasOwn(KEYS, input) ? KEYS[input]! : null;
}

/** `phrase`: a text of the game by its key. `literal`: words that stand in the settings themselves. */
export function projectListed(source: ListedRecords, resolver: Resolver, phrase: (key: string) => LabelRef, literal: (words: string) => LabelRef): ListedEntity[] {
	const { claim, neverConfirmed, given, nameState, slot, entries } = claimReader(resolver);
	const { target, problems } = resolver;

	const rewardsOf = (raw: ListedRecords['bounties'][number]['rewards'], where: string) => {
		neverConfirmed(raw, where);
		return claim(raw, [raw.entries], where, () => entries(given(raw.entries, where), where));
	};
	const goals = source.shared_goals.map((g): ListedEntity => {
		const at = (field: string) => `shared_goals[].${field}`;
		const { contribution: c, states } = g;
		neverConfirmed(c, at('contribution'));
		return {
			type: 'shared_goal',
			id: String(g.id),
			nameState: nameState(g.name, at('name')),
			described: g.description_key !== null,
			contribution: claim(c, [c.condition, c.second_condition, c.expression_state, c.numbers_state], at('contribution'), () => ({
				condition: slot(given(c.condition, at('contribution')), null, at('contribution')),
				second: c.second_condition && slot(c.second_condition, null, at('contribution')),
				expression: c.expression_state,
				numbers: c.numbers_state
			})),
			rewards: rewardsOf(g.rewards, at('rewards')),
			bounties: g.bounties.map((b) => target('resolved', b.bounty_id, at('bounties'), 'bounty')),
			sameName: g.same_name.map((other) => {
				if (other.shared_goal_id === g.id) throw new Rejected('record_names_itself', at('same_name'));
				return { target: target('resolved', other.shared_goal_id, at('same_name'), 'shared_goal'), differsIn: other.differs_in };
			}),
			availability: states.availability,
			schedule: states.schedule,
			targetQuantity: states.target_quantity
		};
	});
	const bounties = source.bounties.map((b): ListedEntity => {
		const at = (field: string) => `bounties[].${field}`;
		const { goal, states } = b;
		neverConfirmed(goal, at('goal'));
		return {
			type: 'bounty',
			id: String(b.id),
			nameState: nameState(b.name, at('name')),
			described: b.description_key !== null,
			goal: claim(goal, [goal.goal, goal.numbers_state, goal.redemption_limits ?? null], at('goal'), () => {
				const limits = goal.redemption_limits;
				if (limits && goal.numbers_state !== null) throw new Rejected('value_contradicts_its_state', at('goal'));
				const { shared_goal_id, reference_state } = given(goal.goal, at('goal'));
				return { goal: target(reference_state, shared_goal_id, at('goal'), 'shared_goal'), numbers: goal.numbers_state, ...(limits !== undefined && { limits: limits && { perDay: limits.per_day, second: limits.overall !== null } }) };
			}),
			rewards: rewardsOf(b.rewards, at('rewards')),
			...periodsOf(b.stated_periods, at('stated_periods'), problems),
			availability: states.availability,
			schedule: states.schedule,
			targetQuantity: states.target_quantity
		};
	});

	const controls = source.controls.map((c): ListedEntity => {
		const where = 'controls[].default_keys';
		const { default_keys: raw, states } = c;
		return {
			type: 'control',
			id: String(c.id),
			nameState: nameState(c.name, 'controls[].name'),
			keys: claim(raw, [raw.contexts, raw.state === 'not_observed' ? null : raw.on_binding_screen], where, () => {
				const keys = given(raw.contexts, where).flatMap((all) => all.keys).flatMap(({ device, input }): ControlKey[] => {
					const key = keyOf(input);
					if (key === null) problems.warn('unknown_key', where);
					return key === null ? [] : [{ device, key }];
				});
				return keys.filter((k, i) => keys.findIndex((o) => o.key === k.key) === i);
			}),
			onBindingScreen: raw.on_binding_screen,
			context: states.context,
			press: states.press,
			platform: states.platform
		};
	});

	const settings = source.settings.map((s): ListedEntity => {
		const where = 'settings[].setting';
		const { setting: raw, states } = s;
		return {
			type: 'setting',
			id: String(s.id),
			described: raw.description_key !== null,
			places: claim(raw, [raw.name_key, raw.description_key, raw.places], where, () =>
				given(raw.places, where).map((p) => ({
					category: phrase(p.category_key),
					button: p.button_key === null ? null : phrase(p.button_key),
					position: p.position,
					options: p.options.map((o): LabelRef => {
						if (o.option_key !== null && o.literal_text !== null) throw new Rejected('entry_names_two_things', where);
						return o.option_key !== null ? phrase(o.option_key) : o.literal_text !== null ? literal(o.literal_text) : { state: 'not_given' };
					}),
					numbers: p.numbers_state
				}))
			),
			first: states.default,
			platform: states.platform
		};
	});
	const signs = source.signs.map(
		(s): ListedEntity => ({ type: 'sign', id: String(s.id), titled: s.title_key !== null, texts: s.texts.map((t) => phrase(t.text_key)), location: s.states.location })
	);
	const expressions = source.chat_expressions.map(
		(e): ListedEntity => ({ type: 'chat_expression', id: String(e.id), texts: e.texts.map((t) => phrase(t.text_key)), choice: e.states.choice_of_text, emote: e.states.emote })
	);
	return [...goals, ...bounties, ...controls, ...settings, ...signs, ...expressions];
}
