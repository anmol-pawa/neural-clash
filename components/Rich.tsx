/** Renders `inline code` spans in lesson and card text. */
export function Rich({ text }: { text: string }) {
  return <>{text.split("`").map((part, i) => (i % 2 ? <code key={i} className="rounded bg-black/50 px-1 text-indigo-200 [overflow-wrap:anywhere]">{part}</code> : part))}</>;
}
