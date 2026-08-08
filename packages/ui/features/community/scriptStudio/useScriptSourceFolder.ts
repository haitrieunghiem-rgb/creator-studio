/** Kiểu file nguồn dùng chung giữa trình soạn kịch bản và source picker. */

export type SourceFileKind = 'video' | 'image' | 'other';

export interface SourceFileItem {
    name: string;
    path: string;
    /** URL xem trước do app cấp khi có thể đọc trực tiếp. */
    previewUrl?: string;
    kind: SourceFileKind;
}
