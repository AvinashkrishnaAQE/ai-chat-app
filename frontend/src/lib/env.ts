/** Validate a required URL environment variable and strip any trailing slashes. */
export function requireEnvUrl(name: string, value: string | undefined): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return trimmed.replace(/\/+$/, "");
}
