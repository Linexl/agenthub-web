import { ChangeEvent, KeyboardEvent, SyntheticEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { MentionableAgent } from '../../../types';
import type { MentionToken } from '../types';
import { createLocalId } from '../utils/id';
import {
  expandSelectionToMentionEdges,
  findMentionForBackspace,
  getMentionNavigationCursor,
  insertMentionToken,
  isCursorBeforeMention,
  isMentionTrigger,
  normalizeSelectionAroundMentions,
  updateMentionTokens,
} from '../utils/mentions';

export function useMentionInput({
  mentionableAgents,
}: {
  mentionableAgents: MentionableAgent[];
}) {
  const [prompt, setPrompt] = useState('');
  const [mentionTokens, setMentionTokens] = useState<MentionToken[]>([]);
  const [mentionPickerOpen, setMentionPickerOpen] = useState(false);
  const [mentionActiveIndex, setMentionActiveIndex] = useState(-1);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const promptHighlightRef = useRef<HTMLDivElement | null>(null);
  const skipNextPromptSelectRef = useRef(false);

  const mentionedAgentIds = useMemo(
    () => Array.from(new Set(mentionTokens.map((token) => token.agentId))),
    [mentionTokens],
  );
  const availableMentionAgents = useMemo(
    () => mentionableAgents.filter((agent) => !mentionedAgentIds.includes(agent.id)),
    [mentionableAgents, mentionedAgentIds],
  );

  useEffect(() => {
    if (!mentionPickerOpen) return;
    setMentionActiveIndex(-1);
  }, [availableMentionAgents.length, mentionPickerOpen]);

  useEffect(() => {
    if (!mentionPickerOpen) return;

    function handleWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (event.isComposing) return;
      handleMentionPickerKeyboardEvent(event);
    }

    window.addEventListener('keydown', handleWindowKeyDown, true);
    return () => window.removeEventListener('keydown', handleWindowKeyDown, true);
  }, [availableMentionAgents, mentionActiveIndex, mentionPickerOpen]);

  function handlePromptKeyDown(event: KeyboardEvent<HTMLTextAreaElement>, onSubmit: () => void) {
    if (mentionPickerOpen && event.key === 'Escape') {
      event.preventDefault();
      setMentionPickerOpen(false);
      return;
    }
    if (event.nativeEvent.isComposing) return;
    if (handleMentionPickerKeyboardEvent(event)) return;
    if (handleMentionKeyDown(event)) return;
    if (event.key !== 'Enter' || event.shiftKey) return;
    event.preventDefault();
    onSubmit();
  }

  function handleMentionPickerKeyboardEvent(event: Pick<KeyboardEvent<HTMLTextAreaElement> | globalThis.KeyboardEvent, 'key' | 'preventDefault' | 'stopPropagation'>) {
    if (!mentionPickerOpen) return false;
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter' && event.key !== 'Escape') return false;

    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      setMentionPickerOpen(false);
      return true;
    }

    if (availableMentionAgents.length === 0) return true;

    if (event.key === 'Enter') {
      addMention(availableMentionAgents[Math.max(0, Math.min(mentionActiveIndex, availableMentionAgents.length - 1))]);
      return true;
    }

    const direction = event.key === 'ArrowDown' ? 1 : -1;
    setMentionActiveIndex((current) => {
      if (current < 0) return direction > 0 ? 0 : availableMentionAgents.length - 1;
      const next = current + direction;
      if (next < 0) return availableMentionAgents.length - 1;
      if (next >= availableMentionAgents.length) return 0;
      return next;
    });
    return true;
  }

  function handleMentionKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const textarea = event.currentTarget;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    if ((event.key === 'Backspace' || event.key === 'Delete') && start !== end) {
      const adjusted = expandSelectionToMentionEdges(start, end, mentionTokens);
      if (adjusted.start !== start || adjusted.end !== end) {
        event.preventDefault();
        replacePromptRange(adjusted.start, adjusted.end, '');
        return true;
      }
      return false;
    }

    if (event.key === 'Backspace') {
      const mention = findMentionForBackspace(start, mentionTokens);
      if (!mention) return false;
      event.preventDefault();
      replacePromptRange(mention.start, mention.end, '');
      return true;
    }

    if (event.key === 'Delete') {
      if (!isCursorBeforeMention(start, mentionTokens)) return false;
      event.preventDefault();
      return true;
    }

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const nextCursor = getMentionNavigationCursor(start, end, event.key, mentionTokens);
      if (nextCursor === undefined) return false;
      event.preventDefault();
      setPromptCursor(nextCursor);
      return true;
    }

    return false;
  }

  function handlePromptChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const nextPrompt = event.target.value;
    setMentionTokens((current) => updateMentionTokens(prompt, nextPrompt, current));
    setPrompt(nextPrompt);
    const cursor = event.target.selectionStart;
    if (isMentionTrigger(nextPrompt, cursor)) {
      setMentionActiveIndex(-1);
      setMentionPickerOpen(true);
    }
  }

  function handlePromptScroll() {
    if (!promptHighlightRef.current || !promptTextareaRef.current) return;
    promptHighlightRef.current.scrollTop = promptTextareaRef.current.scrollTop;
    promptHighlightRef.current.scrollLeft = promptTextareaRef.current.scrollLeft;
  }

  function handlePromptSelect(event: SyntheticEvent<HTMLTextAreaElement>) {
    if (skipNextPromptSelectRef.current) {
      skipNextPromptSelectRef.current = false;
      return;
    }
    const textarea = event.currentTarget;
    const adjusted = normalizeSelectionAroundMentions(
      textarea.selectionStart,
      textarea.selectionEnd,
      mentionTokens,
    );
    if (!adjusted || (adjusted.start === textarea.selectionStart && adjusted.end === textarea.selectionEnd)) return;
    requestAnimationFrame(() => {
      promptTextareaRef.current?.setSelectionRange(adjusted.start, adjusted.end);
    });
  }

  function addMention(agent: MentionableAgent) {
    setMentionPickerOpen(false);
    const cursor = promptTextareaRef.current?.selectionStart ?? prompt.length;
    const insertion = insertMentionToken(prompt, cursor, agent.name);
    const nextPrompt = insertion.text;
    const nextCursorPosition = insertion.end;
    const shiftedTokens = updateMentionTokens(prompt, nextPrompt, mentionTokens);
    setMentionTokens([
      ...shiftedTokens,
      {
        id: createLocalId('mention'),
        agentId: agent.id,
        start: insertion.start,
        end: insertion.end,
      },
    ]);
    setPrompt(nextPrompt);
    requestAnimationFrame(() => {
      promptTextareaRef.current?.focus();
      skipNextPromptSelectRef.current = true;
      promptTextareaRef.current?.setSelectionRange(nextCursorPosition, nextCursorPosition);
    });
  }

  function insertEmoji(emoji: string) {
    const textarea = promptTextareaRef.current;
    if (!textarea) {
      setMentionTokens((current) => updateMentionTokens(prompt, `${prompt}${emoji}`, current));
      setPrompt((current) => `${current}${emoji}`);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const nextPrompt = `${prompt.slice(0, start)}${emoji}${prompt.slice(end)}`;
    setMentionTokens((current) => updateMentionTokens(prompt, nextPrompt, current));
    setPrompt(nextPrompt);

    requestAnimationFrame(() => {
      textarea.focus();
      const nextCursorPosition = start + emoji.length;
      textarea.setSelectionRange(nextCursorPosition, nextCursorPosition);
    });
  }

  function replacePromptRange(start: number, end: number, replacement: string) {
    const nextPrompt = `${prompt.slice(0, start)}${replacement}${prompt.slice(end)}`;
    const nextCursor = start + replacement.length;
    setMentionTokens((current) => updateMentionTokens(prompt, nextPrompt, current));
    setPrompt(nextPrompt);
    requestAnimationFrame(() => setPromptCursor(nextCursor));
  }

  function setPromptCursor(cursor: number) {
    promptTextareaRef.current?.focus();
    skipNextPromptSelectRef.current = true;
    promptTextareaRef.current?.setSelectionRange(cursor, cursor);
  }

  function clearPrompt() {
    setPrompt('');
    setMentionTokens([]);
    setMentionPickerOpen(false);
  }

  return {
    prompt,
    mentionTokens,
    mentionPickerOpen,
    setMentionPickerOpen,
    mentionActiveIndex,
    setMentionActiveIndex,
    mentionedAgentIds,
    availableMentionAgents,
    promptTextareaRef,
    promptHighlightRef,
    handlePromptKeyDown,
    handlePromptChange,
    handlePromptScroll,
    handlePromptSelect,
    addMention,
    insertEmoji,
    clearPrompt,
  };
}
