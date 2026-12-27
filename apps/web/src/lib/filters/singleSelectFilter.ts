export type SingleSelectFilterOption = { id: string; name: string };

export type SingleSelectFilter<
  Option extends SingleSelectFilterOption = SingleSelectFilterOption,
> = {
  enabled: boolean;
  options: Option[];
  selectedId?: string | undefined;
  set: (next: string | null) => void;
};
