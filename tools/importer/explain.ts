/** What the codes of a report mean for the person who loads a package. */
import type { Issue } from './problems.ts';

/** Every code that holds a package or warns about it. */
export const EXPLAINED: Record<string, string> = {
	candidate_stated_as_confirmed: 'The export calls something confirmed that it only ever inferred. Somebody has to look at what changed.',
	delta_without_base: 'This is a list of changes. Name the package that it is applied to with --onto.',
	delta_without_control: 'Nothing shows yet that the result is what a full export would be. Name a full export of the same state with --control, or load that one instead.',
	empty_dataset: 'The dataset is there and has no records. The site would lose all of them.',
	limit_exceeded: 'Larger than any export so far.',
	not_recorded: 'The export was made without reading this, so nobody knows what is missing. It needs a new export after an update.',
	person_and_spirit: 'The export says of one record that it is a person and that it is a spirit. How the site shows that is not decided.',
	references_disagree: 'An older and a newer field name different things for one fact. Somebody has to find out which is right.',
	stated_words_not_for_readers: 'Somebody noted words of the game that are unfinished or internal. A person has to look at them.',
	unknown_compression: 'The files cannot be read by this importer.',
	unknown_dataset: 'This importer does not know the dataset. Nothing of it was read.',
	unknown_format: 'This is no export that the importer knows.',
	unknown_format_version: 'The files may mean something else in this version.',
	unknown_locale: 'The site has no such language.',
	unknown_mode: 'This is no full export.',
	unknown_text_field: 'A kind of text that no page has a place for.',
	unknown_value: 'A word or a value that this importer does not know, so its meaning would be a guess.',

	conflicting_progression_kind: 'The export names two kinds. The pages say that they do not agree.',
	dataset_not_in_this_schema: 'The export is older than this dataset. The pages for it stay empty.',
	festival_name_differs: 'A festival and its progression have two names. The one of the progression is shown.',
	field_in_no_record: 'No record has this field, so no page says anything about it. Expected only if the export is older than the field.',
	game_version_not_shown: 'It is missing or no version number.',
	gap_without_argument: 'A hint has a gap that the export says nothing about. It is shown as a gap.',
	holder_is_another_person: 'The settings for gifts name somebody else for a progression than its own link does. The page shows both, each as what it is.',
	inference_not_shown: 'Something that was seen of another record is about a part that no page can name for this one. It is left out.',
	level_lists_differ: 'A quest and a level do not agree on whether the level lists the quest. Each page shows what its own record states.',
	manifest_not_compared_with_an_approved_hash: 'Give --manifest-sha256 to be sure that this is the approved package.',
	missing_locale: 'No texts in this language. The pages use another one and say so.',
	objective_names_more: 'An objective names more things than one. The page shows the first, or says that the target is not confirmed.',
	progression_does_not_name_character: 'The two do not name each other. Shown as the person states it.',
	relation_not_on_quest_page: 'A relation of two characters says more than the page of the quest does, and the export does not say whether it tells what happens, or the quest is of somebody else. It is left out.',
	dialogue_text_not_readable: 'A line of a dialogue has markup or a gap that the importer cannot read. The line is left out.',
	release_key_missing: 'The package names no release key. Its fingerprint takes that place.',
	schema_newer_than_verified: 'Nobody has compared an export of this schema with the importer yet. Look for what is new in it.',
	source_reports_unresolved_references: 'The builder of the export could not find everything that is named.',
	text_without_published_owner: 'Words about days stand in a text of a record that is not in the package. The page says that it is not published.',
	text_without_record: 'Texts that belong to no record of the package. They are left out.',
	unknown_key: 'A key or button that this site has no word for. The list of the controls leaves it out.',
	unknown_field: 'This importer does not know the field. It is left out, and no page says so.',
	unknown_progression_kind: 'A new kind. The pages say that it is not known.',
	unknown_quest_kind: 'A new kind. The pages say that it is not known.',
	unknown_reason: 'A new reason behind a state. The pages show the state without it.'
};

/** Codes that reject a list of changes. A full export of the new state always goes instead. */
export const REFUSED_DELTA: Record<string, string> = {
	control_is_of_another_state: 'The full export to compare with has another revision, schema, game version or other rules.',
	delta_adds_what_is_there: 'It adds a record that the base has already, so it was made for another base.',
	delta_change_outside_its_revisions: 'It lists a change that is not between its two revisions.',
	delta_change_without_record: 'It lists a change and does not have the record.',
	delta_counts_differ: 'The result has another number of records than the export says, so the base is not the one it was made for.',
	delta_differs_from_full: 'The result is not what the full export of the same state has.',
	delta_gap: 'It begins at a later revision than the base ends. One before it is missing.',
	delta_leaves_records_over: 'It has a language or dataset no more, and does not say so of every record.',
	delta_of_another_base: 'The base is none of the exports that it says it was made for, or it names none.',
	delta_record_without_change: 'It has a record that is not in its list of changes.',
	delta_removes_what_is_not_there: 'It removes a record that the base does not have, so it was made for another base.',
	delta_removes_what_is_referred_to: 'It removes a record that another one still names.',
	delta_removes_what_it_brings: 'It removes a record and has it.',
	delta_repeated: 'The base has these changes already.',
	delta_rules_differ: 'The rules that choose what is in an export are others than those of the base, or not known. Only a full export has everything then.',
	delta_without_base_revision: 'It does not say what it begins with.',
	delta_wrong_base: 'It begins at an earlier revision than the base ends.',
	not_a_delta: 'This is a full export. It needs no --onto.'
};

export const explain = ({ level, code }: Pick<Issue, 'level' | 'code'>): string =>
	EXPLAINED[code] ??
	REFUSED_DELTA[code] ??
	(level === 'rejected' ? 'The package is damaged, incomplete or contradicts itself. It needs a new export.' : 'Not explained yet.');

/** Why something of an accepted package is not on the site. */
export const WITHHELD: Record<string, string> = {
	glossary: 'words of the game without a public ID',
	progressions: 'without an ID',
	dialogues_without_a_text: 'none of their lines can be shown in any language',
	reward_tables_without_a_public_owner: 'nothing that is published has them',
	glossary_has_no_public_id: 'words of the game without a public ID',
	label_not_used: 'names of tags or speakers that no record needs',
	name_of_the_progression_is_used: 'a festival has the name of its progression',
	owner_not_published: 'their record is not in the package',
	unknown_field: 'a kind of text that no page has a place for',
	unfinished: 'marked as unfinished',
	internal_text: 'marked as internal',
	internal_name: 'marked as an internal name',
	key_unfinished_in_english: 'the English original is unfinished',
	key_internal_in_english: 'the English original is internal',
	empty: 'empty',
	marked_unfinished: 'marked as unfinished',
	marked_internal: 'marked as internal',
	looks_like_internal_name: 'look like an internal name',
	damaged_markup: 'damaged',
	unfilled_placeholder: 'have a gap that nobody can fill'
};
