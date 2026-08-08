export interface CreatorRestartSectionContext {
  sceneId: string;
  title: string;
  narration: string;
}

export interface CreatorScriptSectionsRegenerateInput {
  projectName: string;
  brief: string;
  instruction?: string;
  preservedSections: CreatorRestartSectionContext[];
  regenerateSections: CreatorRestartSectionContext[];
}

export interface CreatorScriptSectionsRegenerateResult {
  sections: CreatorRestartSectionContext[];
}
