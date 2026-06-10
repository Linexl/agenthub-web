export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

export type RunStatus = 'running' | 'done' | 'error' | 'cancelled';

export type ProxyEvent = {
  type: string;
  conversationId?: string;
  turnId?: string;
  runId?: string;
  agent?: string;
  workspacePath?: string;
  payload?: unknown;
  text?: string;
  content?: string;
  message?: string;
  error?: string;
  exitCode?: number | null;
  signal?: string | null;
  permission?: PermissionRequest | PermissionResolution;
  files?: WorkspaceFile[];
  truncated?: boolean;
  [key: string]: unknown;
};

export type PermissionDecision = 'approve' | 'deny';

export type PermissionRequest = {
  requestId: string;
  title: string;
  description?: string;
  toolName?: string;
  command?: string;
  path?: string;
  risk?: 'low' | 'medium' | 'high';
  expiresAt?: string;
  options: Array<{ id: PermissionDecision; label: string }>;
};

export type PermissionResolution = {
  requestId: string;
  decision: PermissionDecision;
  resolvedAt: string;
  message?: string;
  auto?: boolean;
};

export type PermissionReview = {
  request: PermissionRequest;
  resolution?: PermissionResolution;
  status: 'pending' | 'approved' | 'denied';
};

export type ConversationAgent = {
  agent: string;
  status: 'idle' | 'running' | 'error' | 'unknown';
};

export type AgentRunView = {
  runId: string;
  agent: string;
  content: string;
  thoughtContent: string;
  activeThoughtContent: string;
  events: ProxyEvent[];
  permissions: PermissionReview[];
  status: RunStatus;
  createdAt: string;
  updatedAt: string;
  pinnedContextAt?: string;
};

export type LocalTurn = {
  id: string;
  userMessage: string;
  kind?: 'user' | 'orchestrator' | 'dispatch' | 'system';
  originTurnId?: string;
  dispatchRound?: number;
  attachments?: ChatAttachment[];
  backendPrompt?: BackendPromptDebug;
  mentionedAgentIds?: string[];
  targetAgentIds?: string[];
  dispatches?: OrchestratorDispatch[];
  diffCard?: TurnDiffCard;
  runs: AgentRunView[];
  createdAt: string;
  pinnedContextAt?: string;
};

export type BackendPromptDebug = {
  agents: string[];
  prompt: string;
  userPrompt: string;
  attachments?: ChatAttachment[];
  agentSnapshots: AgentPromptSnapshot[];
};

export type ChatSession = {
  id: string;
  title: string;
  workspaceName: string;
  workspacePath?: string;
  agents: ConversationAgent[];
  createdAt: string;
  updatedAt: string;
  pinnedAt?: string;
  archivedAt?: string;
  unreadCount?: number;
  defaultAgentId?: string;
  introducedAgentIds?: string[];
  isGroupMode?: boolean;
  turns: LocalTurn[];
  files?: WorkspaceFile[];
  filesUpdatedAt?: string;
  filesTruncated?: boolean;
};

export type WorkspaceFile = {
  path: string;
  name: string;
  size: number;
  updatedAt?: string;
};

export type ArtifactContent = {
  path: string;
  name: string;
  size: number;
  updatedAt?: string;
  mimeType: string;
  content: string;
};

export type RightPanelTab = 'preview' | 'diff' | 'edit' | 'files' | 'history' | 'events';

export type RightPanelState = {
  activeTab: RightPanelTab;
  previewFilePath?: string;
  editFilePath?: string;
  activeArtifactPath?: string;
  activeFilePath?: string;
  activeBaseVersionId?: string;
  activeTargetVersionId?: string;
  artifactHistoryFilterPath?: string;
};

export type WorkspaceChangeSummary = {
  filesAdded: number;
  filesModified: number;
  filesDeleted: number;
  filesChanged: number;
  additions: number;
  deletions: number;
};

export type WorkspaceNodeChange = {
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'unchanged';
  additions: number;
  deletions: number;
};

export type WorkspaceTreeNode = {
  path: string;
  name: string;
  type: 'file' | 'directory';
  size?: number;
  updatedAt?: string;
  editable?: boolean;
  previewable?: boolean;
  deleted?: boolean;
  change?: WorkspaceNodeChange;
  children?: WorkspaceTreeNode[];
};

export type WorkspaceVersion = {
  id: string;
  label: string;
  kind: 'agent' | 'manual' | 'rollback' | 'system';
  title: string;
  description?: string;
  createdAt: string;
  relatedPaths?: string[];
  summary: WorkspaceChangeSummary;
};

export type WorkspaceDiffFile = {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed';
  additions: number;
  deletions: number;
  binary?: boolean;
  truncated?: boolean;
  diff: string;
};

export type TurnDiffCard = {
  file: WorkspaceDiffFile;
  summary: WorkspaceChangeSummary;
  baseVersionId?: string;
  targetVersionId?: string;
  updatedAt: string;
};

