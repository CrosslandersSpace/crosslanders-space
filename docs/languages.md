# Words of the interface in other languages

The site has English and Japanese words of its own, and translations of the interface in the other eleven languages of the game.

**Nobody who speaks these languages has read them yet:** German, Spanish (Latin America), Spanish (Spain), French, Italian, Korean, Polish, Portuguese (Brazil), Turkish, Simplified Chinese, Traditional Chinese. They were written by an AI. Strike a language from this sentence when somebody who speaks it has read it, and note the date and the version here.

## Where they are

- `src/lib/languages/<language>.ts`: the interface and the plaza. One file for each language.
- `src/lib/languages/script/<language>.ts`: what the script of the records, the boards and the outfits says itself. All of it in each language: a reader loads only the words of the page's language (`src/client/words/`), so there is no English to fall back on.
- `src/lib/languages/index.ts`: puts them together. `OPEN` names what may still be English.
- `src/lib/languages/game-words.ts`: which of the words are the game's own.

A word that is not translated is English there, word by word, and the page says of each that it is English. The line "Some of this is still in English" is on a page only where such a word is seen.

A new English word that is neither translated nor in `OPEN` is an error of the type check, which names it. `tests/contract/languages.test.ts` counts what is translated and demands that every language has the same words.

## What stays English

- The rights page, "About this site", and the legal lines at the bottom: until somebody who knows the law has read a translation.
- The articles and stories, which are in Japanese and English.
- Long notes inside the folds (parts of `systems`, `guidance`, `seen`, `recorded`, `periods`).

## Words of the game

Where the game has a word, we take that word in that language and never a translation of our own. `game-words.ts` has the list. The words may be inflected. Everything that is not in the list is ours.

- Traditional Chinese was made from Simplified Chinese by converting the characters, then with the game's own words and the usual words of Traditional Chinese. It needs a reader most.
- Spanish (Spain) was made from Spanish (Latin America) in the same way, with the game's words for Spain.
- In Spanish (Spain) the game says "recompensa" for a bounty, and in Polish "nagroda". Both also mean a reward. We keep the game's word.
- The French name of the clothing bear in the game is "Vêtements d'ours", which is odd. We keep it.

## Style

Informal, as in the game. Short words. No word that tells whether a reader or a resident is a man or a woman, as far as the language allows it; the game's data has the exceptions.
