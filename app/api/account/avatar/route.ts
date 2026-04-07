import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { PRESET_AVATAR_URLS } from '@/lib/avatars';
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env';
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

// POST /api/account/avatar — upload a custom profile photo.
export async function POST(request: NextRequest) {
  const response = NextResponse.next();
  const supabase = createAuthedClient(request, response);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const file = formData.get('avatar');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: 'Invalid file type. Allowed types: JPEG, PNG, GIF, WEBP.' },
      { status: 422 }
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json({ error: 'File too large. Maximum size is 2 MB.' }, { status: 422 });
  }

  const ext = EXT_MAP[file.type] ?? 'jpg';
  // Use a stable per-user filename so re-uploads silently overwrite the previous photo.
  const storagePath = `${user.id}/avatar.${ext}`;

  const fileBuffer = await file.arrayBuffer();
  const { error: uploadError } = await supabase.storage
    .from(AVATARS_BUCKET)
    .upload(storagePath, fileBuffer, { contentType: file.type, upsert: true });

  if (uploadError) {
    console.error('[avatar/upload] storage error:', uploadError);
    return NextResponse.json({ error: 'Failed to upload avatar.' }, { status: 500 });
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(AVATARS_BUCKET).getPublicUrl(storagePath);

  // Append a timestamp query parameter to bust browser cache on each re-upload.
  const avatarUrl = `${publicUrl}?t=${Date.now()}`;

  const { error: profileError } = await supabase
    .from('profiles')
    .update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() })
    .eq('id', user.id);

  if (profileError) {
    console.error('[avatar/upload] profile update error:', profileError);
    return NextResponse.json({ error: 'Failed to update profile.' }, { status: 500 });
  }

  return NextResponse.json({ avatarUrl });
}

// PATCH /api/account/avatar — select a preset avatar.
export async function PATCH(request: NextRequest) {
  const response = NextResponse.next();
  const supabase = createAuthedClient(request, response);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { avatarUrl?: unknown };
  try {
    body = (await request.json()) as { avatarUrl?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const { avatarUrl } = body;

  // Validate against the known allowlist — prevents arbitrary URL injection.
  if (typeof avatarUrl !== 'string' || !PRESET_AVATAR_URLS.has(avatarUrl)) {
    return NextResponse.json({ error: 'Invalid preset avatar.' }, { status: 422 });
  }

  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() })
    .eq('id', user.id);

  if (error) {
    return NextResponse.json({ error: 'Failed to update profile.' }, { status: 500 });
  }

  return NextResponse.json({ avatarUrl });
}
