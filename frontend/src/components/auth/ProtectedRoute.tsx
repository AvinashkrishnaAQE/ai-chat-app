"use client";

import { RouteGuard } from "./RouteGuard";

/**
 * Restricts wrapped routes to authenticated users, redirecting guests to `/login`.
 */
export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  return (
    <RouteGuard mode="protected" redirectTo="/login">
      {children}
    </RouteGuard>
  );
}
