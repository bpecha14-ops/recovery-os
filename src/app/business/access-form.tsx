"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle2, Loader2 } from "lucide-react";

/**
 * API access / pilot request form. Posts straight to /api/waitlist, which
 * persists the lead as a WaitlistEntry in the database (server-side,
 * validated, deduplicated by email) and logs an anonymous conversion
 * counter. A mailto fallback line stays for people who prefer email.
 */

const ORG_TYPES = [
  "Importer / SMB (Recovery Pro)",
  "Bank / fintech (Enterprise API)",
  "Employer / HR platform",
  "Benefits administrator / insurer",
  "Customs broker",
  "Legal aid, library or social service",
  "Research / journalism",
  "Government agency",
  "Other",
] as const;

const ACCESS_EMAIL = "access@civicclaim.tech";

export function AccessRequestForm() {
  const [name, setName] = useState("");
  const [org, setOrg] = useState("");
  const [email, setEmail] = useState("");
  const [type, setType] = useState<string>("");
  const [useCase, setUseCase] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const { toast } = useToast();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !org.trim() || !email.includes("@") || !type) {
      toast({
        title: "A few fields are missing",
        description: "Name, organization, work email and organization type are needed.",
      });
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          company: `${name.trim()} · ${org.trim()}`,
          volume: type,
          channels: useCase.trim() || undefined,
          source: "business-api-request",
        }),
      });
      if (!res.ok) throw new Error("failed");
      setSent(true);
      toast({
        title: "Request received",
        description: "We will be in touch within 2 business days.",
      });
    } catch {
      toast({
        title: "Something went wrong",
        description: `Please try again, or email ${ACCESS_EMAIL} directly.`,
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="panel-black mt-5 rounded-xl p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ar-name">Your name</Label>
          <Input
            id="ar-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jane Doe"
            autoComplete="name"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ar-org">Organization</Label>
          <Input
            id="ar-org"
            value={org}
            onChange={(e) => setOrg(e.target.value)}
            placeholder="Example Bank / Example Import Co."
            autoComplete="organization"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ar-email">Work email</Label>
          <Input
            id="ar-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jane@example.com"
            autoComplete="email"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ar-type">Plan / organization type</Label>
          <select
            id="ar-type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="h-9 w-full rounded-md border border-cf-line bg-cf-base px-3 text-sm text-zinc-100 outline-none focus:border-cf-cyan/60"
          >
            <option value="" disabled>
              Select…
            </option>
            {ORG_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-4 space-y-1.5">
        <Label htmlFor="ar-case">What would you build or recover? (use case, expected volume)</Label>
        <textarea
          id="ar-case"
          value={useCase}
          onChange={(e) => setUseCase(e.target.value)}
          rows={4}
          placeholder="E.g. bulk-scan 3 years of ACE statements for IEEPA refunds; or embed the eligibility engine in our customer app (~50k lookups/month)."
          className="w-full rounded-md border border-cf-line bg-cf-base p-3 text-sm text-zinc-100 outline-none focus:border-cf-cyan/60"
        />
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={sending}>
          {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {sent ? "Request API key" : "Request API key / book a pilot"}
        </Button>
        {sent ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-cf-teal">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Request received — we reply within 2 business days
          </span>
        ) : (
          <span className="text-xs text-zinc-500">
            Stored securely; used only to answer your request — never sold.
          </span>
        )}
      </div>
      <p className="mt-4 font-mono text-[11px] leading-relaxed text-zinc-600">
        Prefer email? {ACCESS_EMAIL} — tell us the same five things: name,
        organization, email, plan, use case.
      </p>
    </form>
  );
}
