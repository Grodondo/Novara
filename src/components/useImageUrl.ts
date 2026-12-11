import { useEffect, useState, useSyncExternalStore } from "react";
import { imageVersion, subscribeImages } from "../lib/imageCache";
import { loadImageUrl } from "../lib/images";
import { useStore } from "../lib/store";

/** Resolves a project-relative image path to a displayable URL. */
export function useImageUrl(rel: string | undefined): string | null {
  const root = useStore((s) => s.root);
  const [url, setUrl] = useState<string | null>(null);
  // A picture can be replaced under the same path (a new portrait), so reload when the cache is cleared.
  const version = useSyncExternalStore(subscribeImages, imageVersion);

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
  }, [root, rel, version]);

  return url;
}
