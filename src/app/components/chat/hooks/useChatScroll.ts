import { useLayoutEffect, useRef } from 'react';
import type { ChatSession } from '../../../types';

export function useChatScroll({
  session,
  messageScrollTop,
  onMessageScrollPositionChange,
}: {
  session?: ChatSession;
  messageScrollTop?: number;
  onMessageScrollPositionChange: (sessionId: string, scrollTop: number) => void;
}) {
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const previousSessionIdRef = useRef<string | undefined>();
  const shouldStickToBottomRef = useRef(true);
  const scrollSaveFrameRef = useRef<number | undefined>();

  useLayoutEffect(() => {
    return () => {
      if (scrollSaveFrameRef.current) window.cancelAnimationFrame(scrollSaveFrameRef.current);
    };
  }, []);

  useLayoutEffect(() => {
    const scrollElement = messagesScrollRef.current;
    if (!scrollElement) return;

    const sessionChanged = previousSessionIdRef.current !== session?.id;
    previousSessionIdRef.current = session?.id;

    if (sessionChanged || shouldStickToBottomRef.current) {
      requestAnimationFrame(() => {
        if (sessionChanged && messageScrollTop !== undefined) {
          scrollElement.scrollTop = Math.min(
            messageScrollTop,
            Math.max(0, scrollElement.scrollHeight - scrollElement.clientHeight),
          );
          const distanceToBottom = scrollElement.scrollHeight - scrollElement.scrollTop - scrollElement.clientHeight;
          shouldStickToBottomRef.current = distanceToBottom < 120;
          return;
        }

        scrollElement.scrollTop = scrollElement.scrollHeight;
        shouldStickToBottomRef.current = true;
      });
    }
  }, [messageScrollTop, session?.id, session?.updatedAt, session?.turns.length]);

  function handleMessagesScroll() {
    const scrollElement = messagesScrollRef.current;
    if (!scrollElement) return;
    const distanceToBottom = scrollElement.scrollHeight - scrollElement.scrollTop - scrollElement.clientHeight;
    shouldStickToBottomRef.current = distanceToBottom < 120;
    const sessionId = session?.id;
    if (!sessionId || sessionId === 'draft_new_session' || sessionId.startsWith('pending_')) return;
    if (scrollSaveFrameRef.current) window.cancelAnimationFrame(scrollSaveFrameRef.current);
    scrollSaveFrameRef.current = window.requestAnimationFrame(() => {
      scrollSaveFrameRef.current = undefined;
      onMessageScrollPositionChange(sessionId, scrollElement.scrollTop);
    });
  }

  return {
    messagesScrollRef,
    handleMessagesScroll,
  };
}
