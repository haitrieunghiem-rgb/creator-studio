export type ScriptIntelligenceOperation = 'ideas' | 'analyze' | 'script';

export interface CodexUsage {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningOutputTokens: number;
}

export interface CreatorKnowledgeRevision {
  id: string;
  versionLabel: string;
  sourceText: string;
  contentSha256: string;
  createdAtMs: number;
}

export interface CreatorLearning {
  id: string;
  projectId: string;
  sourceCorrectionId?: string;
  knowledgeRevisionId?: string;
  rule: string;
  reason: string;
  scope: string;
  kind: 'editorial' | 'version-fact';
  enabled: boolean;
  createdAtMs: number;
}

export interface CreatorAiStatus {
  activeKnowledge: CreatorKnowledgeRevision | null;
  reusableKnowledge: CreatorKnowledgeRevision | null;
  knowledgeRevisionCount: number;
  voiceSampleCount: number;
  voiceProfileReady: boolean;
  correctionCount: number;
  directorContextStale: boolean;
  learnings: CreatorLearning[];
  usage: {
    runCount: number;
    inputTokens: number;
    cachedInputTokens: number;
    outputTokens: number;
    reasoningOutputTokens: number;
    totalTokens: number;
    lastRun: null | {
      operation: string;
      projectId: string | null;
      usage: CodexUsage;
      recordedAtMs: number;
    };
  };
  lastUsageFlow: null | {
    id: string;
    projectId: string;
    kind: 'auto-cut';
    status: 'running' | 'has-usage';
    runCount: number;
    usage: CodexUsage;
    startedAtMs: number;
    updatedAtMs: number;
  };
  knowledgeHistory: Array<{
    id: string;
    versionLabel: string;
    preview: string;
    createdAtMs: number;
    active: boolean;
  }>;
  voiceSampleHistory: Array<{
    id: string;
    projectId: string;
    preview: string;
    createdAtMs: number;
  }>;
  correctionHistory: Array<{
    id: string;
    projectId: string;
    knowledgeRevisionId: string;
    aiDraftPreview: string;
    finalScriptPreview: string;
    lessonCount: number;
    createdAtMs: number;
  }>;
  draftHistory: Array<{
    id: string;
    projectId: string;
    knowledgeRevisionId: string;
    preview: string;
    state: 'generated' | 'applied' | 'learned';
    generatedAtMs: number;
  }>;
  pendingDraft: null | {
    id: string;
    projectId: string;
    knowledgeRevisionId: string;
    sourceUpdatedAtMs: number;
    aiDraft: string;
    preview: string;
    state: 'generated' | 'applied';
    generatedAtMs: number;
    appliedProjectUpdatedAtMs: number | null;
    learnedAtMs: null;
  };
}

export interface ScriptIdea {
  title: string;
  angle: string;
  hook: string;
  outline: string;
}

export interface ScriptFinding {
  severity: string;
  section: string;
  problem: string;
  suggestion: string;
}

export interface ScriptIntelligenceOutput {
  operation: ScriptIntelligenceOperation;
  summary: string;
  ideas: ScriptIdea[];
  findings: ScriptFinding[];
  scriptDraft: string;
  factChecks: string[];
}

export interface ScriptIntelligenceInput {
  projectId: string;
  expectedUpdatedAtMs: number;
  operation: ScriptIntelligenceOperation;
  instruction: string;
}

export interface ScriptIntelligenceResult {
  projectId: string;
  knowledgeRevisionId: string;
  sourceUpdatedAtMs: number;
  draftId: string | null;
  output: ScriptIntelligenceOutput;
  usage: CodexUsage;
}

export interface LearningCorrectionResult {
  lessons: Array<{
    rule: string;
    reason: string;
    scope: string;
    kind: 'editorial' | 'version-fact';
  }>;
  usage: CodexUsage;
  reused: boolean;
  status: CreatorAiStatus;
}

export function codexTotalTokens(usage: CodexUsage): number {
  // reasoningOutputTokens is already included in outputTokens.
  return usage.inputTokens + usage.outputTokens;
}
