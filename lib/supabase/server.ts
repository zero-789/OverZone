import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";

// Server components and route handlers: reads the session from the request cookies
export async function supabaseServer() {
  const jar = await cookies(), secure = !!(await headers()).get("x-forwarded-proto")?.startsWith("https");
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: { secure },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          /* called from a server component: the proxy refreshes cookies instead */
        }
      },
    },
  });
}