export type WorkspaceFileContent = ArtifactContent & {
  editable: boolean;
  binary: boolean;
  versionId?: string;
};

export type WorkspaceSummaryResponse = ProxyEvent & {
  type: 'workspace.summary';
  currentVersionId?: string;
  currentVersionLabel?: string;
  previousVersionId?: string;
  previousVersionLabel?: string;
  clean: boolean;
  hasUncommittedChanges: boolean;
  summary: WorkspaceChangeSummary;
  updatedAt: string;
};

export type WorkspaceTreeResponse = ProxyEvent & {
  type: 'workspace.tree';
  baseVersionId?: string;
  targetVersionId?: string;
  summary: WorkspaceChangeSummary;
  tree: WorkspaceTreeNode[];
  updatedAt: string;
};

export type WorkspaceFileContentResponse = ProxyEvent & {
  type: 'workspace.file.content';
  file: WorkspaceFileContent;
};

export type WorkspaceFileSaveResponse = ProxyEvent & {
  type: 'workspace.file.saved';
  path: string;
  version?: WorkspaceVersion;
  changed: boolean;
  summary: WorkspaceChangeSummary;
  updatedAt: string;
};

export type WorkspaceDiffResponse = ProxyEvent & {
  type: 'workspace.diff';
  baseVersionId?: string;
  targetVersionId?: string;
  path?: string;
  summary: WorkspaceChangeSummary;
  files: WorkspaceDiffFile[];
  updatedAt: string;
};

export type WorkspaceVersionsResponse = ProxyEvent & {
  type: 'workspace.versions';
  currentVersionId?: string;
  versions: WorkspaceVersion[];
};

export type WorkspaceVersionCreateResponse = ProxyEvent & {
  type: 'workspace.version.created';
  version?: WorkspaceVersion;
  changed: boolean;
  summary: WorkspaceChangeSummary;
};

export type WorkspaceRollbackResponse = ProxyEvent & {
  type: 'workspace.rollback';
  restoredFrom: WorkspaceVersion;
  protectionVersion?: WorkspaceVersion;
  version: WorkspaceVersion;
  summary: WorkspaceChangeSummary;
};

export type ArtifactAction = 'preview' | 'diff' | 'edit' | 'history';

export type ChatAttachment = {
  id: string;
  name: string;
  path: string;
  size: number;
  mimeType: string;
  url?: string;
  uploadedAt?: string;
};

export type AgentOption = {
  id: string;
  name: string;
  description: string;
  provider?: 'codex' | 'claude' | 'opencode' | 'openai' | 'local';
  runtime?: string;
  defaultSystemPrompt?: string;
  availableTools?: string[];
  defaultTools?: string[];
  permissionBoundary?: 'read-only' | 'workspace-write' | 'full-access';
  builtIn?: boolean;
  isOrchestrator?: boolean;
};

export type AgentPromptSnapshot = {
  agentId: string;
  baseAgentId: string;
  name: string;
  provider?: AgentOption['provider'];
  runtime?: string;
  finalSystemPrompt: string;
  finalPrompt: string;
  promptParts: {
    platform: string;
    everyTurn: string;
    customAgent: string;
    userMessage: string;
  };
  enabledTools: string[];
  permissionBoundary?: AgentOption['permissionBoundary'];
};

export type MentionableAgent = {
  id: string;
  name: string;
  description: string;
  baseAgentId: string;
  customAgent?: CustomAgent;
  isOrchestrator?: boolean;
};

export type GroupChatContext = {
  groupConversationId: string;
  introducedAgents: Array<{
    id: string;
    name: string;
    description?: string;
  }>;
  messages: Array<{
    id: string;
    role: 'user' | 'agent' | 'orchestrator' | 'system';
    agentId?: string;
    agentName?: string;
    content: string;
    createdAt: string;
    runId?: string;
    pinnedContextAt?: string;
  }>;
};

export type OrchestratorSettings = {
  baseAgentId: string;
  avatarIcon: string;
  avatarColor: string;
  systemPrompt: string;
  maxDispatchRounds: number;
  maxDispatchesPerAgent: number;
};

export type OrchestratorDispatch = {
  agentName: string;
  title: string;
  instruction: string;
};

export type OrchestratorOutput = {
  display: boolean;
  displayMessage: string;
  dispatches: OrchestratorDispatch[];
};

export type AgentSelection =
  | { type: 'orchestrator' }
  | { type: 'base'; id: string }
  | { type: 'custom'; id: string };

export type CustomAgent = {
  id: string;
  baseAgentId: string;
  name: string;
  description: string;
  avatarIcon: string;
  avatarColor: string;
  systemPrompt: string;
  enabledTools: string[];
  defaultSelected: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SettingsState = {
  apiBaseUrl: string;
  selectedAgents: string[];
  toolApprovalMode: 'allow-all' | 'deny-all';
  promptEnhancementsEnabled: boolean;
  showThoughtProcess: boolean;
  debugMode: boolean;
  orchestrator: OrchestratorSettings;
};
