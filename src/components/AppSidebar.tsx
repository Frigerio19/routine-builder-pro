import { useState } from "react";
import {
  LayoutDashboard, Users, Dumbbell, ClipboardList, Settings, LogOut, Layers
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useBrand } from "@/contexts/BrandContext";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem,
  SidebarFooter, SidebarHeader, useSidebar, SidebarSeparator,
} from "@/components/ui/sidebar";
import NewRoutineDialog from "@/components/NewRoutineDialog";

const nav = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard },
  { title: "Clientes", url: "/clients", icon: Users },
  { title: "Ejercicios", url: "/exercises", icon: Dumbbell },
  { title: "Plantillas", url: "/templates", icon: Layers },
  { title: "Configuración", url: "/settings", icon: Settings },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const navigate = useNavigate();
  const { brand } = useBrand();
  const { signOut } = useAuth();
  const [routineDialogOpen, setRoutineDialogOpen] = useState(false);

  const handleLogout = async () => { await signOut(); navigate("/login"); };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-4 py-5">
        {!collapsed ? (
          <div className="flex items-center gap-3">
            {brand.logo_url ? (
              <img src={brand.logo_url} alt="Logo" className="h-9 w-9 rounded-lg object-cover shrink-0" />
            ) : (
              <div className="h-9 w-9 rounded-lg bg-primary/15 flex items-center justify-center shrink-0">
                <span className="font-display text-primary text-sm font-bold">
                  {brand.brand_name?.charAt(0) || "S"}
                </span>
              </div>
            )}
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold text-foreground truncate leading-tight">
                {brand.brand_name || "Studio"}
              </p>
              {brand.subtitle && (
                <p className="text-[11px] text-muted-foreground truncate leading-tight mt-0.5">
                  {brand.subtitle}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="flex justify-center">
            {brand.logo_url ? (
              <img src={brand.logo_url} alt="Logo" className="h-7 w-7 rounded-md object-cover" />
            ) : (
              <div className="h-7 w-7 rounded-md bg-primary/15 flex items-center justify-center">
                <span className="font-display text-primary text-xs font-bold">
                  {brand.brand_name?.charAt(0) || "S"}
                </span>
              </div>
            )}
          </div>
        )}
      </SidebarHeader>

      <SidebarSeparator />

      <SidebarContent className="px-2 pt-2">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="space-y-0.5">
              {nav.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.url}
                      end={item.url === "/"}
                      className="hover:bg-primary/5 transition-all duration-200 rounded-lg h-10"
                      activeClassName="bg-primary/10 text-primary font-medium shadow-sm"
                    >
                      <item.icon className="mr-2.5 h-4 w-4 shrink-0" />
                      {!collapsed && <span className="text-sm">{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}

              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => setRoutineDialogOpen(true)}
                  className="hover:bg-primary/5 transition-all duration-200 rounded-lg h-10 mt-1 border border-dashed border-primary/20 hover:border-primary/40 text-primary/80 hover:text-primary"
                >
                  <ClipboardList className="mr-2.5 h-4 w-4 shrink-0" />
                  {!collapsed && <span className="text-sm font-medium">Nueva Rutina</span>}
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-3">
        <SidebarSeparator className="mb-2" />
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={handleLogout} className="hover:bg-destructive/8 text-muted-foreground hover:text-destructive transition-colors rounded-lg h-9">
              <LogOut className="mr-2.5 h-4 w-4 shrink-0" />
              {!collapsed && <span className="text-sm">Cerrar sesión</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <NewRoutineDialog open={routineDialogOpen} onOpenChange={setRoutineDialogOpen} />
    </Sidebar>
  );
}
