"use client";

import { useState } from "react";
import Sidebar from "@/components/sidebar/Sidebar";
import { SidebarDrawerContext } from "@/components/sidebar/SidebarContext";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { useThemeStore } from "@/store/useThemeStore";
import { useIsMounted } from "@/components/ui/syntra-primitives";

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const mounted = useIsMounted();
  const storeMode = useThemeStore((s) => s.mode);
  const mode = mounted ? storeMode : "dark";

  return (
    <ProtectedRoute>
      <SidebarDrawerContext.Provider value={{ open: () => setMobileOpen(true) }}>
        <div
          data-theme={mode}
          className="chat-surface flex h-dvh w-full overflow-hidden bg-background font-sans text-foreground"
        >
          <Sidebar
            mobileOpen={mobileOpen}
            onCloseMobile={() => setMobileOpen(false)}
          />
          {children}
        </div>
      </SidebarDrawerContext.Provider>
    </ProtectedRoute>
  );
}
