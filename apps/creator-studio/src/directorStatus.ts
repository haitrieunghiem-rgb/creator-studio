export function statusWithTemporalWarning(message: string, warning: string | null): string {
  return warning ? `${message} · Cảnh báo temporal: ${warning}` : message;
}
