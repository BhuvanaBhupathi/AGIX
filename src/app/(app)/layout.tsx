"use client";

import React, { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Sidebar } from "@/components/ui/Sidebar";
import { useAuth } from "@/lib/auth-context";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isAuthenticated, authLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      const target = pathname ? `?redirectTo=${encodeURIComponent(pathname)}` : "";
      router.replace(`/auth${target}`);
    }
  }, [authLoading, isAuthenticated, pathname, router]);

  if (authLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-paper text-ink flex items-center justify-center">
        <div className="text-xs font-mono text-ink-tertiary">
          Verifying workspace session...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper text-ink flex transition-colors duration-200">
      {/* Slim Global Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pl-[240px] relative">
        <div className="mx-auto max-w-7xl px-6 lg:px-10 py-8 lg:py-10">
          {children}
        </div>
      </main>
    </div>
  );
}
