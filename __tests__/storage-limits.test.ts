import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// Storage enforces its own copy of the app's file limits. If they drift apart,
// uploads the app accepts would fail, or Storage would accept too much.
const migration = fs.readFileSync(
  'supabase/migrations/20261230070000_limit_stored_files.sql',
  'utf8'
);
const types = (text: string) => (text.match(/'[a-z]+\/[a-z]+'/g) ?? []).sort();

describe.each([
  ['receipts-private', 'app/api/receipts/route.ts'],
  ['receipts-private', 'app/api/receipts/[receiptId]/route.ts'],
  ['avatars', 'app/api/account/avatar/route.ts'],
  ['avatars', 'app/api/admin/team-members/avatar/route.ts'],
])('storage limits for %s', (bucket, file) => {
  const rule = migration
    .split('update storage.buckets')
    .find((part) => part.includes(`'${bucket}'`))!;
  const route = fs.readFileSync(file, 'utf8');

  it(`match ${file}`, () => {
    const [, megabytes] = route.match(/MAX_FILE_SIZE_BYTES = (\d+) \* 1024 \* 1024/)!;
    expect(rule).toContain(`file_size_limit = ${Number(megabytes) * 1024 * 1024}`);
    expect(types(rule.match(/allowed_mime_types = .*/)![0])).toEqual(
      types(route.match(/ALLOWED_MIME_TYPES = .*/)![0])
    );
  });
});
