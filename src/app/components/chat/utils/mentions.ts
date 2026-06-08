import type { MentionToken } from '../types';

export function normalizeMentionTokens(tokens: MentionToken[], textLength: number) {
  return tokens
    .filter((token) => token.start >= 0 && token.end > token.start && token.end <= textLength)
    .sort((left, right) => left.start - right.start);
}

export function findMentionContainingCursor(cursor: number, tokens: MentionToken[]) {
  return tokens.find((token) => cursor > token.start && cursor < token.end);
}

export function findMentionForBackspace(cursor: number, tokens: MentionToken[]) {
  if (cursor <= 0) return undefined;
  return tokens.find((token) => cursor > token.start && cursor <= token.end);
}

export function isCursorBeforeMention(cursor: number, tokens: MentionToken[]) {
  return tokens.some((token) => cursor >= token.start && cursor < token.end);
}

export function normalizeSelectionAroundMentions(start: number, end: number, tokens: MentionToken[]) {
  if (start === end) {
    const range = findMentionContainingCursor(start, tokens);
    if (!range) return undefined;
    const nextCursor = start - range.start < range.end - start ? range.start : range.end;
    return { start: nextCursor, end: nextCursor };
  }

  return expandSelectionToMentionEdges(start, end, tokens);
}

export function expandSelectionToMentionEdges(start: number, end: number, tokens: MentionToken[]) {
  let nextStart = start;
  let nextEnd = end;

  tokens.forEach((range) => {
    const overlaps = nextStart < range.end && nextEnd > range.start;
    if (!overlaps) return;
    nextStart = Math.min(nextStart, range.start);
    nextEnd = Math.max(nextEnd, range.end);
  });

  return { start: nextStart, end: nextEnd };
}

export function getMentionNavigationCursor(
  start: number,
  end: number,
  key: 'ArrowLeft' | 'ArrowRight',
  tokens: MentionToken[],
) {
  if (start !== end) return undefined;

  if (key === 'ArrowLeft') {
    const inside = tokens.find((range) => start > range.start && start <= range.end);
    if (inside) return inside.start;
    return undefined;
  }

  const inside = tokens.find((range) => start >= range.start && start < range.end);
  if (inside) return inside.end;
  return undefined;
}

export function isMentionTrigger(text: string, cursor: number) {
  const beforeCursor = text.slice(0, cursor);
  return beforeCursor.endsWith('@') && isMentionBoundary(beforeCursor[beforeCursor.length - 2]);
}

export function insertMentionToken(text: string, cursor: number, agentName: string) {
  const beforeCursor = text.slice(0, cursor);
  const afterCursor = text.slice(cursor);
  const hasActiveTrigger = beforeCursor.endsWith('@') && isMentionBoundary(beforeCursor[beforeCursor.length - 2]);
  const prefix = hasActiveTrigger ? beforeCursor.slice(0, -1) : beforeCursor;
  const mentionText = `@${agentName} `;
  const start = prefix.length;
  const end = start + mentionText.length;
  return {
    text: `${prefix}${mentionText}${afterCursor}`,
    start,
    end,
  };
}

export function isMentionBoundary(char: string | undefined) {
  return !char || /\s|[，。！？、；：,.!?;:()[\]{}"'`]/.test(char);
}

export function updateMentionTokens(previousText: string, nextText: string, tokens: MentionToken[]) {
  const change = diffTextChange(previousText, nextText);
  const removedLength = change.previousEnd - change.start;
  const insertedLength = change.nextEnd - change.start;
  const delta = insertedLength - removedLength;
  const isInsertion = removedLength === 0 && insertedLength > 0;

  return tokens.flatMap((token) => {
    if (token.end <= change.start) return [token];
    if (isInsertion && token.end === change.start) return [token];
    if (isInsertion && token.start >= change.start) {
      return [{ ...token, start: token.start + delta, end: token.end + delta }];
    }
    if (!isInsertion && token.start >= change.previousEnd) {
      return [{ ...token, start: token.start + delta, end: token.end + delta }];
    }
    return [];
  });
}

export function diffTextChange(previousText: string, nextText: string) {
  let start = 0;
  while (
    start < previousText.length &&
    start < nextText.length &&
    previousText[start] === nextText[start]
  ) {
    start += 1;
  }

  let previousEnd = previousText.length;
  let nextEnd = nextText.length;
  while (
    previousEnd > start &&
    nextEnd > start &&
    previousText[previousEnd - 1] === nextText[nextEnd - 1]
  ) {
    previousEnd -= 1;
    nextEnd -= 1;
  }

  return { start, previousEnd, nextEnd };
}
