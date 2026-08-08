export interface ShortScriptTextOption {
    label: string;
    style: string;
    text: string;
    score?: number;
    reason?: string;
}

export async function fetchShortScriptOptions(args: {
    sectionTitle: string;
    sectionScript: string;
    targetDurationSec?: number;
    peakLabel?: string;
    selectedExcerpt?: string;
}): Promise<ShortScriptTextOption[]> {
    void args;
    throw new Error('AI adapter chưa được cấu hình cho trình soạn short.');
}
