import { giveFile } from '../../../../lib/server/assets/source.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params, request, locals }) => giveFile(locals.assets, params, request);
