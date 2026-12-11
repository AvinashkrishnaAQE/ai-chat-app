"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Box, CircularProgress } from "@mui/material";
import { useAuthStore } from "@/store/useAuthStore";

interface RouteGuardProps {
  children: React.ReactNode;
  mode: "protected" | "guest";
  redirectTo: string;
  showLoader?: boolean;
}

/**
 * Gates routes based on bootstrapped client auth state and redirects when
 * the user's authentication status does not match the route's access mode.
 */
export function RouteGuard({ children, mode, redirectTo, showLoader = true }: RouteGuardProps) {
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
    if (!showLoader) {
      return <>{children}</>;
    }
    return (
      <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh" }}>
        <CircularProgress />
      </Box>
    );
  }

  return <>{children}</>;
}
