import { useLayoutEffect, useRef } from 'react';
import type { ChatSession } from '../../../types';

export function useChatScroll({
  session,
}: {
  session?: ChatSession;
}) {
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const previousSessionIdRef = useRef<string | undefined>();
  const shouldStickToBottomRef = useRef(true);

  useLayoutEffect(() => {
    const scrollElement = messagesScrollRef.current;
    const contentElement = scrollElement?.firstElementChild;
    if (!scrollElement || !(contentElement instanceof HTMLElement) || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      if (!shouldStickToBottomRef.current) return;
      requestAnimationFrame(() => {
        scrollElement.scrollTop = scrollElement.scrollHeight;
      });
    });
    observer.observe(contentElement);

    return () => observer.disconnect();
  }, [session?.id]);

  useLayoutEffect(() => {
    const scrollElement = messagesScrollRef.current;
    if (!scrollElement) return;

    const sessionChanged = previousSessionIdRef.current !== session?.id;
    previousSessionIdRef.current = session?.id;

    if (sessionChanged || shouldStickToBottomRef.current) {
      requestAnimationFrame(() => {
        scrollElement.scrollTop = scrollElement.scrollHeight;
        shouldStickToBottomRef.current = true;
      });
    }
  }, [session?.id, session?.updatedAt, session?.turns.length]);

  function handleMessagesScroll() {
    const scrollElement = messagesScrollRef.current;
    if (!scrollElement) return;
    const distanceToBottom = scrollElement.scrollHeight - scrollElement.scrollTop - scrollElement.clientHeight;
    shouldStickToBottomRef.current = distanceToBottom < 120;
  }

  return {
    messagesScrollRef,
    handleMessagesScroll,
  };
}
