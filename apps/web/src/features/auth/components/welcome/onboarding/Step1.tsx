"use client";

import { useRef, useState } from "react";

import { Button } from "@hvelv/ui/components/button";
import { Card, CardContent } from "@hvelv/ui/components/card";
import { FileText, FolderOpen } from "@hvelv/ui/components/icons";

import { useMessages } from "./hooks/useMessages";

interface Step1Props {
  onComplete: (choice: "dataroom" | "document") => void;
  onBack?: (() => void) | undefined;
}

export function Step1({ onComplete, onBack }: Step1Props) {
  const messages = useMessages();
  const [selectedChoice, setSelectedChoice] = useState<
    "dataroom" | "document" | null
  >(null);
  // Roving tabindex: one tab stop for the radiogroup, arrows move selection.
  const choices = ["document", "dataroom"] as const;
  type Choice = (typeof choices)[number];
  const cardRefs = useRef<Record<Choice, HTMLDivElement | null>>({
    document: null,
    dataroom: null,
  });
  const tabStop: Choice = selectedChoice ?? "document";

  const handleCardKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
    index: number,
  ) => {
    const choice = choices[index];
    if (!choice) return;
    const moveTo = (nextIndex: number) => {
      const next = choices[(nextIndex + choices.length) % choices.length];
      if (!next) return;
      setSelectedChoice(next);
      cardRefs.current[next]?.focus();
    };
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        moveTo(index + 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        moveTo(index - 1);
        break;
      case "Home":
        event.preventDefault();
        moveTo(0);
        break;
      case "End":
        event.preventDefault();
        moveTo(choices.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        setSelectedChoice(choice);
        break;
      default:
        break;
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-foreground mb-2 text-3xl font-semibold">
          {messages.choiceTitle}
        </h1>
        <p className="text-muted-foreground text-sm">
          {messages.choiceDescription}
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label={messages.choiceTitle}
        className="grid gap-4 md:grid-cols-2 md:items-stretch"
      >
        <div className="h-full">
          <Card
            ref={(el) => {
              cardRefs.current.document = el;
            }}
            className={`relative h-full cursor-pointer transition-all ${
              selectedChoice === "document"
                ? "border-primary ring-primary ring-2 ring-offset-2"
                : "border-border hover:border-primary/50"
            }`}
            role="radio"
            aria-checked={selectedChoice === "document"}
            tabIndex={tabStop === "document" ? 0 : -1}
            onKeyDown={(event) => handleCardKeyDown(event, 0)}
            onClick={() => {
              setSelectedChoice("document");
            }}
          >
            <CardContent className="relative flex h-full flex-col items-center gap-4 p-6 text-center">
              <div
                className={`relative flex h-16 w-16 items-center justify-center rounded-full ${
                  selectedChoice === "document"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {selectedChoice === "document" && (
                  <div className="bg-primary/20 absolute inset-0 rounded-full" />
                )}
                <div>
                  <FileText className="h-8 w-8" />
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-foreground text-lg font-semibold">
                  {messages.shareDocumentTitle}
                </h3>
                <p className="text-muted-foreground text-sm">
                  {messages.shareDocumentDescription}
                </p>
              </div>
              {selectedChoice === "document" && (
                <div className="absolute top-4 right-4">
                  <div className="bg-primary text-primary-foreground flex h-6 w-6 items-center justify-center rounded-full">
                    <svg
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={3}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="h-full">
          <Card
            ref={(el) => {
              cardRefs.current.dataroom = el;
            }}
            className={`relative h-full cursor-pointer transition-all ${
              selectedChoice === "dataroom"
                ? "border-primary ring-primary ring-2 ring-offset-2"
                : "border-border hover:border-primary/50"
            }`}
            role="radio"
            aria-checked={selectedChoice === "dataroom"}
            tabIndex={tabStop === "dataroom" ? 0 : -1}
            onKeyDown={(event) => handleCardKeyDown(event, 1)}
            onClick={() => {
              setSelectedChoice("dataroom");
            }}
          >
            <CardContent className="relative flex h-full flex-col items-center gap-4 p-6 text-center">
              <div
                className={`relative flex h-16 w-16 items-center justify-center rounded-full ${
                  selectedChoice === "dataroom"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {selectedChoice === "dataroom" && (
                  <div className="bg-primary/20 absolute inset-0 rounded-full" />
                )}
                <div>
                  <FolderOpen className="h-8 w-8" />
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-foreground text-lg font-semibold">
                  {messages.createDataroomTitle}
                </h3>
                <p className="text-muted-foreground text-sm">
                  {messages.createDataroomDescription}
                </p>
              </div>
              {selectedChoice === "dataroom" && (
                <div className="absolute top-4 right-4">
                  <div className="bg-primary text-primary-foreground flex h-6 w-6 items-center justify-center rounded-full">
                    <svg
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={3}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="flex justify-center gap-3">
        {onBack ? (
          <div>
            <Button
              onClick={onBack}
              variant="ghost"
              className="text-muted-foreground"
              text={messages.back}
            />
          </div>
        ) : null}
        <div>
          <Button
            onClick={() => {
              if (selectedChoice) {
                onComplete(selectedChoice);
              }
            }}
            disabled={!selectedChoice}
            text={messages.continue}
          />
        </div>
      </div>
    </div>
  );
}
