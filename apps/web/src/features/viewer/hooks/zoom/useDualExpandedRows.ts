import { useCallback, useMemo, useReducer } from "react";

import { toggleSetValue } from "@/lib/utils/toggleSetValue";

interface DualExpandedRows {
  analyticsExpandedRows: Set<string>;
  customFieldExpandedRows: Set<string>;
  allExpandedRows: Set<string>;
  toggleAnalyticsExpanded: (rowId: string) => void;
  toggleCustomFieldExpanded: (rowId: string) => void;
  onExpandedRowsChange: (rows: Set<string>) => void;
}

type ExpandedState = {
  analytics: Set<string>;
  customField: Set<string>;
};

type ExpandedAction =
  | { type: "toggle-analytics"; rowId: string }
  | { type: "toggle-custom-field"; rowId: string }
  | { type: "collapse"; rowIds: Set<string> };

function expandedReducer(
  state: ExpandedState,
  action: ExpandedAction,
): ExpandedState {
  switch (action.type) {
    case "toggle-analytics":
      return {
        ...state,
        analytics: toggleSetValue(state.analytics, action.rowId),
      };
    case "toggle-custom-field":
      return {
        ...state,
        customField: toggleSetValue(state.customField, action.rowId),
      };
    case "collapse": {
      const { analytics, customField } = state;
      let analyticsNext: Set<string> | null = null;
      let customFieldNext: Set<string> | null = null;

      for (const rowId of action.rowIds) {
        if ((analyticsNext ?? analytics).has(rowId)) {
          analyticsNext ??= new Set(analytics);
          analyticsNext.delete(rowId);
        }
        if ((customFieldNext ?? customField).has(rowId)) {
          customFieldNext ??= new Set(customField);
          customFieldNext.delete(rowId);
        }
      }

      if (!analyticsNext && !customFieldNext) return state;
      return {
        analytics: analyticsNext ?? analytics,
        customField: customFieldNext ?? customField,
      };
    }
    default:
      return state;
  }
}

const initialExpandedState: ExpandedState = {
  analytics: new Set(),
  customField: new Set(),
};

export function useDualExpandedRows(): DualExpandedRows {
  const [state, dispatch] = useReducer(expandedReducer, initialExpandedState);

  const toggleAnalyticsExpanded = useCallback((rowId: string) => {
    dispatch({ type: "toggle-analytics", rowId });
  }, []);

  const toggleCustomFieldExpanded = useCallback((rowId: string) => {
    dispatch({ type: "toggle-custom-field", rowId });
  }, []);

  const allExpandedRows = useMemo(() => {
    return new Set([...state.analytics, ...state.customField]);
  }, [state.analytics, state.customField]);

  const onExpandedRowsChange = useCallback(
    (rows: Set<string>) => {
      const collapsed = new Set<string>();

      for (const rowId of allExpandedRows) {
        if (!rows.has(rowId)) {
          collapsed.add(rowId);
        }
      }

      if (collapsed.size > 0) {
        dispatch({ type: "collapse", rowIds: collapsed });
      }
    },
    [allExpandedRows],
  );

  return {
    analyticsExpandedRows: state.analytics,
    customFieldExpandedRows: state.customField,
    allExpandedRows,
    toggleAnalyticsExpanded,
    toggleCustomFieldExpanded,
    onExpandedRowsChange,
  };
}
