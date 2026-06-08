import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatAttachment, ChatSession } from '../../../types';
import type { AttachmentDraft } from '../types';
import { createFailedDraft, createUploadingDraft } from '../utils/attachments';
import { createLocalId } from '../utils/id';

export function useAttachmentDrafts({
  connected,
  running,
  onEnsureUploadSession,
  onUploadAttachment,
  onDeleteAttachment,
}: {
  connected: boolean;
  running: boolean;
  onEnsureUploadSession: () => Promise<ChatSession>;
  onUploadAttachment: (
    conversationId: string,
    turnId: string,
    file: File,
    onProgress: (progress: number) => void,
  ) => Promise<ChatAttachment>;
  onDeleteAttachment: (conversationId: string, attachment: ChatAttachment) => Promise<void>;
}) {
  const [attachmentDrafts, setAttachmentDrafts] = useState<AttachmentDraft[]>([]);
  const attachmentDraftsRef = useRef<AttachmentDraft[]>([]);
  const uploadTurnIdRef = useRef('');

  const uploadedAttachments = useMemo(
    () => attachmentDrafts.flatMap((item) => item.uploaded ? [item.uploaded] : []),
    [attachmentDrafts],
  );
  const uploading = attachmentDrafts.some((item) => item.status === 'uploading');
  const hasAttachmentError = attachmentDrafts.some((item) => item.status === 'error');

  useEffect(() => {
    attachmentDraftsRef.current = attachmentDrafts;
  }, [attachmentDrafts]);

  useEffect(() => {
    return () => revokeDraftObjectUrls(attachmentDraftsRef.current);
  }, []);

  async function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length || !connected || running) return;

    const turnId = uploadTurnIdRef.current || createLocalId('turn');
    uploadTurnIdRef.current = turnId;

    let uploadSession: ChatSession;
    try {
      uploadSession = await onEnsureUploadSession();
    } catch (error) {
      const message = error instanceof Error ? error.message : '创建会话失败';
      setAttachmentDrafts((current) => [
        ...current,
        ...files.map((file) => createFailedDraft(file, message)),
      ]);
      return;
    }

    for (const file of files) {
      const localId = createLocalId('att');
      const draft = createUploadingDraft(localId, uploadSession.id, file);
      setAttachmentDrafts((current) => [...current, draft]);
      onUploadAttachment(uploadSession.id, turnId, file, (progress) => {
        setAttachmentDrafts((current) =>
          current.map((item) => item.localId === localId ? { ...item, progress } : item),
        );
      })
        .then((attachment) => {
          setAttachmentDrafts((current) =>
            current.map((item) =>
              item.localId === localId
                ? { ...item, uploaded: attachment, progress: 100, status: 'uploaded' }
                : item,
            ),
          );
        })
        .catch((error) => {
          setAttachmentDrafts((current) =>
            current.map((item) =>
              item.localId === localId
                ? {
                    ...item,
                    progress: 0,
                    status: 'error',
                    error: error instanceof Error ? error.message : '上传失败',
                  }
                : item,
            ),
          );
        });
    }
  }

  function removeAttachment(draft: AttachmentDraft) {
    if (draft.objectUrl) URL.revokeObjectURL(draft.objectUrl);
    setAttachmentDrafts((current) => current.filter((item) => item.localId !== draft.localId));
    if (draft.uploaded && draft.conversationId) {
      onDeleteAttachment(draft.conversationId, draft.uploaded);
    }
  }

  function clearAttachmentDrafts() {
    revokeDraftObjectUrls(attachmentDraftsRef.current);
    setAttachmentDrafts([]);
    uploadTurnIdRef.current = '';
  }

  return {
    attachmentDrafts,
    uploadedAttachments,
    uploading,
    hasAttachmentError,
    uploadTurnIdRef,
    handleFileInputChange,
    removeAttachment,
    clearAttachmentDrafts,
  };
}

function revokeDraftObjectUrls(drafts: AttachmentDraft[]) {
  drafts.forEach((item) => {
    if (item.objectUrl) URL.revokeObjectURL(item.objectUrl);
  });
}
