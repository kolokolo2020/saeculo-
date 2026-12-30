import Image from "next/image";

/**
 * Behind a player (Songs, Beats): its cover, blurred right out and tinted,
 * under the window's glass (globals.css, "the players: glass over the
 * cover"). A new cover fades in over the last.
 */
export default function GlassBackdrop({ cover, testId }: { cover: string; testId?: string }) {
  return (
    <div className="sp-bg" aria-hidden data-testid={testId} data-cover={cover}>
      <Image key={cover} src={cover} alt="" fill sizes="96px" quality={60} className="sp-bg-img" />
    </div>
  );
}
