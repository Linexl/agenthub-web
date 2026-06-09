import { Save } from 'lucide-react';
import type { WorkspaceFileContent } from '../../types';

type EditorState = {
  path?: string;
  content: string;
  originalContent: string;
  dirty: boolean;
  saving: boolean;
  loading: boolean;
  error?: string;
  file?: WorkspaceFileContent;
};

export function EditTab({
  editor,
  onContentChange,
  onSave,
}: {
  editor: EditorState;
  onContentChange: (content: string) => void;
  onSave: () => void;
}) {
  if (!editor.path) return <Empty text="请先在“文件”中选择要编辑的文件" />;
  if (editor.loading) return <Empty text="正在读取文件..." />;
  if (editor.error) return <Empty text={editor.error} danger />;
  if (!editor.file) return <Empty text="文件未加载" />;
  if (!editor.file.editable) {
    return <Empty text={editor.file.binary ? '二进制文件不可编辑' : '该文件超过大小限制，不可编辑'} path={editor.path} />;
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{editor.file.name}</div>
          <div className="truncate font-mono text-[11px] text-muted-foreground">{editor.path}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className={`text-xs ${editor.dirty ? 'text-amber-600' : 'text-muted-foreground'}`}>
            {editor.dirty ? '未保存' : '已保存'}
          </span>
          <button
            type="button"
            disabled={!editor.dirty || editor.saving}
            onClick={onSave}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-500 px-3 text-xs font-medium text-white transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" />
            {editor.saving ? '保存中' : '保存'}
          </button>
        </div>
      </div>
      <textarea
        value={editor.content}
        onChange={(event) => onContentChange(event.target.value)}
        spellCheck={false}
        className="min-h-0 flex-1 resize-none border-0 bg-[#0d1117] p-4 font-mono text-xs leading-relaxed text-slate-100 outline-none"
      />
    </div>
  );
}

function Empty({ text, path, danger }: { text: string; path?: string; danger?: boolean }) {
  return (
    <div className="flex h-full items-center justify-center p-6 text-center">
      <div>
        <div className={`text-sm ${danger ? 'text-red-600' : 'text-muted-foreground'}`}>{text}</div>
        {path ? <div className="mt-2 break-all font-mono text-xs text-muted-foreground">{path}</div> : null}
      </div>
    </div>
  );
}
