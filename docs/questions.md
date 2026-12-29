# Questions and answers

How the questions on `/community/questions` work, and what is planned. Players cannot post anything yet: that waits for decisions on accounts, moderation and privacy. Until then nothing on the site looks as if one could: no form, no button, and one sentence that questions from players will come later.

## Now

1. **Two kinds, never mixed.** Answers of this site are articles (`view: 'C01'`, see the README). Words of players will be other records. They are never facts of the game, and nothing on another page is built from them.
2. **What a question is about.** An article can name up to five things of the game in `about`, by their type and the ID that the site has for them; there are no new IDs. `sources` says where the answer comes from, which is not always what it is about, so the editors write `about` themselves.
3. **Addresses.** `?about=quest:12` lists the questions about one thing, of any type that the site knows. A thing that is unknown or withdrawn gives the same ordinary empty list, without its name.
4. **Search.** `?q=` looks in the words of the questions and answers, and finds a question by the name of a thing that it is about, in every language of the game. Names are only looked up when somebody searches.
5. **On the page of a thing.** `QuestionsAbout.svelte` (`about`: the thing, `page`: the context) has a heading and a link. A script brings at most three titles once the reader comes to that part, so the page itself waits for nothing. On a quest the hint of the game comes first.
6. **Whose answer it is** stands above each answer.

## Later, not built

7. A question of a player: title, text, language, `about`, version of the game, date, open or solved. An answer: text, date, version. Only title and text are required; `about` and the version come from the page that the reader was on.
8. Answers of players stand in a group of their own, with a heading, a sign and a colour, and with their date and version. If the game is newer than an answer, that is said.
9. Only who asked can mark one answer as the solution, and can take it back. No votes, no ranking, no chat.
10. While somebody writes, similar questions are shown. If sending fails, the text is kept.
11. One switch of the server, off by default. Without it there is no form, no address that takes a post, and no hint that there is one. The public test site is built without it, and a test checks that.
12. Tables, limits, reports, hiding and withdrawing are tried with invented data first, and with stand-in accounts only in tests.
