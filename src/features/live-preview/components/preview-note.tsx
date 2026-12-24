/** A plain line in place of the page, in the live preview. Its own file: website pages use it without the preview's script. */
export function PreviewNote({ children }: { children: React.ReactNode }) {
  return <p className="mx-auto max-w-[44ch] px-8 pt-24 text-center text-[1.05rem] leading-relaxed text-moss">{children}</p>;
}
