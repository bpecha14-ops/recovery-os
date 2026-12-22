// Site stylesheet + self-hosted fonts for everything that renders the
// public-site chrome. Imported by the `(site)` layout and by the root 404
// page, so standalone routes (the embeddable /widget) never load it.
//
// Self-hosted fonts (@fontsource): zero network at build time —
// next/font/google would fetch from Google during `next build`, which
// fails in network-restricted deploy runners. IBM Plex Sans/Mono for UI
// and verifiable data, Source Serif 4 for official quotes only.
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource-variable/source-serif-4";
import "./globals.css";

export {};
