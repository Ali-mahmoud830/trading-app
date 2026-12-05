// components/ProtectionScript.tsx
"use client";

import { useEffect } from "react";

export default function ProtectionScript() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const startTimer = window.setTimeout(() => {
      try {
        document.documentElement.setAttribute("translate", "no");
        document.body.setAttribute("translate", "no");
        document.body.setAttribute("data-translate-protected", "true");

        const isGoogleTranslateNode = (el: Element): boolean => {
          const id = el.id || "";
          const cls = typeof el.className === "string" ? el.className : "";
          return (
            id === "goog-gt-tt" ||
            id.includes("google-translate") ||
            id.startsWith("goog-") ||
            cls.includes("goog-te-") ||
            cls.includes("skiptranslate") ||
            cls.includes("google-translate")
          );
        };

        // Check only direct children of document.body so React subtrees are never scanned
        const cleanBodyOverlays = () => {
          const children = document.body.children;
          for (let i = 0; i < children.length; i++) {
            const child = children[i] as HTMLElement;
            if (!child || child.id === "__next") continue;
            if (isGoogleTranslateNode(child)) {
              child.style.setProperty("display", "none", "important");
              child.setAttribute("data-translate-hidden", "true");
            }
          }
        };

        cleanBodyOverlays();

        // Observe ONLY direct body additions (subtree: false -> zero React re-render overhead)
        const observer = new MutationObserver((mutations) => {
          for (const m of mutations) {
            m.addedNodes.forEach((n) => {
              if (n instanceof Element && isGoogleTranslateNode(n)) {
                (n as HTMLElement).style.setProperty("display", "none", "important");
                n.setAttribute("data-translate-hidden", "true");
              }
            });
          }
        });

        observer.observe(document.body, {
          childList: true,
          subtree: false,
        });

        return () => {
          observer.disconnect();
        };
      } catch (e) {
        console.warn("[TranslateProtection] init failed:", e);
      }
    }, 300);

    return () => {
      clearTimeout(startTimer);
    };
  }, []);

  return null;
}
