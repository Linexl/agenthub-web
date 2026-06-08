import type { AttachmentDraft } from '../types';
import { createLocalId } from './id';

export function createUploadingDraft(localId: string, conversationId: string, file: File): AttachmentDraft {
  return {
    localId,
    conversationId,
    fileName: file.name,
    size: file.size,
    mimeType: file.type || 'application/octet-stream',
    objectUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
    progress: 0,
    status: 'uploading',
  };
}

export function createFailedDraft(file: File, error: string): AttachmentDraft {
  return {
    localId: createLocalId('att'),
    fileName: file.name,
    size: file.size,
    mimeType: file.type || 'application/octet-stream',
    objectUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
    progress: 0,
    status: 'error',
    error,
  };
}

export function formatFileSize(size: number) {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  if (size >= 1024) return `${Math.ceil(size / 1024)} KB`;
  return `${size} B`;
}
