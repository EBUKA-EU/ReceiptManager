const supabaseUrlEnv = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKeyEnv = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrlEnv) {
  throw new Error('Missing required environment variable: NEXT_PUBLIC_SUPABASE_URL');
}

if (!supabaseAnonKeyEnv) {
  throw new Error('Missing required environment variable: NEXT_PUBLIC_SUPABASE_ANON_KEY');
}

export const supabaseUrl = supabaseUrlEnv;
export const supabaseAnonKey = supabaseAnonKeyEnv;
export const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
