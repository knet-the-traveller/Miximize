import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

const authMiddleware = auth.middleware({ loginUrl: "/auth/sign-in" });

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Protected customer routes
  const isCustomerRoute =
    pathname.startsWith("/quotations") ||
    pathname.startsWith("/orders") ||
    pathname.startsWith("/account");

  // Protected admin routes
  const isAdminRoute = pathname.startsWith("/admin");

  if (isCustomerRoute || isAdminRoute) {
    const res = await authMiddleware(request);
    // If auth middleware redirected to loginUrl, return that redirect response
    if (res.status === 307 || res.status === 302) {
      return res;
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/quotations/:path*",
    "/orders/:path*",
    "/account/:path*",
    "/admin/:path*",
  ],
};
