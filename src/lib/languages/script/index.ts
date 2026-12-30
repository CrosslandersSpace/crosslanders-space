import type { BoardMessages } from '../../messages-boards.ts';
import type { FashionMessages } from '../../messages-fashion.ts';
import type { RecordMessages } from '../../messages-records.ts';

/**
 * The words that the script of the records, the boards and the outfits says itself. All of them in each language: the script has
 * no English beside them to fall back on, because a reader loads the words of one language only (src/client/words).
 */
export type ScriptWords = { records: RecordMessages; boards: BoardMessages; fashion: FashionMessages };
