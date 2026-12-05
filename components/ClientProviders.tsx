"use client";

import type { ReactNode } from "react";
import { ThemeProvider } from "@/contexts/theme-context";
import { LanguageProvider } from "@/contexts/language-context";
import { AuthProvider } from "@/components/providers/auth-provider";
import { Toaster } from "sonner";
import { Toaster as ShadcnToaster } from "@/components/ui/toaster";
import ProtectionScript from "@/components/ProtectionScript";
import BottomNavigation from "@/components/bottom-navigation";
import PwaManager from "@/components/PwaManager";
import GlobalNotificationSync from "@/components/GlobalNotificationSync";


export default function ClientProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>

          {/* ✅ سكربت الحماية */}
          <ProtectionScript />

          {/* PWA Registration & Mobile Install Guide */}
          <PwaManager />

          {/* Global Real-time & Native Phone Notifications */}
          <GlobalNotificationSync />



          {/* ✅ المحتوى الرئيسي */}
          <main className="min-h-screen">{children}</main>

          {/* ✅ الشريط السفلي */}
          <BottomNavigation />

          {/* ✅ إشعارات Sonner */}
          <Toaster
            position="top-center"
            theme="dark"
            richColors
            closeButton
            expand
          />
          <ShadcnToaster />

        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}



