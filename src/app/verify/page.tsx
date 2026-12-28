"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { AuthGate } from "@/components/AuthGate";

export default function VerifyPage() {
  const router = useRouter();
  const returnTo = useRef("/");

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("returnTo");
    if (requested?.startsWith("/") && !requested.startsWith("//") && requested !== "/verify") {
      returnTo.current = requested;
    }
  }, []);

  return <AuthGate onClose={() => router.replace(returnTo.current)} />;
}
