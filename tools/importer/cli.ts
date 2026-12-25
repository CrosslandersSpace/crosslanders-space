/**
 * Checks a product export and prints a report. Reads only; writes no records anywhere.
 *   npm run import:check -- <package directory> [--manifest-sha256 <approved hash>]
 * Exit code: 0 accepted, 1 rejected, 2 held, 64 wrong use.
 */
import { parseArgs } from 'node:util';
import { importPackage } from './import.ts';

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: { 'manifest-sha256': { type: 'string' } }
});
const [directory, ...rest] = positionals;
if (!directory || rest.length > 0) {
	console.error('Usage: npm run import:check -- <package directory> [--manifest-sha256 <hash>]');
	process.exitCode = 64;
} else {
	const expected = values['manifest-sha256'];
	const { report } = await importPackage(directory, expected ? { expectedManifestSha256: expected } : {});
	console.log(JSON.stringify(report, null, 2));
	process.exitCode = { accepted: 0, rejected: 1, held: 2 }[report.status];
}
