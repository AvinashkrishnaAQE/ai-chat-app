"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Mail } from "lucide-react";
import { loginRequest } from "@/lib/api/auth";
import { useAuthStore } from "@/store/useAuthStore";
import {
  AuthField,
  AuthInlineLink,
  AuthPasswordField,
  AuthShell,
  AuthSubmitButton,
} from "@/components/auth/AuthShell";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const data = await loginRequest(email, password);
      setAuth(data.user, data.access_token);
      router.replace("/chat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Welcome back"
      heading={
        <>
          Sign in to your <span className="text-(color:--color-n3-accent)">workspace.</span>
        </>
      }
      subtitle="Access your conversations, history, and AI workflows."
      navAction={{ href: "/signup", label: "Sign up" }}
      error={error}
      footer={
        <>
          Don&apos;t have an account? <AuthInlineLink href="/signup">Sign up</AuthInlineLink>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="mt-7 space-y-4">
        <AuthField
          id="login-email"
          label="Email"
          icon={Mail}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={setEmail}
          placeholder="you@company.com"
        />

        <AuthPasswordField
          id="login-password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          placeholder="Enter your password"
        />

        <AuthSubmitButton
          loading={loading}
          idleLabel="Log in"
          loadingLabel="Logging in..."
        />
      </form>
    </AuthShell>
  );
}
