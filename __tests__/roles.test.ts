import { describe, it, expect, vi } from 'vitest';
import { resolveUserRole, isAdminOrOwner } from '@/lib/supabase/roles';
import type { AppRole } from '@/lib/supabase/types';

// Helper to create a JWT token with a given user_role claim
function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.fake-signature`;
}

function mockSupabase({
  sessionRole,
  profileRole,
  profileError,
}: {
  sessionRole?: string | null;
  profileRole?: string | null;
  profileError?: boolean;
}) {
  const accessToken = sessionRole ? makeJwt({ user_role: sessionRole }) : null;

  return {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: {
          session: accessToken ? { access_token: accessToken } : null,
        },
        error: null,
      }),
    },
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi
            .fn()
            .mockResolvedValue(
              profileError
                ? { data: null, error: { message: 'DB error' } }
                : { data: profileRole ? { role: profileRole } : null, error: null }
            ),
        }),
      }),
    }),
  };
}

function mockUser(appMetadataRole?: string) {
  return {
    id: 'test-user-id',
    app_metadata: appMetadataRole ? { role: appMetadataRole } : {},
  };
}

describe('isAdminOrOwner', () => {
  it('returns true for admin', () => {
    expect(isAdminOrOwner('admin')).toBe(true);
  });

  it('returns true for owner', () => {
    expect(isAdminOrOwner('owner')).toBe(true);
  });

  it('returns false for user', () => {
    expect(isAdminOrOwner('user')).toBe(false);
  });
});

describe('resolveUserRole', () => {
  it('returns JWT claim role when present and valid', async () => {
    const supabase = mockSupabase({ sessionRole: 'admin' });
    const role = await resolveUserRole(supabase as never, mockUser());
    expect(role).toBe('admin');
  });

  it('returns owner from JWT claim', async () => {
    const supabase = mockSupabase({ sessionRole: 'owner' });
    const role = await resolveUserRole(supabase as never, mockUser());
    expect(role).toBe('owner');
  });

  it('falls back to app_metadata when JWT has no role', async () => {
    const supabase = mockSupabase({ sessionRole: null, profileRole: null });
    const role = await resolveUserRole(supabase as never, mockUser('admin'));
    expect(role).toBe('admin');
  });

  it('falls back to profiles table when JWT and metadata have no role', async () => {
    const supabase = mockSupabase({ sessionRole: null, profileRole: 'admin' });
    const role = await resolveUserRole(supabase as never, mockUser());
    expect(role).toBe('admin');
  });

  it('returns user as default when all sources are empty', async () => {
    const supabase = mockSupabase({ sessionRole: null, profileRole: null });
    const role = await resolveUserRole(supabase as never, mockUser());
    expect(role).toBe('user');
  });

  it('returns user when profiles query fails', async () => {
    const supabase = mockSupabase({ sessionRole: null, profileError: true });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const role = await resolveUserRole(supabase as never, mockUser());
    expect(role).toBe('user');
    consoleSpy.mockRestore();
  });

  it('ignores invalid JWT role value', async () => {
    const supabase = mockSupabase({ sessionRole: 'superadmin', profileRole: 'admin' });
    const role = await resolveUserRole(supabase as never, mockUser());
    expect(role).toBe('admin');
  });

  it('ignores invalid app_metadata role value', async () => {
    const supabase = mockSupabase({ sessionRole: null, profileRole: 'user' });
    const role = await resolveUserRole(supabase as never, mockUser('invalid-role'));
    expect(role).toBe('user');
  });
});
