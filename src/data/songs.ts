import songs from "./songs.json";

// saeculo's released songs, from Apple Music (scripts/fetch-songs.mjs
// writes songs.json; run it again after a release). Newest release first.
// The beat albums are left out: their beats are in Beats. Each plays as
// Apple's 30-second preview, streamed from Apple; the whole song is one
// click away on Apple Music or Spotify.
export interface Song {
  id: string;
  title: string;
  /** The single, EP or album it's on. */
  release: string;
  kind: string;
  /** YYYY-MM-DD */
  released: string;
  trackNumber: number;
  /** The whole song's length. */
  seconds: number;
  /** Its page on Apple Music. */
  apple: string;
  /** Apple's 30-second preview. */
  preview: string;
  /** The release's cover, in public/. */
  cover: string;
}

export const SONGS: Song[] = songs;
