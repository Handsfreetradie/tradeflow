import { PageFrame } from "@/components/layout/PageFrame";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { BottomNav } from "@/components/layout/BottomNav";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { CustomiseMenuDialog } from "@/components/layout/CustomiseMenuDialog";
import { NavPrefsProvider } from "@/lib/store/nav-prefs-store";

export function AppShell() {
  return (
    <NavPrefsProvider>
      <TooltipProvider delayDuration={200}>
        <div className="flex h-screen overflow-hidden bg-background">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <Header />
            <main className="flex-1 overflow-y-auto overscroll-contain pb-16 lg:pb-0">
              <PageFrame />
            </main>
          </div>
          <BottomNav />
        </div>
        <CustomiseMenuDialog />
        <Toaster />
      </TooltipProvider>
    </NavPrefsProvider>
  );
}
