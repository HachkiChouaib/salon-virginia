"use client";

import { useState, type FormEvent } from "react";
import { LiquidButton } from "@/components/ui/LiquidButton";
import { salon } from "@/data/salon";
import type { Dictionary } from "@/i18n";
import { sendContact, type ContactFields } from "@/lib/contact";

type Status = "idle" | "sending" | "success" | "error";

export function ContactForm({ t }: { t: Dictionary["contact"]["form"] }) {
  const [status, setStatus] = useState<Status>("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form)) as ContactFields;
    setStatus("sending");
    try {
      await sendContact(fields);
      form.reset();
      setStatus("success");
    } catch {
      setStatus("error");
    }
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={status === "sending"} className="grid gap-4">
        <label className="grid gap-1.5 text-sm font-medium">
          {t.name}
          <input className="field" name="name" autoComplete="name" required />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          {t.phone}
          <input
            className="field rtl:text-right"
            dir="ltr"
            name="phone"
            type="tel"
            autoComplete="tel"
            required
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          {t.email}
          <input
            className="field placeholder:text-muted rtl:text-right"
            dir="ltr"
            name="email"
            type="email"
            autoComplete="email"
            placeholder={t.emailExample}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          {t.message}
          <textarea className="field resize-none" name="message" rows={5} required />
        </label>
        <LiquidButton type="submit" className="mt-1 w-full">
          <span>{status === "sending" ? t.sending : t.send}</span>
        </LiquidButton>
      </fieldset>
      <p role="status" className="font-medium not-empty:mt-4">
        {status === "success" && t.success}
        {status === "error" && (
          <>
            {t.error}{" "}
            <a href={salon.phoneHref} className="underline underline-offset-4">
              {t.errorCall}
            </a>
            .
          </>
        )}
      </p>
    </form>
  );
}
