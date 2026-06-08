import { FileText, X } from 'lucide-react';
import type { AttachmentDraft } from './types';
import { formatFileSize } from './utils/attachments';

export function AttachmentDraftCard({
  draft,
  onRemove,
}: {
  draft: AttachmentDraft;
  onRemove: () => void;
}) {
  const isImage = draft.mimeType.startsWith('image/');
  const statusLabel =
    draft.status === 'uploading'
      ? `上传中 ${draft.progress}%`
      : draft.status === 'error'
        ? draft.error || '上传失败'
        : '已上传';

  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-background p-2">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
        {isImage && draft.objectUrl ? (
          <img src={draft.objectUrl} alt={draft.fileName} className="h-full w-full object-cover" />
        ) : (
          <FileText className="h-5 w-5 text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{draft.fileName}</div>
        <div className={`mt-0.5 truncate text-xs ${draft.status === 'error' ? 'text-red-600' : 'text-muted-foreground'}`}>
          {formatFileSize(draft.size)} · {statusLabel}
        </div>
        {draft.status === 'uploading' ? (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-blue-500 transition-all" style={{ width: `${draft.progress}%` }} />
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        title="删除附件"
        aria-label="删除附件"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
