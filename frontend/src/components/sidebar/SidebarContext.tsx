"use client";

import { createContext, useContext } from "react";

interface SidebarDrawerContextValue {
  open: () => void;
}

export const SidebarDrawerContext = createContext<SidebarDrawerContextValue>({
  open: () => {},
});

export function useSidebarDrawer() {
  return useContext(SidebarDrawerContext);
}
