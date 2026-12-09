import { useEffect, useState } from "react";
import { loadImageUrl } from "../lib/images";
import { useStore } from "../lib/store";

/** Resolves a project-relative image path to a displayable URL. */
export function useImageUrl(rel: string | undefined): string | null {
  const root = useStore((s) => s.root);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    if (root && rel) {
      loadImageUrl(root, rel)
        .then((u) => !cancelled && setUrl(u))
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
  }, [root, rel]);

  return url;
}
