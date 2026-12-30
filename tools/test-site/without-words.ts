import ts from 'typescript';

/** A language beside English and Japanese, which the code itself has. */
const LANGUAGE = /\/src\/lib\/languages\/(?:script\/)?(?!en\.ts|ja\.ts)[a-z]{2}(?:-[A-Za-z]+)?\.ts$/;

const isText = (e: ts.Expression): boolean => ts.isStringLiteralLike(e) || (ts.isArrayLiteralExpression(e) && e.elements.every(isText));
/** Takes the plain texts out of what a file of a language exports, and leaves what is made of them: see src/lib/languages/apart.ts. */
export function withoutWords(code: string): string {
	const file = ts.createSourceFile('words.ts', code, ts.ScriptTarget.Latest, true);
	const cuts: [number, number][] = [];
	const visit = (e: ts.Expression): void => {
		if (ts.isSatisfiesExpression(e) || ts.isAsExpression(e) || ts.isParenthesizedExpression(e)) return visit(e.expression);
		// It gives each reason its sentence: without them it gives nothing, and the sentences by reason come from the file.
		if (ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === 'reasonsOf' && e.arguments[0]) return visit(e.arguments[0]);
		if (!ts.isObjectLiteralExpression(e)) return;
		for (const [i, p] of e.properties.entries()) {
			if (!ts.isPropertyAssignment(p)) continue;
			if (isText(p.initializer)) cuts.push([p.getFullStart(), e.properties[i + 1]?.getFullStart() ?? e.properties.end]);
			else visit(p.initializer);
		}
	};
	for (const s of file.statements)
		if (ts.isVariableStatement(s) && s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) for (const d of s.declarationList.declarations) if (d.initializer) visit(d.initializer);
	return cuts.reverse().reduce((all, [from, to]) => all.slice(0, from) + all.slice(to), code);
}

/** For the server of the public test site. The scripts of the pages are built apart and keep their words. */
export const wordsApart = () => ({
	name: 'words-apart',
	enforce: 'pre' as const,
	applyToEnvironment: (environment: { name: string }) => environment.name !== 'client',
	transform: (code: string, id: string) => (LANGUAGE.test(id.replaceAll('\\', '/')) ? { code: withoutWords(code), map: null } : null)
});
