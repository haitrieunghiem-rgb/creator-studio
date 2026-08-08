import { invoke } from '@tauri-apps/api/core';
import type {
  CreatorAiStatus,
  LearningCorrectionResult,
  ScriptIntelligenceInput,
  ScriptIntelligenceResult,
} from './creatorIntelligence';

export const creatorIntelligenceHost = {
  status(projectId: string): Promise<CreatorAiStatus> {
    return invoke('creator_ai_status', { input: { projectId } });
  },

  putKnowledge(input: {
    projectId: string;
    expectedUpdatedAtMs: number;
    versionLabel: string;
    sourceText: string;
  }): Promise<CreatorAiStatus> {
    return invoke('creator_knowledge_put', { input });
  },

  beginAutoCut(projectId: string, expectedUpdatedAtMs: number): Promise<CreatorAiStatus> {
    return invoke('creator_ai_auto_cut_begin', { input: { projectId, expectedUpdatedAtMs } });
  },

  run(input: ScriptIntelligenceInput): Promise<ScriptIntelligenceResult> {
    return invoke('script_intelligence_run', { input });
  },

  addVoiceSample(projectId: string, expectedUpdatedAtMs: number): Promise<CreatorAiStatus> {
    return invoke('creator_voice_sample_add', { input: { projectId, expectedUpdatedAtMs } });
  },

  markDraftApplied(input: {
    projectId: string;
    expectedUpdatedAtMs: number;
    draftId: string;
  }): Promise<CreatorAiStatus> {
    return invoke('creator_ai_draft_mark_applied', { input });
  },

  recordCorrection(input: {
    projectId: string;
    expectedUpdatedAtMs: number;
    knowledgeRevisionId: string;
    draftId?: string;
    aiDraft: string;
    finalScript: string;
    userNote: string;
  }): Promise<LearningCorrectionResult> {
    return invoke('script_learning_record_correction', { input });
  },

  setLearningEnabled(projectId: string, learningId: string, enabled: boolean): Promise<CreatorAiStatus> {
    return invoke('creator_learning_set_enabled', { input: { projectId, learningId, enabled } });
  },
};
