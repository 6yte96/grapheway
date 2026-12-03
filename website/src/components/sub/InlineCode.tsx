import { Fragment } from "react";

/**
 * Renders the backtick spans in release notes as real inline code.
 * The data is static and authored in `releases.ts`, so this only splits text.
 */
export function InlineCode({ text }: { text: string }) {
  const parts = text.split("`");
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <code key={index}>{part}</code>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  );
}
