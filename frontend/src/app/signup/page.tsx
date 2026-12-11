"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Mail, User } from "lucide-react";
import { registerRequest } from "@/lib/api/auth";
import { useAuthStore } from "@/store/useAuthStore";
import {
  AuthField,
  AuthInlineLink,
  AuthPasswordField,
  AuthShell,
  AuthSubmitButton,
} from "@/components/auth/AuthShell";

export default function SignupPage() {
  const [fullName, setFullName] = useState("");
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
      const data = await registerRequest(
        email.trim(),
        password,
        fullName.trim() || undefined,
      );
      setAuth(data.user, data.access_token);
      router.replace("/chat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create account.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Get started"
      heading={
        <>
          Create your <span className="text-(color:--color-n3-accent)">account.</span>
        </>
      }
      subtitle="Start conversations, save history, and run AI workflows."
      navAction={{ href: "/login", label: "Log in" }}
      error={error}
      footer={
        <>
          Already have an account? <AuthInlineLink href="/login">Log in</AuthInlineLink>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="mt-7 space-y-4">
        <AuthField
          id="signup-full-name"
          label="Full name"
          labelSuffix="(optional)"
          icon={User}
          type="text"
          autoComplete="name"
          maxLength={255}
          value={fullName}
          onChange={setFullName}
          placeholder="Your full name"
        />

        <AuthField
          id="signup-email"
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
          id="signup-password"
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          value={password}
          onChange={setPassword}
          placeholder="Create a password"
          helperText="At least 8 characters"
        />

        <AuthSubmitButton
          loading={loading}
          idleLabel="Sign up"
          loadingLabel="Creating account..."
        />
      </form>
    </AuthShell>
  );
}
