#!/usr/bin/env python3
"""Replace the 17 dead (404) source links that the US-runner check reported.

Every replacement was confirmed against the live official page on 2026-12-22
(see docs/CIVICCLAIM_V2_STEPS_RU.md history for the list). Each old string
must occur the expected number of times, otherwise the script stops without
writing anything.

    python3 -I scripts/fix_dead_sources_2026-12-22.py [--dry-run]
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOTE = "Links re-checked 2026-12-22: the old address returns 404, replaced with the current official page."

URL_FIXES = {
    "src/lib/world-registry.ts": [
        ("https://www.gov.uk/guidance/unclaimed-estates-bona-vacantia",
         "https://www.gov.uk/unclaimed-estates-bona-vacantia", 1),
        ("https://www.gov.uk/guidance/dormant-and-lost-financial-assets",
         "https://www.gov.uk/government/publications/the-dormant-accounts-scheme", 1),
    ],
    "src/lib/data-sources.ts": [
        ("https://ndic.gov.ng/claims", "https://ndic.gov.ng/your-claims", 1),
        ("https://www.sec.gov/enforcement-litigation/fair-funds",
         "https://www.sec.gov/enforcement-litigation/distributions-harmed-investors", 1),
    ],
    "src/lib/programs-data.ts": [
        ("https://www.medicaid.gov/medicaid/eligibility/index.html",
         "https://www.medicaid.gov/medicaid/eligibility-policy", 1),
        ('"https://www.healthcare.gov/medicaid/"', '"https://www.healthcare.gov/medicaid-chip"', 1),
        ("https://www.insurekidsnow.gov/coverage/index.html", "https://www.insurekidsnow.gov/coverage", 1),
        ("https://www.acf.hhs.gov/ofa/programs/helping-families-achieve-self-sufficiency/tanf",
         "https://acf.gov/ofa/programs-services/tanf", 1),
        ("https://www.acf.hhs.gov/ofa/help-for-families-find-support",
         "https://acf.gov/ofa/programs-services/TANF/state", 1),
        ("https://www.acf.hhs.gov/ocs/liheap-state-and-territory-contact-listing",
         "https://acf.gov/ocs/data/map/liheap-map-state-and-territory-contact-listing", 1),
        ("https://www.hud.gov/topics/housing_choice_voucher_program",
         "https://www.hud.gov/helping-americans/housing-choice-vouchers", 1),
        ("https://www.hud.gov/topics/rental_assistance/phn_contact_tools",
         "https://www.hud.gov/contactus/public-housing-contacts", 1),
        ("https://www.sec.gov/enforcement-litigation/fair-funds",
         "https://www.sec.gov/enforcement-litigation/distributions-harmed-investors", 2),
        ("https://www.canada.ca/en/services/benefits/family/child-benefit.html",
         "https://www.canada.ca/en/revenue-agency/services/child-family-benefits/canada-child-benefit.html", 1),
        ('sourceUrl: "https://www.canada.ca/en/services/benefits/publicpensions/cpp/guaranteed-income-supplement.html"',
         'sourceUrl: "https://www.canada.ca/en/services/benefits/publicpensions/old-age-security/guaranteed-income-supplement.html"', 1),
        ('applyUrl: "https://www.canada.ca/en/services/benefits/publicpensions/cpp/guaranteed-income-supplement.html"',
         'applyUrl: "https://www.canada.ca/en/services/benefits/publicpensions/old-age-security/guaranteed-income-supplement/apply.html"', 1),
        ("https://www.canada.ca/en/services/benefits/ei/ei-apply.html",
         "https://www.canada.ca/en/services/benefits/ei/ei-regular-benefit/apply.html", 1),
        ("https://www.service-public.fr/particuliers/vosdroits/F19978",
         "https://www.service-public.gouv.fr/particuliers/vosdroits/N19775", 1),
        ('"https://ndic.gov.ng/claims"', '"https://ndic.gov.ng/your-claims"', 1),
        ("at ndic.gov.ng/claims or", "at ndic.gov.ng/your-claims or", 1),
    ],
}

# The CRA renamed the GST/HST credit to the Canada Groceries and Essentials
# Benefit in July 2026 (same eligibility, payment calculation and structure).
CGEB = "https://www.canada.ca/en/revenue-agency/services/child-family-benefits/canada-groceries-essentials-benefit.html"
CGEB_FIXES = [
    ('name: "GST/HST Credit"', 'name: "Canada Groceries and Essentials Benefit (formerly GST/HST credit)"', 1),
    ('"Tax-free quarterly payment that offsets sales tax for low- and modest-income people. Automatically assessed when you file taxes."',
     '"Tax-free quarterly payment for low- and modest-income people. It replaced the GST/HST credit in July 2026 with the '
     'same eligibility and payment structure, and is assessed automatically when you file taxes."', 1),
    ("https://www.canada.ca/en/revenue-agency/services/child-family-benefits/gsthstc.html", CGEB, 2),
    ('"Up to ~C$519/year (single) plus per-child amounts; paid quarterly"',
     '"Up to C$679/year (single), C$890 (couple) plus C$234 per child under 19; paid quarterly (July 2026 - June 2027 maxima)"', 1),
    ('"The credit is assessed automatically and paid quarterly."', '"The benefit is assessed automatically and paid quarterly."', 1),
]
CGEB_NOTE = ('updatedNote: "Record re-verified 2026-12."',
             'updatedNote: "2026-12-22: the GST/HST credit was replaced by the Canada Groceries and Essentials Benefit in July 2026; '
             'links, name and amounts taken from the CRA pages (25% increase kept for 2026-2031)."')
DATE_FIX = ('verification: { status: "verified", lastChecked: D("2026-12-11") }',
            'verification: { status: "verified", lastChecked: D("2026-12-22") }')
NOTE_PROGRAMS = ["ng-ndic", "us-liheap", "us-tanf", "ca-ei", "ca-ccb", "ca-gis", "us-medicaid", "us-hud-voucher",
                 "us-chip", "us-sec-fairfunds", "fr-rsa"]


def replace_exact(text, old, new, expected, where):
    count = text.count(old)
    if count != expected:
        sys.exit(f"{where}: expected {expected} occurrence(s) of {old[:70]!r}, found {count} - nothing written")
    return text.replace(old, new)


def replace_after(text, anchor, old, new, where):
    """Replace the first `old` that follows `anchor` (one program block)."""
    start = text.index(anchor)
    found = text.find(old, start)
    if found < 0:
        sys.exit(f"{where}: {old[:60]!r} not found after {anchor!r} - nothing written")
    return text[:found] + new + text[found + len(old):]


def append_note(text, program_id):
    start = text.index(f'id: "{program_id}"')
    match = re.compile(r'updatedNote: "((?:[^"\\]|\\.)*)"').search(text, start)
    if not match:
        sys.exit(f"{program_id}: no updatedNote after the id - nothing written")
    return text[:match.start()] + f'updatedNote: "{match.group(1)} {NOTE}"' + text[match.end():]


def main():
    dry = "--dry-run" in sys.argv
    sources = {}
    for path, fixes in URL_FIXES.items():
        with open(os.path.join(ROOT, path), encoding="utf-8") as fh:
            text = fh.read()
        for old, new, expected in fixes:
            text = replace_exact(text, old, new, expected, path)
        sources[path] = text
    programs = sources["src/lib/programs-data.ts"]
    for old, new, expected in CGEB_FIXES:
        programs = replace_exact(programs, old, new, expected, "CGEB")
    programs = replace_after(programs, 'id: "ca-gsthst"', *CGEB_NOTE, where="ca-gsthst")
    # only the amounts of the renamed benefit were re-verified today; the other
    # programs keep their lastChecked date (their links changed, not their facts)
    programs = replace_after(programs, 'id: "ca-gsthst"', *DATE_FIX, where="ca-gsthst")
    for program_id in NOTE_PROGRAMS:
        programs = append_note(programs, program_id)
    sources["src/lib/programs-data.ts"] = programs
    for path, text in sources.items():
        if not dry:
            with open(os.path.join(ROOT, path), "w", encoding="utf-8") as fh:
                fh.write(text)
        print(f"{'would write' if dry else 'written'}: {path}")


if __name__ == "__main__":
    main()
