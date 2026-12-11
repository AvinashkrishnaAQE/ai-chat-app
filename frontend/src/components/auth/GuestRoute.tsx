"use client";

import { RouteGuard } from "./RouteGuard";

/**
 * Restricts wrapped public/auth routes to unauthenticated users,
 * redirecting signed-in users to `/chat`.
 */
export default function GuestRoute({ children }: { children: React.ReactNode }) {
  return (
    <RouteGuard mode="guest" redirectTo="/chat">
      {children}
    </RouteGuard>
  );
}
