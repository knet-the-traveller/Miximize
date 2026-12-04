import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

const authMiddleware = auth.middleware({ loginUrl: "/admin/login" });

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Protected admin routes
  const isAdminRoute = pathname.startsWith("/admin");

  // Customers can view a submitted request without being sent to the admin
  // login. Customer-specific access can be added once Neon Auth is configured.
  if (isAdminRoute) {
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
    "/admin/:path*",
  ],
};
