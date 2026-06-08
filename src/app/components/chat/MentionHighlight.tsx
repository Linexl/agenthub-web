import { forwardRef } from 'react';
import type { MentionToken } from './types';
import { normalizeMentionTokens } from './utils/mentions';

export const MentionHighlight = forwardRef<HTMLDivElement, { prompt: string; tokens: MentionToken[] }>(
  function MentionHighlight({ prompt, tokens }, ref) {
    return (
      <div
        ref={ref}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden whitespace-pre-wrap break-words px-4 py-3 text-sm text-foreground"
      >
        {renderMentionPieces(prompt, tokens)}
      </div>
    );
  },
);

function renderMentionPieces(text: string, tokens: MentionToken[]) {
  const pieces = splitMentionPieces(text, tokens);
  if (pieces.length === 0) return null;

  return pieces.map((piece, index) => (
    piece.token ? (
      <span
        key={`${piece.text}-${index}`}
        className="rounded bg-blue-50 font-medium text-blue-700"
      >
        {piece.text}
      </span>
    ) : (
      <span key={`${piece.text}-${index}`}>{piece.text}</span>
    )
  ));
}

function splitMentionPieces(text: string, tokens: MentionToken[]) {
  const sortedTokens = normalizeMentionTokens(tokens, text.length);
  const pieces: Array<{ text: string; token?: MentionToken }> = [];
  let cursor = 0;

  sortedTokens.forEach((token) => {
    if (cursor < token.start) {
      pieces.push({ text: text.slice(cursor, token.start) });
    }
    pieces.push({ text: text.slice(token.start, token.end), token });
    cursor = token.end;
  });

  if (cursor < text.length) {
    pieces.push({ text: text.slice(cursor) });
  }
  return pieces;
}
