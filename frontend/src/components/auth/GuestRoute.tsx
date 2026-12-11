"use client";

import { RouteGuard } from "./RouteGuard";

/**
 * Restricts wrapped public/auth routes to unauthenticated users,
 * redirecting signed-in users to `/chat`.
 */
export default function GuestRoute({
  children,
  showLoader = true,
}: {
  children: React.ReactNode;
  showLoader?: boolean;
}) {
  return (
    <RouteGuard mode="guest" redirectTo="/chat" showLoader={showLoader}>
      {children}
    </RouteGuard>
  );
}
