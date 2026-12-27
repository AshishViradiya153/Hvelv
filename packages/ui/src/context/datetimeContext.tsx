"use client";

import * as React from "react";

type DateTimeContextValue = {
  timeZone: string | undefined;
};

const DateTimeContext = React.createContext<DateTimeContextValue>({
  timeZone: undefined,
});

export function DateTimeProvider({
  timeZone,
  children,
}: {
  timeZone: string;
  children: React.ReactNode;
}) {
  const value = React.useMemo(() => ({ timeZone }), [timeZone]);

  return (
    <DateTimeContext.Provider value={value}>
      {children}
    </DateTimeContext.Provider>
  );
}

export function useDateTimeContext(): DateTimeContextValue {
  return React.useContext(DateTimeContext);
}
