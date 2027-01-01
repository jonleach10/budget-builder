import { useState, type KeyboardEvent } from "react";

/**
 * What's wrong with a field, held back while the owner is still typing in it:
 * "12.99" passes through "12.", which isn't an amount yet. It shows once the field
 * loses focus, or on Enter, which tries to save. `typing` goes on the field.
 */
export function useSettledError(error: string | null) {
  const [isTyping, setIsTyping] = useState(false);
  return {
    error: isTyping ? null : error,
    typing: {
      onInput: () => setIsTyping(true),
      onBlur: () => setIsTyping(false),
      onKeyDown: ({ key }: KeyboardEvent) => {
        if (key === "Enter") setIsTyping(false);
      },
    },
  };
}
