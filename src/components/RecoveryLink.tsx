"use client";

import { useEffect } from "react";

export function RecoveryLink() {
  useEffect(() => {
    if (window.location.pathname === "/reset-password") return;
    const hash = window.location.hash;
    const search = window.location.search;
    const incoming =
      hash.includes("error=") ||
      hash.includes("access_token=") ||
      hash.includes("type=recovery") ||
      search.includes("code=") ||
      search.includes("error_code=");
    if (!incoming) return;
    window.location.replace(`/reset-password${search}${hash}`);
  }, []);
  return null;
}
