export type DuplicateInclude = {
  structure: boolean;
  documents: boolean;
  settings: boolean;
  groups: boolean;
  links: boolean;
  qaEnabled: boolean;
  tasks: boolean;
};

/** Coupling rule shared by dialog + server core: plan-gate off, force deps on. */
export function normalizeDuplicateInclude(
  include: DuplicateInclude,
  plan: { canGroups: boolean; canQa: boolean; canTasks: boolean },
): DuplicateInclude {
  const next = { ...include };
  if (!plan.canGroups) next.groups = false;
  if (!plan.canQa) next.qaEnabled = false;
  if (!plan.canTasks) next.tasks = false;
  if (next.groups || next.tasks) {
    next.structure = true;
    next.documents = true;
  }
  if (next.links) {
    next.structure = true;
    next.documents = true;
    if (plan.canGroups) next.groups = true;
  } else if (next.documents) {
    next.structure = true;
  }
  return next;
}
