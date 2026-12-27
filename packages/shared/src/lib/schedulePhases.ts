/** A persisted Stripe schedule phase: dates plus normalized price items. */
export interface StoredSchedulePhaseItem {
  price: string;
  quantity?: number;
}

export interface StoredSchedulePhase {
  start_date: number;
  end_date: number | null;
  items: StoredSchedulePhaseItem[];
}
