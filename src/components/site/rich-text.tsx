import { Fragment, type ReactNode } from "react";

export type Tokens = Record<string, string>;

/** Replaces {token} placeholders; unknown tokens stay as typed. */
export function fill(text: string, tokens: Tokens = {}): string {
  return text.replace(/\{([a-z_]+)\}/g, (match, key: string) => tokens[key] ?? match);
}

/** Inline editable copy: **bold**, line breaks and {tokens}. Never renders HTML. */
export function Rich({ text, tokens, strong = "font-semibold text-ink-800" }: { text: string; tokens?: Tokens; strong?: string }) {
  const lines = fill(text, tokens).split("\n");
  return (
    <>
      {lines.map((line, li) => (
        <Fragment key={li}>
          {li > 0 && <br />}
          {line.split(/(\*\*[^*]+\*\*)/g).map((part, pi): ReactNode =>
            part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
              <strong key={pi} className={strong}>
                {part.slice(2, -2)}
              </strong>
            ) : (
              part
            ),
          )}
        </Fragment>
      ))}
    </>
  );
}

/** Editable copy split into paragraphs at blank lines. */
export function Paragraphs({
  text,
  tokens,
  className,
  strong,
}: {
  text: string;
  tokens?: Tokens;
  className?: string;
  strong?: string;
}) {
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} className={className}>
            <Rich text={p} tokens={tokens} strong={strong} />
          </p>
        ))}
    </>
  );
}
