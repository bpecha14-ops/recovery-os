/**
 * CivicClaim "site" strings — the Civic Futurism layer: global header,
 * footer and the home page. English is the source of truth; other
 * locales fall back per-key (machine translations are labeled in the
 * footer).
 */
const siteDict = {
  header: {
    nav: ["Programs", "Coverage", "Method", "Data", "Health", "Embed", "Audit", "About"],
    cta: "Check what I'm owed",
    menu: "Open menu",
    home: "CivicClaim — home",
  },
  footer: {
    licenseNote:
      "An open layer of verified citizens' rights. Data compilation and metadata are published under CC BY 4.0; official texts remain under their sources' terms. Code is open source.",
    translatedNote:
      "Machine-translated interface — English is the source language.",
    privacy: "Privacy",
    terms: "Terms",
    report: "Report an error",
    method: "Method",
    data: "Open data",
    impact: "Impact",
    contribute: "Contribute",
    organizations: "For organizations",
    health: "Source health",
    embed: "Rule pack & widget",
    widget: "Embeddable widget",
    audit: "Hallucination audit",
    checkAdvice: "Check advice",
    infoNote:
      "Information about rights, not legal advice. Every figure links to its official source and verification date.",
  },
  home: {
    hero: {
      title: "Find out what you're owed under official programs.",
      subtitle:
        "Free and private for individuals — every answer carries an official source, a verification date, and the next step. Businesses recover more: IEEPA tariff refunds, duty drawback and open settlements. No source — no result.",
      ctaPrimary: "Check what I'm owed",
      ctaSecondary: "Browse programs",
      trust: [
        "Free forever for individuals",
        "Official source on every result",
        "Eligibility runs in your browser",
      ],
      laneConsumerTitle: "For individuals — $0 forever",
      laneConsumerBody:
        "Unclaimed property, pensions, tax credits and class-action settlements. 100% private: the eligibility wizard runs in your browser, no account, nothing stored.",
      laneConsumerCta: "Try 1-Click Personal Audit",
      laneBusinessTitle: "For importers & businesses — Commercial RegTech",
      laneBusinessBody:
        "In-browser ACE / purchase-CSV audit for the $166B+ U.S. IEEPA tariff refunds (post-SCOTUS, CBP CAPE reliquidation), duty drawback and B2B class-action settlements. Audit-ready claim checklists.",
      laneBusinessCta: "Try 1-Click Sample Importer CSV",
      laneBusinessNote: "No file leaves your browser — matching is local.",
    },
    example: {
      eyebrow: "A real result",
      title: "What an answer looks like",
      verdict: "Likely eligible",
      matchedRule: "Means-tested — low income household",
      deadline: "Deadline",
      seeBreakdown: "See full breakdown",
      commercial: {
        eyebrow: "A commercial result",
        title: "What a business recovery looks like",
        verdict: "Refund due with statutory interest",
        matchedRule: "IEEPA duties paid Feb–Jun 2025 — refundable under CAPE",
        amount: "$123,044",
        amountNote:
          "$120,000 IEEPA duties + $3,044 statutory interest (≈4.7%/yr, since May 2026) — statutory calculation, live in your browser",
        deadline: "Filing windows run into 2027–2028",
        source: "CBP CAPE portal · U.S. Customs and Border Protection",
        checkedNote: "Learning Resources v. Trump, U.S. Supreme Court, 6–3, Feb 20, 2026 · re-checked 2026-12-11",
        seeCalc: "Open the refund calculator",
      },
    },
    how: {
      title: "How it works",
      steps: [
        {
          title: "Answer a few quick questions — no name, no email, no ID.",
          body: "The wizard asks only what the rules need: country, household, rough bands. Nothing identifying, nothing stored.",
        },
        {
          title:
            "Deterministic rules — written and checked by humans, not AI — match you to rights.",
          body: "Eligibility is decided by plain rule files in the open data layer. The same answers always give the same result.",
        },
        {
          title:
            "Every result shows the official quote, the date it was checked, and your next step.",
          body: "No source, no result: each figure carries its link, its verification date and the concrete next step to claim it.",
        },
      ],
    },
    coverage: {
      title: "What we cover",
      lead: "Live program counts, computed from the open data files — never hardcoded.",
      full: "Full coverage →",
      programs: "programs",
      lastChecked: "last checked",
    },
    data: {
      title: "The rules, the sources, and the code are public.",
      lead: "Download every package, read the verification method, or help us cover the next country.",
      download: "Download the data",
      method: "Read the method",
      contribute: "Contribute or become a verifier",
    },
    faq: {
      title: "Questions people ask",
      items: [
        {
          q: "Is this free?",
          a: "Yes — free forever for individuals. Institutions (agencies, insurers, researchers) pay for API access and guarantees; that funds the free citizen layer. Individuals never pay.",
        },
        {
          q: "Is this legal advice?",
          a: "No. CivicClaim is information about rights with official sources. Complex cases route to free local legal help — we never give case strategy or predict outcomes.",
        },
        {
          q: "Do you store my answers?",
          a: "No. The wizard runs in your browser; answers live in memory only and are wiped on reload. There are no accounts and no tracking cookies.",
        },
        {
          q: "What if information is outdated?",
          a: "Every package carries a validity window. Expired content is automatically hidden from search and results until a human re-verifies it against the official source.",
        },
        {
          q: "Who verifies the rules?",
          a: "Named local verifiers — legal aid attorneys, paralegals and clinics — sign every package; their name, role and date are visible on the package and its program pages.",
        },
        {
          q: "How do you make money?",
          a: "Credit Karma model: individuals never pay. Businesses pay for recovery tooling ($199/mo Recovery Pro) and enterprises for the verified API with SLAs and webhooks ($1,500+/mo) — that funds the free citizen layer. Individual requests are never sold.",
        },
      ],
    },
  },
  wizardExtras: {
    introTitle: "Check what you're owed",
    neverAsk: "What we never ask",
    neverAskItems: [
      "Your name",
      "Email or phone",
      "ID numbers",
      "Income documents",
    ],
    offline: "Works offline after the page loads — answers never leave this browser.",
    start: "Start",
    print: "Print / save as PDF",
    copy: "Copy summary",
    copied: "Copied",
    legalNote: "Information, not legal advice.",
    legalHelp: "Complex case? Find free local legal help →",
    negatives:
      "Based on your answers you don't match {count} programs — see why",
    prefill: "Answer a few questions about yourself — only what the rules need.",
    checkAdvice: "Check advice you received",
    checkAdviceHint:
      "Compare a rate you were quoted with the published ones — fictional example, client-side only.",
  },
};

export default siteDict;
