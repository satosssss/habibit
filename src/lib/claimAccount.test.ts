import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from './db';
import { claimAccountEmail, clearAll, getProfile, saveProfile } from './repo';

/** Optional sign-in spec O4: an anonymous profile is claimed once, by the first account that signs in. */
beforeEach(async () => {
  await clearAll();
  vi.restoreAllMocks();
});

describe('claimAccountEmail', () => {
  it('records the email on a profile that has none, without touching updatedAt or the answers', async () => {
    await saveProfile({ identity: { displayName: 'Ada' }, accountEmail: null }, 1_000);
    const before = (await getProfile())!;
    vi.spyOn(Date, 'now').mockReturnValue(5_000_000);
    expect(await claimAccountEmail('ada@example.com')).toBe(true);
    const after = (await getProfile())!;
    expect(after.accountEmail).toBe('ada@example.com');
    expect(after.updatedAt).toBe(before.updatedAt);
    expect(after.recommendations).toEqual(before.recommendations);
    expect(after.identity).toEqual(before.identity);
    expect(after.modifiedAt).toBe(5_000_000);        // it IS a change for sync purposes
  });

  it('never overwrites an email that is already recorded', async () => {
    await saveProfile({ accountEmail: 'first@example.com' }, 1_000);
    expect(await claimAccountEmail('second@example.com')).toBe(false);
    expect((await getProfile())?.accountEmail).toBe('first@example.com');
  });

  it('does nothing, and creates nothing, when there is no profile yet', async () => {
    expect(await claimAccountEmail('ada@example.com')).toBe(false);
    expect(await db.profile.count()).toBe(0);
  });

  it('ignores an empty or blank email', async () => {
    await saveProfile({ accountEmail: null }, 1_000);
    expect(await claimAccountEmail('')).toBe(false);
    expect(await claimAccountEmail('   ')).toBe(false);
    expect((await getProfile())?.accountEmail).toBeNull();
  });

  it('is idempotent for the same email', async () => {
    await saveProfile({ accountEmail: null }, 1_000);
    expect(await claimAccountEmail('ada@example.com')).toBe(true);
    expect(await claimAccountEmail('ada@example.com')).toBe(false);
  });
});
