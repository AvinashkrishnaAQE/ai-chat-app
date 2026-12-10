"use client";

import { Box } from "@mui/material";
import Sidebar from "@/components/sidebar/Sidebar";
import ProtectedRoute from "@/components/auth/ProtectedRoute";

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <Box sx={{ display: "flex" }}>
        <Sidebar />
        {children}
      </Box>
    </ProtectedRoute>
  );
}
