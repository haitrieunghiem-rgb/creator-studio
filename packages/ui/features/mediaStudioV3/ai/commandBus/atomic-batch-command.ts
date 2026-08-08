import { Command, type CommandResult } from '@v3/commands/base-command';

/** Batch dùng ở AI boundary: lỗi giữa chừng phải rollback trước khi nổi lỗi ra ngoài. */
export class AtomicBatchCommand extends Command {
  constructor(private readonly commands: Command[]) {
    super();
  }

  execute(): CommandResult | undefined {
    return this.run('execute');
  }

  undo(): void {
    for (const command of [...this.commands].reverse()) {
      command.undo();
    }
  }

  redo(): CommandResult | undefined {
    return this.run('redo');
  }

  private run(method: 'execute' | 'redo'): CommandResult | undefined {
    const completed: Command[] = [];
    let latestSelectionResult: CommandResult | undefined;

    for (const command of this.commands) {
      try {
        const result = method === 'execute' ? command.execute() : command.redo();
        completed.push(command);
        if (result?.selection !== undefined) latestSelectionResult = result;
      } catch (error) {
        this.rollback([command, ...completed.reverse()], error);
      }
    }

    return latestSelectionResult;
  }

  private rollback(commands: Command[], originalError: unknown): never {
    const rollbackErrors: unknown[] = [];
    for (const command of commands) {
      try {
        command.undo();
      } catch (error) {
        rollbackErrors.push(error);
      }
    }

    if (rollbackErrors.length > 0) {
      const original = originalError instanceof Error ? originalError.message : String(originalError);
      const rollback = rollbackErrors
        .map((error) => error instanceof Error ? error.message : String(error))
        .join('; ');
      throw new Error(`Atomic batch failed: ${original}; rollback failed: ${rollback}`);
    }
    throw originalError;
  }
}
