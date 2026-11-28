# THE VISIONARY — Public IPTV Directory Integration

This add-on inserts a searchable public channel directory into the existing static website. It does not replace the featured-channel section, `channels.js`, channel manager, or the existing player.

## Files to upload

Upload these two files to the repository root, at the same level as `index.html` and `app.js`:

- `iptv-directory.js`
- `iptv-directory.css`

## Two small changes to `index.html`

1. Find this existing line in the `<head>`:

   `<link rel="stylesheet" href="styles.css">`

   Add this line immediately after it:

   `<link rel="stylesheet" href="iptv-directory.css">`

2. Find this existing line near the end of the `<head>`:

   `<script defer src="app.js"></script>`

   Add this line immediately after it:

   `<script defer src="iptv-directory.js"></script>`

Save and redeploy. The new directory will automatically appear immediately before the existing main player section. No other existing files need to be replaced.

## Directory features

- Loads the public M3U playlists from `iptv-org/iptv` at runtime.
- Playlist modes: all channels, country, language and category.
- Search, group filter, channel logos, refresh and paginated display.
- Separate HLS / native-HLS / unprotected DASH / direct video player.
- Clear statuses for HTTP 401/403, 404, CORS, offline sources and other playback failures.
- Entries marked as requiring special request headers, DRM licence workflows, or insecure HTTP on an HTTPS website are shown as unavailable rather than attempting to bypass those restrictions.
- Adult-labelled and other restricted-category entries are excluded from this directory.
- Uses the original provider stream URL directly. It does not proxy, rehost, decrypt, bypass sign-in, defeat DRM, or remove geographical restrictions.

## Important limitations

The source repository is a community-maintained collection of stream URLs, not a guarantee of broadcast rights or uptime. A URL in an M3U playlist can still be offline, region-restricted, blocked by CORS, or incompatible with browser playback. Only publish streams you are authorized to watch and embed. Some providers may only permit their official player or apps.

The playlist is retrieved by the visitor's browser from GitHub-hosted playlist files. If a host changes CORS policy or the browser blocks the request, the directory will show a load error; this add-on intentionally does not use an untrusted third-party proxy as a workaround.

Official project: https://github.com/iptv-org/iptv
Public playlist documentation: https://github.com/iptv-org/iptv/blob/master/docs/playlists.md
