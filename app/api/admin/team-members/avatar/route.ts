import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
import { resolveUserRole } from '@/lib/supabase/roles';
import { createServiceRoleClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/types';

const AVATARS_BUCKET = 'avatars';
const ALLOWED_MIME_TYPES = new Set<string>(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

const EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

const MEMBER_ID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function createAuthedClient(request: NextRequest, response: NextResponse) {
  return createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });
}

// POST /api/admin/team-members/avatar
// Uploads a team member avatar to Supabase Storage and returns the public URL.
// Owner only. Accepts multipart/form-data with field "avatar".
// Optional field "memberId" names the file by member ID (stable, cache-busting on re-upload).
// Without memberId a timestamp-keyed temp path is used (for new members before create).
export async function POST(request: NextRequest) {
  const response = NextResponse.next();
  const supabase = createAuthedClient(request, response);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: 'Unauthorized', message: 'Authentication required.' },
      { status: 401 }
    );
  }

  const role = await resolveUserRole(supabase, user);
  if (role !== 'owner') {
    return NextResponse.json(
      { error: 'Forbidden', message: 'Owner access required.' },
      { status: 403 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'Bad Request', message: 'Invalid form data.' },
      { status: 400 }
    );
  }

  const file = formData.get('avatar');
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: 'Bad Request', message: 'No avatar file provided.' },
      { status: 400 }
    );
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: 'Validation Error', message: 'Invalid file type. Allowed: JPEG, PNG, GIF, WEBP.' },
      { status: 422 }
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: 'Validation Error', message: 'File too large. Maximum size is 2 MB.' },
      { status: 422 }
    );
  }

  const ext = EXT_MAP[file.type] ?? 'jpg';
  const memberId = formData.get('memberId');
  // The id becomes part of the file path, so something like "../" in it could
  // reach files in another folder.
  if (memberId && !(typeof memberId === 'string' && MEMBER_ID_PATTERN.test(memberId))) {
    return NextResponse.json(
      { error: 'Bad Request', message: 'Invalid memberId.' },
      { status: 400 }
    );
  }
  const fileKey = memberId
    ? `team-members/${memberId}.${ext}`
    : `team-members/tmp-${Date.now()}.${ext}`;

  const fileBuffer = await file.arrayBuffer();
  // Use service role client for storage upload — bypasses RLS since
  // the owner role check is already done above at the API layer.
  const serviceClient = createServiceRoleClient();
  const { error: uploadError } = await serviceClient.storage
    .from(AVATARS_BUCKET)
    .upload(fileKey, fileBuffer, { contentType: file.type, upsert: true });

  if (uploadError) {
    return NextResponse.json(
      { error: 'Storage Error', message: uploadError.message },
      { status: 500 }
    );
  }

  const {
    data: { publicUrl },
  } = serviceClient.storage.from(AVATARS_BUCKET).getPublicUrl(fileKey);

  const avatarUrl = `${publicUrl}?t=${Date.now()}`;

  return NextResponse.json({ avatarUrl }, { status: 201 });
}
