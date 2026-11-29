# THE VISIONARY

THE VISIONARY is a mobile-first static website with a featured-channel area, a browser-based Channel Manager, and a searchable public IPTV directory.

## Website features

- Existing dark-purple and gold design, Telegram destinations, social sharing and responsive layout.
- Existing featured-channel player in `app.js` (HLS, DASH and direct video where supported by the browser and provider).
- Browser-based Channel Manager at `/channel-manager.html`. It creates a downloadable `channels.js`; it does not write to Firebase automatically.
- Multi-source public IPTV directory inserted immediately before the featured player.
- Search by channel name, ID, group, country or source; filter by catalogue/source; browse country, language and category lists from iptv-org.
- Alternate feed selection when the same channel appears in more than one integrated list.
- Source labels and repository links for traceability.
- Automatic exclusion of entries flagged as community/unverified in the integrated Nexonic India list, adult/gambling-labelled listings, and entries that require DRM/licence workflows or special request headers. HTTP feeds are disabled on an HTTPS website.

## Integrated public catalogue sources

The combined **All channels** view fetches these repositories directly in the visitor's browser:

1. `iptv-org/iptv` — primary global playlist and the source for country, language and category modes.
2. `searlsco/iptv` — curated publisher-feed list; its README describes a publisher-first process and says redistribution is authorized by the rights holder for included feeds.
3. `nexonic-technologies/nexonic-iptv` — India country list. The current playlist has 544 entries; 522 are explicitly tagged `x-tier="community"`. This implementation excludes those community-tagged entries and only considers the 22 untagged core entries. The repository's own claims are not an independent legal audit.

The source files are retrieved at runtime, so updated upstream playlists can change the directory without a new site deployment. The page does not copy video files to Firebase or proxy streams through this site.

See [IPTV-SOURCES.md](IPTV-SOURCES.md) for the source-by-source review and exclusions.

## Playback and rights

A public URL, a free-to-air signal, or an entry in a GitHub playlist is not by itself permission to rebroadcast or publicly embed a channel. Confirm the broadcaster's terms and the stream publisher's authorization before promoting or distributing any stream. Repository maintainers' claims are not a substitute for your own rights check.

The directory uses the original stream URL. It does not bypass sign-in, DRM, licence servers, cookies, request headers, expired links or geographical restrictions. A stream may still fail because of provider-side CORS, network availability, format support or regional rules. Some broadcasters only allow playback in their own official app or website.

Do not add premium-channel feeds such as subscription-only entertainment channels unless you have written permission to embed and distribute them. Do not add DRM keys, license tokens, cookies or account credentials to this static repository; anything placed in client-side JavaScript is visible to visitors.

## Channel Manager

Open `/channel-manager.html`, edit the channel details and select **Download channels.js**. Replace the repository's existing `channels.js` with that downloaded file and redeploy. Use only URLs you are authorized to embed and distribute.

## Firebase Hosting

This repository is configured for static Firebase Hosting. Once your repository is updated and the Firebase CLI is already connected to the correct project, run:

```bash
firebase deploy --only hosting
```

For a fresh setup, use the official Firebase Hosting quickstart: https://firebase.google.com/docs/hosting/quickstart

## Local preview

From the repository root:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.
