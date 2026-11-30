type Edit = { before: string; after: string; kind: string; time: number };

export class EditHistory {
  private edits: Edit[] = [];
  private undone: Edit[] = [];
  get hasAiEdit(): boolean { return this.edits.some((edit) => edit.kind === "ai"); }
  push(before: string, after: string, kind = "typing", time = Date.now()): void {
    if (before === after) return;
    this.undone = [];
    const previous = this.edits.at(-1);
    if (kind === "typing" && previous?.kind === kind && previous.after === before && time - previous.time < 750) {
      previous.after = after; previous.time = time;
    } else this.edits.push({ before, after, kind, time });
    while (this.edits.length > 1 && (this.edits.length > 30 || this.edits.reduce((sum, edit) => sum + edit.before.length + edit.after.length, 0) > 8_000_000)) this.edits.shift();
  }
  undo(current: string): string | undefined {
    const edit = this.edits.at(-1);
    if (!edit || edit.after !== current) return;
    this.edits.pop();
    this.undone.push(edit);
    // Typing after an undo starts a new transaction.
    if (this.edits.at(-1)) this.edits.at(-1)!.time = 0;
    return edit.before;
  }
  redo(current: string): string | undefined {
    const edit = this.undone.at(-1);
    if (!edit || edit.before !== current) return;
    this.undone.pop();
    edit.time = 0;
    this.edits.push(edit);
    return edit.after;
  }
}
