import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Clock, Code2, Eye, FileText, GitCompare, RefreshCcw } from 'lucide-react';
import {
  readWorkspaceFile,
  requestWorkspaceDiff,
  requestWorkspaceSummary,
  requestWorkspaceTree,
  requestWorkspaceVersions,
  rollbackWorkspaceVersion,
  saveWorkspaceFile,
} from '../api';
import type {
  ChatSession,
  RightPanelState,
  RightPanelTab,
  SettingsState,
  WorkspaceDiffResponse,
  WorkspaceFileContent,
  WorkspaceSummaryResponse,
  WorkspaceTreeResponse,
  WorkspaceVersionsResponse,
} from '../types';
import { DiffTab } from './right-panel/DiffTab';
import { EditTab } from './right-panel/EditTab';
import { EventsTab } from './right-panel/EventsTab';
import { FilesTab } from './right-panel/FilesTab';
import { HistoryTab } from './right-panel/HistoryTab';
import { PreviewTab } from './right-panel/PreviewTab';

type RightPanelProps = {
  session?: ChatSession;
  settings: SettingsState;
  state: RightPanelState;
  onStateChange: (patch: Partial<RightPanelState>) => void;
};

type EditorState = {
  path?: string;
  content: string;
  originalContent: string;
  loadedVersionId?: string;
  loadedUpdatedAt?: string;
  dirty: boolean;
  saving: boolean;
  loading: boolean;
  error?: string;
  file?: WorkspaceFileContent;
};

const baseTabs: Array<[RightPanelTab, typeof Eye, string]> = [
  ['preview', Eye, '预览'],
  ['diff', GitCompare, 'Diff'],
  ['edit', Code2, '编辑'],
  ['files', FileText, '文件'],
  ['history', Clock, '历史'],
];

const debugTabs: Array<[RightPanelTab, typeof Eye, string]> = [
  ['events', Activity, '事件'],
];

