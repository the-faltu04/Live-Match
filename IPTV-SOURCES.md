# THE VISIONARY — IPTV source register

Review date: 29 November 2026

This register distinguishes sources that are integrated from repositories that were reviewed but not automatically imported. A GitHub playlist is a directory of URLs, not proof that a broadcaster authorized a third party to redistribute its signal.

## Integrated in the website

| Repository | Role in THE VISIONARY | Review notes |
|---|---|---|
| https://github.com/iptv-org/iptv | Primary global catalogue; supplies all/country/language/category modes | Existing project integration retained. The repository is community-maintained; individual stream availability and broadcast permissions still need checking. |
| https://github.com/searlsco/iptv | Supplemental curated publisher-feed list in All channels | Current `channels.m3u` checked: 99 `#EXTINF` entries. Its README describes publisher-originated public feeds and says rights-holder redistribution authorization is a requirement. That is the maintainer's statement, not an independent legal guarantee. |
| https://github.com/nexonic-technologies/nexonic-iptv | India-only supplemental list in All channels | Current `playlists/countries/in.m3u` checked: 544 entries, of which 522 carry `x-tier="community"`. The website excludes community/unverified/untrusted-marked records and retains only 22 untagged core entries. The repository's source claims still require broadcaster-level confirmation. |

## Reviewed but not automatically imported

| Repository | Why it is not auto-imported in this build |
|---|---|
| https://github.com/Free-TV/IPTV | Large catalogue (current `playlist.m3u8` checked: about 2,190 entries), but the README does not establish redistribution permission for every individual feed. Keep as a research lead until the entries are reviewed against their broadcasters. |
| https://github.com/freecasthub/public-iptv | README claims official public feeds, but the current playlist includes a mix of broadcaster/CDN and third-party platform endpoints. It needs per-entry publisher and embedding-permission checks before bulk inclusion. |
| https://github.com/gnaidu05/Iptv | Its README says `india-active.m3u` is endpoint-checked and HTTPS-only, but endpoint health alone does not establish public embedding or redistribution rights. The separate Samsung TV Plus list is explicitly described as unverified and is not used. |
| https://github.com/dearbulut/iptv | Very broad aggregator useful for discovery, but its legal notes correctly warn that a publicly reachable URL is not automatically licensed for redistribution. No bulk import. |
| https://github.com/IMAN-Py/open-tv-atlas | Primarily a regenerated, enriched directory based on iptv-org data; importing it would largely duplicate the primary catalogue rather than add independent stream provenance. |

## Supporting metadata repositories (not stream feeds)

- https://github.com/iptv-org/database — channel metadata and identifiers.
- https://github.com/iptv-org/api — structured catalogue data and feed metadata.
- https://github.com/iptv-org/epg — programme guide/EPG tooling and data.

These may be useful for a later guide/logo/metadata enhancement, but they are not independent authorized live-feed sources by themselves.

## Runtime safeguards in this build

- A feed is marked unavailable when its M3U entry contains DRM/licence instructions or header/cookie/referrer/user-agent requirements.
- HTTP streams are disabled when the site is loaded over HTTPS.
- Entries labelled geo-blocked/restricted are disabled rather than routed around the restriction.
- Adult and gambling-labelled entries are filtered out.
- Nexonic India records with `x-tier`/`x-status` values `community`, `unverified` or `untrusted` are excluded.
- Duplicate channel IDs/names are grouped, and source-specific alternative URLs remain selectable.
- No proxy, token extraction, cookie copying, key collection, DRM bypass or geo-block bypass is implemented.

## Important limitation

The website can label the source and apply metadata-based safeguards, but it cannot prove legal permission from the M3U file alone. Before publishing any individual channel, verify the broadcaster's official distribution terms and the source host's right to provide that stream for third-party embedding. Remove a listing promptly if permission is unclear or withdrawn.
