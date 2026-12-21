import { Outlet } from "react-router-dom";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import CoachAlertsBell from "@/components/CoachAlertsBell";
import CoachAssistantButton from "@/components/CoachAssistantButton";
import { useBrand } from "@/contexts/BrandContext";

export default function AppLayout() {
  const { brand } = useBrand();

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center border-b border-border/60 px-4 bg-card/60 backdrop-blur-md sticky top-0 z-30">
            <SidebarTrigger className="mr-4" />
            <span className="font-display text-xl font-semibold tracking-tight text-primary">
              {brand.brand_name}
            </span>
            <div className="ml-auto flex items-center gap-1"><CoachAssistantButton /><CoachAlertsBell /></div>
          </header>
          <main className="flex-1 p-6 md:p-8 overflow-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