export function RightPanel({ session, settings, state, onStateChange }: RightPanelProps) {
  const conversationId = session?.id && isPersistedConversationId(session.id) ? session.id : '';
  const [summary, setSummary] = useState<WorkspaceSummaryResponse | null>(null);
  const [tree, setTree] = useState<WorkspaceTreeResponse | null>(null);
  const [diff, setDiff] = useState<WorkspaceDiffResponse | null>(null);
  const [versions, setVersions] = useState<WorkspaceVersionsResponse | null>(null);
  const [loading, setLoading] = useState({ summary: false, tree: false, diff: false, versions: false });
  const [error, setError] = useState('');
  const previousConversationIdRef = useRef(conversationId);
  const [editor, setEditor] = useState<EditorState>({
    content: '',
    originalContent: '',
    dirty: false,
    saving: false,
    loading: false,
  });
  const visibleTabs = useMemo(
    () => settings.debugMode ? [...baseTabs, ...debugTabs] : baseTabs,
    [settings.debugMode],
  );
  const panelWidth = visibleTabs.length * 80;

  const previewPath = state.previewFilePath || '';
  const editPath = state.editFilePath || '';
  const activeDiffPath = state.activeFilePath || '';
  const activePath =
    state.activeTab === 'preview' ? previewPath :
      state.activeTab === 'diff' ? activeDiffPath :
        state.activeTab === 'edit' ? editPath :
          state.activeTab === 'history' ? state.artifactHistoryFilterPath || '' : '';

  const loadSummary = useCallback(async () => {
    if (!conversationId) return;
    const requestConversationId = conversationId;
    setLoading((current) => ({ ...current, summary: true }));
    try {
      const response = await requestWorkspaceSummary(settings, requestConversationId);
      if (previousConversationIdRef.current !== requestConversationId) return;
      setSummary(response);
      setError('');
    } catch (loadError) {
      if (previousConversationIdRef.current !== requestConversationId) return;
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      if (previousConversationIdRef.current !== requestConversationId) return;
      setLoading((current) => ({ ...current, summary: false }));
    }
  }, [conversationId, settings]);

  const loadTree = useCallback(async () => {
    if (!conversationId) return;
    const requestConversationId = conversationId;
    setLoading((current) => ({ ...current, tree: true }));
    try {
      const response = await requestWorkspaceTree(settings, requestConversationId);
      if (previousConversationIdRef.current !== requestConversationId) return;
      setTree(response);
      setError('');
    } catch (loadError) {
      if (previousConversationIdRef.current !== requestConversationId) return;
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      if (previousConversationIdRef.current !== requestConversationId) return;
      setLoading((current) => ({ ...current, tree: false }));
    }
  }, [conversationId, settings]);

  const loadDiff = useCallback(async () => {
    if (!conversationId) return;
    const requestConversationId = conversationId;
    setLoading((current) => ({ ...current, diff: true }));
    try {
      const response = await requestWorkspaceDiff(settings, requestConversationId, {
        baseVersionId: state.activeBaseVersionId,
        targetVersionId: state.activeTargetVersionId,
      });
      if (previousConversationIdRef.current !== requestConversationId) return;
      setDiff(response);
      setError('');
    } catch {
      if (previousConversationIdRef.current !== requestConversationId) return;
      setDiff(null);
      setError('');
    } finally {
      if (previousConversationIdRef.current !== requestConversationId) return;
      setLoading((current) => ({ ...current, diff: false }));
    }
  }, [conversationId, settings, state.activeBaseVersionId, state.activeTargetVersionId]);

  const loadVersions = useCallback(async () => {
    if (!conversationId) return;
    const requestConversationId = conversationId;
    setLoading((current) => ({ ...current, versions: true }));
    try {
      const response = await requestWorkspaceVersions(settings, requestConversationId, state.artifactHistoryFilterPath);
      if (previousConversationIdRef.current !== requestConversationId) return;
      setVersions(response);
      setError('');
    } catch (loadError) {
      if (previousConversationIdRef.current !== requestConversationId) return;
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      if (previousConversationIdRef.current !== requestConversationId) return;
      setLoading((current) => ({ ...current, versions: false }));
    }
  }, [conversationId, settings, state.artifactHistoryFilterPath]);

  const refreshWorkspace = useCallback(async () => {
    await Promise.all([loadSummary(), loadTree(), loadDiff(), loadVersions()]);
  }, [loadDiff, loadSummary, loadTree, loadVersions]);

  useEffect(() => {
    if (previousConversationIdRef.current === conversationId) return;
    previousConversationIdRef.current = conversationId;
    setSummary(null);
    setTree(null);
    setDiff(null);
    setVersions(null);
    setLoading({ summary: false, tree: false, diff: false, versions: false });
    setError('');
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId) return;
    void refreshWorkspace();
  }, [conversationId, refreshWorkspace]);

  useEffect(() => {
    if (visibleTabs.some(([value]) => value === state.activeTab)) return;
    onStateChange({
      activeTab: 'preview',
      activeBaseVersionId: undefined,
      activeTargetVersionId: undefined,
    });
  }, [onStateChange, state.activeTab, visibleTabs]);

  useEffect(() => {
    if (!conversationId || !session?.filesUpdatedAt) return;
    void refreshWorkspace();
  }, [conversationId, refreshWorkspace, session?.filesUpdatedAt]);

  useEffect(() => {
    if (state.activeTab === 'diff') void loadDiff();
  }, [loadDiff, state.activeTab]);

  useEffect(() => {
    if (state.activeTab === 'history') void loadVersions();
  }, [loadVersions, state.activeTab]);

  useEffect(() => {
    if (!conversationId || !editPath) {
      setEditor({
        content: '',
        originalContent: '',
        dirty: false,
        saving: false,
        loading: false,
      });
      return;
    }
    if (editor.path === editPath) return;
    setEditor((current) => ({
      ...current,
      path: editPath,
      content: '',
      originalContent: '',
      dirty: false,
      loading: true,
      error: undefined,
      file: undefined,
    }));
    readWorkspaceFile(settings, conversationId, editPath)
      .then((response) => {
        setEditor({
          path: response.file.path,
          content: response.file.content,
          originalContent: response.file.content,
          loadedVersionId: response.file.versionId,
          loadedUpdatedAt: response.file.updatedAt,
          dirty: false,
          saving: false,
          loading: false,
          file: response.file,
        });
      })
      .catch(() => {
        setEditor({
          path: editPath,
          content: '',
          originalContent: '',
          dirty: false,
          saving: false,
          loading: false,
        });
      });
  }, [conversationId, editPath, editor.file, editor.path, settings]);

  const contextTitle = activePath || '当前工作区';
  const hasSession = Boolean(conversationId);

  async function saveEditor(nextContent?: string) {
    const content = nextContent ?? editor.content;
    const dirty = content !== editor.originalContent;
    if (!conversationId || !editor.path || !dirty || editor.saving) return;
    setEditor((current) => ({ ...current, saving: true, error: undefined }));
    try {
      const response = await saveWorkspaceFile(settings, conversationId, {
        path: editor.path,
        content,
        message: `更新 ${editor.path}`,
        baseVersionId: editor.loadedVersionId,
        baseUpdatedAt: editor.loadedUpdatedAt,
      });
      setEditor((current) => ({
        ...current,
        content,
        originalContent: content,
        dirty: false,
        saving: false,
        loadedVersionId: response.version?.id || current.loadedVersionId,
        loadedUpdatedAt: response.updatedAt,
      }));
      await refreshWorkspace();
    } catch (saveError) {
      setEditor((current) => ({
        ...current,
        saving: false,
        error: saveError instanceof Error ? saveError.message : String(saveError),
      }));
    }
  }

  async function rollback(versionId: string) {
    if (!conversationId) return;
    const ok = window.confirm('将恢复工作区到该历史版本，并生成一个新的版本记录。');
    if (!ok) return;
    try {
      await rollbackWorkspaceVersion(settings, conversationId, versionId);
      setEditor((current) => ({ ...current, file: undefined, dirty: false }));
      await refreshWorkspace();
    } catch (rollbackError) {
      setError(rollbackError instanceof Error ? rollbackError.message : String(rollbackError));
    }
  }

  const summaryText = useMemo(() => {
    const data = summary?.summary;
    if (!data) return '暂无变更摘要';
    return `${data.filesChanged} 个文件，+${data.additions} -${data.deletions}`;
  }, [summary]);

  return (
    <aside
      className="flex h-screen shrink-0 flex-col border-l border-border bg-card"
      style={{ width: panelWidth }}
    >
      {settings.debugMode ? (
        <div className="flex h-16 shrink-0 flex-col justify-center border-b border-border px-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{contextTitle}</div>
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span>当前版本：{summary?.currentVersionLabel || '未初始化'}</span>
                <span>{summaryText}</span>
                {summary?.hasUncommittedChanges ? <span className="text-amber-600">存在未记录变更</span> : null}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void refreshWorkspace()}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              title="刷新工作区"
              aria-label="刷新工作区"
            >
              <RefreshCcw className={`h-4 w-4 ${Object.values(loading).some(Boolean) ? 'animate-spin' : ''}`} />
            </button>
          </div>
          {error ? <div className="mt-1 truncate text-xs text-red-600">{error}</div> : null}
        </div>
      ) : null}

      <div className="h-[48px] shrink-0 px-3 pb-1 pt-1.5">
        <div
          className="grid h-full gap-1 rounded-lg bg-muted/60 p-1"
          style={{ gridTemplateColumns: `repeat(${visibleTabs.length}, minmax(0, 1fr))` }}
        >
          {visibleTabs.map(([value, Icon, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => onStateChange({ activeTab: value })}
              className={`flex h-full min-w-0 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-medium transition-colors ${
                state.activeTab === value
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-background/60 hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="min-w-0 truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        {!hasSession ? (
          <EmptyState text="请先创建或选择会话" />
        ) : state.activeTab === 'preview' ? (
          <PreviewTab
            conversationId={conversationId}
            settings={settings}
            path={previewPath}
          />
        ) : state.activeTab === 'diff' ? (
          <DiffTab diff={diff} loading={loading.diff} activeFilePath={activeDiffPath} />
        ) : state.activeTab === 'edit' ? (
          <EditTab
            editor={editor}
            onContentChange={(content) =>
              setEditor((current) => ({
                ...current,
                content,
                dirty: content !== current.originalContent,
              }))
            }
            onSave={(content) => void saveEditor(content)}
          />
        ) : state.activeTab === 'files' ? (
          <FilesTab
            tree={tree}
            loading={loading.tree}
            onOpenFile={(path) => onStateChange({
              editFilePath: path,
              activeTab: 'edit',
              activeBaseVersionId: undefined,
              activeTargetVersionId: undefined,
            })}
            onPreviewFile={(path) => onStateChange({
              previewFilePath: path,
              activeTab: 'preview',
              activeBaseVersionId: undefined,
              activeTargetVersionId: undefined,
            })}
            onDiffFile={(path) => onStateChange({
              activeFilePath: path,
              activeTab: 'diff',
              activeBaseVersionId: undefined,
              activeTargetVersionId: undefined,
            })}
          />
        ) : state.activeTab === 'history' ? (
          <HistoryTab
            versions={versions}
            loading={loading.versions}
            onViewDiff={(version) => onStateChange({
              activeTab: 'diff',
              activeFilePath: undefined,
              activeBaseVersionId: undefined,
              activeTargetVersionId: version.id,
            })}
            onRollback={rollback}
          />
        ) : settings.debugMode && state.activeTab === 'events' ? (
          <EventsTab session={session} />
        ) : (
          <EmptyState text="请选择右侧选项卡" />
        )}
      </div>
    </aside>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">{text}</div>;
}

function isPersistedConversationId(sessionId: string) {
  return Boolean(sessionId && sessionId !== 'draft_new_session' && !sessionId.startsWith('pending_'));
}
