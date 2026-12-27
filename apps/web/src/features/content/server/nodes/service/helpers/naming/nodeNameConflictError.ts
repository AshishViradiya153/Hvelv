/** Active-sibling name clash (code 23505). */
export class NodeNameConflictError extends Error {
  readonly code = "23505";
  constructor(name: string) {
    super(`An item named "${name}" already exists in this location`);
    this.name = "NodeNameConflictError";
  }
}
