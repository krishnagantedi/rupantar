import { createBrowserClient } from "@supabase/ssr";

// Browser client: safe to use in client components. Keys are public by design;
// row-level security in the database decides what each user can read.
export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}
