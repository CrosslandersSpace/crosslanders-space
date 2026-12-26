/** Questions about the releases in the store. Reads only. */
import type { Channel, Database } from './store.ts';
import { StoreError } from './store.ts';

export type Release = {
	/** Number of the release in this store. */
	release: string;
	state: 'staging' | 'failed' | 'ready' | 'withdrawn';
	/** To be repeated for every decision. The fingerprint, if the package names no release key. */
	key: string;
	keyIsFingerprint: boolean;
	fingerprint: string;
	gameVersion: string | null;
	projectionVersion: number;
	attempt: number;
	/** Code of a failed load. */
	failure: string | null;
	createdAt: string;
	approvedAt: string | null;
	previewedAt: string | null;
	publishedAt: string | null;
	/** Channels that show it now. */
	channels: Channel[];
};

const time = (column: string) => `to_char(r.${column} at time zone 'UTC', 'YYYY-MM-DD HH24:MI "UTC"')`;

/** Newest first. */
export async function listReleases(db: Database): Promise<Release[]> {
	const { rows } = await db.query<Release>(
		`select r.id::text as release, r.state, coalesce(r.release_key, r.fingerprint) as key,
			r.release_key is null as "keyIsFingerprint", r.fingerprint, r.game_version as "gameVersion",
			r.projection_version as "projectionVersion", r.attempt, r.failure, ${time('created_at')} as "createdAt",
			${time('approved_at')} as "approvedAt", ${time('previewed_at')} as "previewedAt",
			${time('published_at')} as "publishedAt",
			(select coalesce(jsonb_agg(a.channel order by a.channel), '[]') from ops.active_release a where a.release_id = r.id) as channels
		from ops.release r order by r.id desc`
	);
	return rows;
}

export async function findRelease(db: Database, number: string): Promise<Release> {
	const found = (await listReleases(db)).find((r) => r.release === number);
	if (!found) throw new StoreError('unknown_release');
	return found;
}

/** Why the store would refuse to show this release in the channel, or null. */
export function obstacle(release: Release, channel: Channel, rollback: boolean): string | null {
	if (release.state === 'withdrawn') return 'release_withdrawn';
	if (release.state !== 'ready') return 'release_not_ready';
	if (channel === 'public' && !release.approvedAt) return 'release_not_approved';
	if (release.channels.includes(channel)) return 'release_is_active';
	const seen = channel === 'public' ? release.publishedAt : release.previewedAt;
	if (rollback) return seen ? null : 'release_was_never_active';
	return seen ? 'release_was_replaced' : null;
}
