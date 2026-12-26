import { useEffect } from "react";

export function useUnsavedResults(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  return () => !unsaved || window.confirm("Leave this summary and discard your unsaved results?");
}
