import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const loginUrl = new URL("/login", url.origin);

  if (!code) {
    loginUrl.searchParams.set("error", "確認リンクが無効か期限切れです。");
    return NextResponse.redirect(loginUrl);
  }

  const response = NextResponse.redirect(new URL("/", url.origin));
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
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
    },
  );

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    loginUrl.searchParams.set(
      "error",
      "確認リンクが無効か期限切れです。もう一度確認メールを送信してください。",
    );
    return NextResponse.redirect(loginUrl);
  }

  return response;
}
