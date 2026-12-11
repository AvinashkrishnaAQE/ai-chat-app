"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Box, CircularProgress } from "@mui/material";
import { useAuthStore } from "@/store/useAuthStore";

interface RouteGuardProps {
  children: React.ReactNode;
  mode: "protected" | "guest";
  redirectTo: string;
}

/**
 * Gates routes based on bootstrapped client auth state and redirects when
 * the user's authentication status does not match the route's access mode.
 */
export function RouteGuard({ children, mode, redirectTo }: RouteGuardProps) {
  const user = useAuthStore((s) => s.user);
  const isBootstrapped = useAuthStore((s) => s.isBootstrapped);
  const router = useRouter();

  const isAllowed = mode === "protected" ? Boolean(user) : !user;

  useEffect(() => {
    if (isBootstrapped && !isAllowed) {
      router.replace(redirectTo);
    }
  }, [isBootstrapped, isAllowed, redirectTo, router]);

  if (!isBootstrapped || !isAllowed) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh" }}>
        <CircularProgress />
      </Box>
    );
  }

  return <>{children}</>;
}
