import { useLayoutEffect, useState } from 'react';
import type { ChatSession } from '../../../types';

export function useSessionTitleEditing({
  session,
  onRenameSession,
}: {
  session?: ChatSession;
  onRenameSession: (sessionId: string, title: string) => void;
}) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');

  useLayoutEffect(() => {
    setEditingTitle(false);
    setDraftTitle(session?.title || '');
  }, [session?.id, session?.title]);

  function startTitleEditing() {
    if (!session || session.id === 'draft_new_session' || session.id.startsWith('pending_')) return;
    setDraftTitle(session.title);
    setEditingTitle(true);
  }

  function commitTitleEditing() {
    if (!session) return;
    const nextTitle = draftTitle.trim().replace(/\s+/g, ' ');
    if (nextTitle) onRenameSession(session.id, nextTitle);
    setDraftTitle(nextTitle || session.title);
    setEditingTitle(false);
  }

  function cancelTitleEditing() {
    setDraftTitle(session?.title || '');
    setEditingTitle(false);
  }

  return {
    editingTitle,
    draftTitle,
    setDraftTitle,
    startTitleEditing,
    commitTitleEditing,
    cancelTitleEditing,
  };
}
