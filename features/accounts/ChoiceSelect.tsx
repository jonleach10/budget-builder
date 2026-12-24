import { useEffect, useRef, type ComponentProps } from "react";
import { NativeSelect } from "@/components/ui/native-select";

/**
 * A native select that always shows `value`. React leaves a select as it finds
 * it when it attaches, so an option chosen before the page's code had loaded
 * would stay shown, over another account's figures.
 */
export function ChoiceSelect({
  value,
  ...props
}: Omit<ComponentProps<typeof NativeSelect>, "value" | "ref"> & { value: string }) {
  const select = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    // A choice can be what makes React attach. It's read after this effect, so
    // the select is put right only once that event is over.
    const timer = setTimeout(() => {
      if (select.current) select.current.value = value;
    });
    return () => clearTimeout(timer);
  }, [value]);

  return <NativeSelect {...props} ref={select} value={value} />;
}
