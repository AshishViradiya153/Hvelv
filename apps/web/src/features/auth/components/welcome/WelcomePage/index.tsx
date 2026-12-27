"use client";

import { useWelcomePage } from "./useWelcomePage";
import { WelcomeForm } from "./WelcomeForm";
import { WelcomeHeader } from "./WelcomeHeader";

export function WelcomePage() {
  const welcome = useWelcomePage();
  return (
    <div className="animate-in fade-in-0 slide-in-from-right-4 duration-300">
      <WelcomeHeader formMessages={welcome.formMessages} />
      <WelcomeForm welcome={welcome} />
    </div>
  );
}
