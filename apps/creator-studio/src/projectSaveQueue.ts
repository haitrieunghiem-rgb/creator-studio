import type { CreatorProject } from './contracts';

export class ProjectSaveQueue {
  private pending: CreatorProject | null = null;
  private active: Promise<void> | null = null;

  constructor(
    private readonly save: (project: CreatorProject) => Promise<CreatorProject>,
    private readonly onSaved: (
      saved: CreatorProject,
      source: CreatorProject,
      hasNewerPending: boolean,
    ) => void,
  ) {}

  enqueue(project: CreatorProject): void {
    this.pending = project;
  }

  hasPending(): boolean {
    return this.pending !== null || this.active !== null;
  }

  async flush(): Promise<void> {
    if (this.active) {
      await this.active;
      if (this.pending) await this.flush();
      return;
    }
    const source = this.pending;
    if (!source) return;
    this.pending = null;

    const operation = this.save(source)
      .then((saved) => {
        const hasNewerPending = this.pending !== null;
        if (
          this.pending?.id === source.id
          && this.pending.updatedAtMs === source.updatedAtMs
        ) {
          this.pending = { ...this.pending, updatedAtMs: saved.updatedAtMs };
        }
        this.onSaved(saved, source, hasNewerPending);
      })
      .catch((error) => {
        this.pending ??= source;
        throw error;
      });
    this.active = operation;
    try {
      await operation;
    } finally {
      this.active = null;
    }
    if (this.pending) await this.flush();
  }
}
