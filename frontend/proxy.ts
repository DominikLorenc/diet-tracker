import { NextRequest, NextResponse } from "next/server";
import { safeNextPath } from "./utils/safeRedirect";

const PROTECTED_PREFIXES = ["/dashboard", "/oauth"];

export async function proxy(request: NextRequest) {
  const token = request.cookies.get("token");
  const { pathname, search } = request.nextUrl;

  if (
    !token &&
    PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    const loginUrl = new URL("/login", request.url);
    // The OAuth consent page must survive the login detour, or the connection request is lost.
    if (pathname.startsWith("/oauth")) {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }

  if (token && pathname === "/login") {
    const next = safeNextPath(request.nextUrl.searchParams.get("next"));
    return NextResponse.redirect(new URL(next, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/oauth/:path*", "/login"],
};
