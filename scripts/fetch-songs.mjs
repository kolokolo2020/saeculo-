// Fetches saeculo's released songs from Apple Music's public catalogue
// (the iTunes Search API, no key needed) and writes src/data/songs.json,
// which the Songs window reads: each song's title, release, date, length,
// its Apple Music page and its 30-second preview. The covers are saved
// into public/covers/songs/ (the owner's artwork, served by the site).
// The previews are streamed from Apple, never stored.
//
// Run it after a release comes out:
//   node scripts/fetch-songs.mjs
//
// Beat albums (instrumentals, already in Beats) are left out by name below.
import fs from "node:fs";
import path from "node:path";

/** saeculo on Apple Music (the link in src/data/profile.ts). */
const ARTIST_ID = 1636915474;
const COUNTRY = "de";
/** Releases that are beat albums, not songs: left out. */
const SKIP_RELEASES = ["Skelly Pack", "Sciamachy"];

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const coverDir = path.join(root, "public/covers/songs");

const res = await fetch(`https://itunes.apple.com/lookup?id=${ARTIST_ID}&entity=song&limit=200&country=${COUNTRY}`);
if (!res.ok) throw new Error(`Apple Music: HTTP ${res.status}`);
const { results } = await res.json();

const release = (name) => name.replace(/ - (Single|EP)$/, "");
const slug = (s) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const seen = new Set();
const songs = [];
for (const r of results) {
  if (r.wrapperType !== "track" || r.kind !== "song") continue;
  if (SKIP_RELEASES.some((s) => release(r.collectionName) === s)) continue;
  // the same song put out twice (Unrighteous): keep the first one listed
  const key = `${r.trackName}|${release(r.collectionName)}|${r.releaseDate.slice(0, 10)}`;
  if (seen.has(key)) continue;
  seen.add(key);
  songs.push({
    id: slug(r.trackName),
    title: r.trackName,
    release: release(r.collectionName),
    kind: / - EP$/.test(r.collectionName) ? "EP" : r.trackCount > 1 ? "Album" : "Single",
    released: r.releaseDate.slice(0, 10),
    trackNumber: r.trackNumber,
    seconds: Math.round(r.trackTimeMillis / 1000),
    apple: r.trackViewUrl.replace(/[?&]uo=\d+/, ""),
    preview: r.previewUrl,
    cover: `/covers/songs/${slug(release(r.collectionName))}.jpg`,
    artwork: r.artworkUrl100.replace(/\/\d+x\d+bb\.(jpg|png)$/, "/600x600bb.jpg"),
  });
}
// newest release first, each release in its own order
songs.sort((a, b) => b.released.localeCompare(a.released) || a.release.localeCompare(b.release) || a.trackNumber - b.trackNumber);

fs.mkdirSync(coverDir, { recursive: true });
for (const s of songs) {
  const file = path.join(root, "public", s.cover);
  if (fs.existsSync(file)) continue;
  const img = await fetch(s.artwork);
  if (!img.ok) throw new Error(`cover for ${s.release}: HTTP ${img.status}`);
  fs.writeFileSync(file, Buffer.from(await img.arrayBuffer()));
  console.log("cover", s.cover);
}

for (const s of songs) delete s.artwork;
const out = songs;
fs.writeFileSync(path.join(root, "src/data/songs.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`${out.length} songs → src/data/songs.json`);
for (const s of out) console.log(`  ${s.released}  ${s.title}  (${s.release})`);
