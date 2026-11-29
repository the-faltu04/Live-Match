# THE VISIONARY — update upload guide

## Files in this update

Replace these two files at the repository root:

- `index.html`
- `iptv-directory.js`

Add these three documentation files at the repository root:

- `README.md`
- `IPTV-SOURCES.md`
- `UPLOAD-GUIDE.md`

Keep your existing `app.js`, `channels.js`, `iptv-directory.css`, `styles.css`, `firebase.json`, `channel-manager.html`, `channel-manager.js`, `assets/` folder and all other project files. They are not replaced in this update.

## Upload through GitHub

1. Download and extract this ZIP on your device.
2. Open your `the-faltu04/Live-Match` repository on GitHub.
3. Choose **Add file → Upload files**.
4. Select the five files listed above from the extracted package. Make sure the files land in the repository root, not inside an extra nested folder.
5. Commit the upload to the `main` branch.

GitHub will replace the old `index.html` and `iptv-directory.js` when the same filenames are uploaded, and add the three documentation files.

## Redeploy from Cloud Shell

If your Cloud Shell already has this repository cloned and Firebase is linked to the correct project, run:

```bash
cd Live-Match
git pull origin main
firebase deploy --only hosting
```

If your local clone uses a different folder name, `cd` into that folder instead. Do not run `firebase use --add` unless the Firebase project is not already selected.

## After deployment

Open the website and refresh it. The updated `index.html` changes the IPTV directory script cache key from `v=2` to `v=3`. In the directory, choose **All channels** and **All integrated sources** to see the combined catalogue. Country, language and category modes use iptv-org. If a source is temporarily unavailable or blocks browser CORS requests, the directory may load only the other successful sources.

The supplementary feeds are not a promise that every listed channel is playable or authorized in every country. Verify broadcaster permissions before publicly promoting a stream. Do not add premium-stream credentials, DRM keys, cookies or license tokens.
