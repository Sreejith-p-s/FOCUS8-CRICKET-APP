"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { apiFetch, authOptions } from "../lib/api";

export function EntityForm({
  endpoint,
  fields,
  submitLabel,
  onSuccess,
}: {
  endpoint: string;
  fields: Array<{ name: string; label: string; type?: string }>;
  submitLabel: string;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const raw = Object.fromEntries(new FormData(form));
    const data: Record<string, FormDataEntryValue> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (typeof value === "string" && value.trim() === "") continue;
      data[key] = typeof value === "string" ? value.trim() : value;
    }

    setSaving(true);
    setMessage(null);
    try {
      await apiFetch(endpoint, {
        method: "POST",
        ...authOptions(),
        body: JSON.stringify(data),
      });
      form.reset();
      setMessage("Saved");
      onSuccess?.();
      router.refresh();
    } catch (err: unknown) {
      const errObj = err as { message?: string | string[] };
      const detail = Array.isArray(errObj?.message)
        ? errObj.message.join(", ")
        : errObj?.message;
      setMessage(detail ? `Save failed: ${detail}` : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="panel stack" onSubmit={(e) => void submit(e)}>
      <div className="form-grid">
        {fields.map((field) => (
          <label className="field" key={field.name}>
            <span>{field.label}</span>
            <input
              name={field.name}
              type={field.type ?? "text"}
              required={field.name === "name"}
            />
          </label>
        ))}
      </div>
      {message ? (
        <p className="muted" role="status">
          {message}
        </p>
      ) : null}
      <button className="button primary" disabled={saving} type="submit">
        <Plus size={18} aria-hidden />
        {saving ? "Saving..." : submitLabel}
      </button>
    </form>
  );
}
