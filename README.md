# THE VISIONARY

A mobile-first static website using the supplied THE VISIONARY artwork, dark-purple/gold styling, channel selector, HLS player, and the requested Telegram destinations.

## What's in this version

- Supplied logo artwork saved as `assets/the-visionary-logo.webp` and used in the header, hero and about section.
- One configured channel: **Sony LIV Sports 3**.
- HLS playback through hls.js, including adaptive/manual quality options when the source exposes multiple renditions.
- Play/pause, mute, volume, mini-player and fullscreen controls.
- WhatsApp, Telegram and Facebook share links; Instagram uses the device share sheet where supported, with a copy-link fallback.
- Top Telegram button: `https://t.me/thevisionaryofficial`
- Support Developer button: `https://t.me/+7_i3pMzJBTFlZTQ1`
- Bottom Telegram button: `https://t.me/+CVrTuwZ-7l4xZmJl`
- Browser-based Channel Manager at `/channel-manager.html` for editing channel names/links and downloading a replacement `channels.js`.
- Firebase Hosting configuration in `firebase.json`; Render-compatible `_redirects` is also included.

## Change the stream link (daily)

Open `https://YOUR-SITE/channel-manager.html` (or visit `/channel-manager.html` on your hosted site). Edit the channel name and stream URL, add/remove channel cards as needed, then select **Download channels.js**. Replace the old `channels.js` in the website folder with the downloaded file and redeploy. The manager is a local config-file generator; it does not write to the hosting account automatically.

You can also edit `channels.js` directly if you prefer.

To add a second channel, copy the channel object and give it a unique lowercase `id`, a display `name`, a short `description`, a `category`, and its `streamUrl`.

Example:

```js
{
  id: "my-new-channel",
  name: "My New Channel",
  description: "Official live feed",
  category: "LIVE",
  streamUrl: "https://example.com/authorized-stream.m3u8"
}
```

**Important about the link you supplied:** its signed `hdnea` token contains `exp=1795868624`, which corresponds to **28 November 2026 at 5:53:44 PM IST**. It is therefore temporary and will stop authorizing requests after that expiry. Replace it with a fresh URL when the provider issues one. The URL is delivered to visitors' browsers, so it is visible to them; do not place private API keys or signing secrets in `channels.js`.

The site cannot guarantee playback from the URL alone. The stream provider must allow browser playback and cross-origin (CORS) requests from the website. Some providers require their official player, session credentials, or DRM, which this site does not bypass. Only publish streams that you are authorized to embed and distribute.

## Hosting: Firebase vs Render

This project is a **static website**. Both Firebase Hosting and Render Static Sites can host its HTML/CSS/JavaScript and logo. Neither host carries the live video stream in this setup: visitors' browsers request the HLS playlist and video segments directly from the stream provider's CDN. So video smoothness depends mainly on that provider/CDN, the signed link staying valid, CORS/embed permissions, and each visitor's internet connection—not whether the page is on Firebase or Render.

### Firebase Hosting

Firebase Hosting provides a global CDN, HTTPS and custom-domain support. Its current no-cost Hosting allowance is 10 GB stored content and 10 GB/month data transfer; once the Spark-plan transfer quota is reached, the site can be disabled for the rest of the month unless billing is upgraded. Check the current quota before launch: https://firebase.google.com/docs/hosting/usage-quotas-pricing

This project includes `firebase.json` for direct channel URLs. Typical setup:

1. Create a Firebase project at https://console.firebase.google.com/.
2. Install the Firebase CLI and sign in: `npm install -g firebase-tools` then `firebase login`.
3. In this folder, run `firebase use --add` and select your Firebase project.
4. Deploy with `firebase deploy --only hosting`.

Official quickstart: https://firebase.google.com/docs/hosting/quickstart

### Render Static Site

Render Static Sites can also be deployed free and include a CDN, Git-based deploys and custom domains. Static sites count toward the workspace's monthly included outbound bandwidth and build pipeline usage; check the dashboard's current limits. The 15-minute spin-down rule applies to free web services, not static sites. Docs: https://render.com/docs/free

## Local preview

Run from this folder:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Sharing note

Instagram does not offer a universal web URL that guarantees direct sharing of a website link. The site opens the device share sheet when available; otherwise it copies the page link and opens Instagram.
