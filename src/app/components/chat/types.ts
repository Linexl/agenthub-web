import type { AgentRunView, LocalTurn, ChatAttachment } from '../../types';

export type AttachmentDraft = {
  localId: string;
  fileName: string;
  size: number;
  mimeType: string;
  objectUrl?: string;
  conversationId?: string;
  uploaded?: ChatAttachment;
  progress: number;
  status: 'uploading' | 'uploaded' | 'error';
  error?: string;
};

export type MentionToken = {
  id: string;
  agentId: string;
  start: number;
  end: number;
};

export type PendingPermissionItem = {
  turn: LocalTurn;
  run: AgentRunView;
  permission: AgentRunView['permissions'][number];
};

export type QuoteDraft = {
  id: string;
  source: string;
  text: string;
};
