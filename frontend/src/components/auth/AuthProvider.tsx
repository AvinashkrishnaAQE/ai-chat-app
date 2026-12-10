"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/store/useAuthStore";
import { tryRefresh } from "@/lib/api/client";

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const setBootstrapped = useAuthStore((s) => s.setBootstrapped);

  useEffect(() => {
    tryRefresh().finally(() => setBootstrapped());
  }, [setBootstrapped]);

  return <>{children}</>;
}
