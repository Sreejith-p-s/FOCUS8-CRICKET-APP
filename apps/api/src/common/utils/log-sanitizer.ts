const CONNECTION_URI_RE =
  /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|sqlite|file):\/\/[^\s"'`]+/gi;
const FILE_DSN_RE = /\bfile:[^\s"'`]+\.db[^\s"'`]*/gi;
const KV_SECRET_RE =
  /\b(password|passwd|secret|token|authorization|api[-_]?key|otp)\s*[:=]\s*[^\s,;'"`]+/gi;
const PRISMA_INVOCATION_RE = /Invalid\s+`?prisma\.[\s\S]*$/i;
const SQL_FRAGMENT_RE =
  /\b(?:SELECT|INSERT\s+INTO|UPDATE\s+\S+\s+SET|DELETE\s+FROM)\b[\s\S]*/gi;

export function sanitizeLogDetail(input: unknown): string {
  const raw =
    input instanceof Error
      ? `${input.name}: ${input.message}`
      : typeof input === "string"
        ? input
        : "Unexpected error";

  const sanitized = raw
    .replace(PRISMA_INVOCATION_RE, "Database operation failed")
    .replace(CONNECTION_URI_RE, "[REDACTED_CONNECTION_URI]")
    .replace(FILE_DSN_RE, "[REDACTED_FILE_PATH]")
    .replace(KV_SECRET_RE, "$1=[REDACTED]")
    .replace(SQL_FRAGMENT_RE, "[REDACTED_SQL]")
    .replace(/\s+/g, " ")
    .trim();

  return sanitized.slice(0, 180) || "Unexpected error";
}
