"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle2, Loader2 } from "lucide-react";

/**
 * API access request form. No backend write path is published for this
 * yet, so the form is honest about what it does: it composes a
 * structured request to access@civicclaim.tech in the visitor's own
 * mail client — nothing is sent anywhere by the site itself.
 */

const ORG_TYPES = [
  "Bank / fintech",
  "Employer / HR platform",
  "Benefits administrator / insurer",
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
  const [sent, setSent] = useState(false);
  const [opening, setOpening] = useState(false);
  const { toast } = useToast();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !org.trim() || !email.trim() || !type) {
      toast({
        title: "A few fields are missing",
        description: "Name, organization, work email and organization type are needed.",
      });
      return;
    }
    setOpening(true);
    const subject = `API access request — ${org.trim()}`;
    const body = [
      `Name: ${name.trim()}`,
      `Organization: ${org.trim()}`,
      `Work email: ${email.trim()}`,
      `Organization type: ${type}`,
      "",
      "Use case (what you would build, expected volume):",
      useCase.trim() || "(not specified)",
    ].join("\n");
    // Open the visitor's own mail client with the request — the site
    // itself does not transmit or store anything.
    window.location.href = `mailto:${ACCESS_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setSent(true);
    setOpening(false);
    toast({
      title: "Your mail client should open now",
      description: `The request is pre-filled for ${ACCESS_EMAIL} — press send there.`,
    });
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
            placeholder="Example Bank / Example Legal Aid"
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
          <Label htmlFor="ar-type">Organization type</Label>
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
        <Label htmlFor="ar-case">What would you build? (use case, expected volume)</Label>
        <textarea
          id="ar-case"
          value={useCase}
          onChange={(e) => setUseCase(e.target.value)}
          rows={4}
          placeholder="E.g. embed the program finder in our customer app; ~50k lookups/month across US and CA markets."
          className="w-full rounded-md border border-cf-line bg-cf-base p-3 text-sm text-zinc-100 outline-none focus:border-cf-cyan/60"
        />
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={opening}>
          {opening ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {sent ? "Open mail client again" : "Request access"}
        </Button>
        {sent ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-cf-cyan">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Request prepared — finish it in your mail client
          </span>
        ) : (
          <span className="text-xs text-zinc-500">
            Opens your mail client — nothing is sent or stored by this site
          </span>
        )}
      </div>
      <p className="mt-4 font-mono text-[11px] leading-relaxed text-zinc-600">
        Or email us directly: {ACCESS_EMAIL} — we reply within 5 working
        days. Tell us the same five things: name, organization, email,
        type, use case.
      </p>
    </form>
  );
}
