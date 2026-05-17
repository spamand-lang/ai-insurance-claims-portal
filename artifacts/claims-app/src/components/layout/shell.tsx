import { Link, useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, Activity, LogOut, Search, ChevronRight } from "lucide-react";

interface ShellProps {
  children: React.ReactNode;
  role: "AGENT" | "ADJUSTER";
  title?: string;
}

export function Shell({ children, role, title }: ShellProps) {
  const { pathname: location } = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem("claimsRole");
    navigate("/");
  };

  const navItems = role === "AGENT" ? [
    { label: "Queue", href: "/agent", icon: LayoutDashboard },
  ] : [
    { label: "Queue", href: "/adjuster", icon: LayoutDashboard },
    { label: "Audit Log", href: "/audit", icon: Activity },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      <aside className="w-full md:w-52 bg-sidebar flex-shrink-0 flex-col hidden md:flex">
        <div className="h-12 flex items-center px-4 border-b border-sidebar-border">
          <span className="font-semibold text-[13px] tracking-tight text-white">
            Nexus Claims
          </span>
          <span className="ml-2 text-[10px] font-medium px-1.5 py-0.5 rounded bg-sidebar-primary/20 text-sidebar-primary uppercase tracking-wider">
            Beta
          </span>
        </div>

        <div className="px-3 pt-4 pb-2">
          <div className="text-[10px] font-semibold text-sidebar-muted-foreground mb-2 px-2 uppercase tracking-widest">
            {role === "AGENT" ? "Claims Agent" : "Senior Adjuster"}
          </div>
          <nav className="space-y-0.5">
            {navItems.map((item) => {
              const active = location === item.href || (location.startsWith(item.href + "/") && item.href !== "/");
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-sm text-[13px] transition-colors ${
                    active
                      ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                      : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5 flex-shrink-0" />
                  {item.label}
                  {active && <ChevronRight className="h-3 w-3 ml-auto opacity-40" />}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto px-3 py-3 border-t border-sidebar-border">
          <div className="flex items-center gap-2.5 px-2.5 py-1.5 mb-1">
            <div className="h-6 w-6 rounded-sm bg-sidebar-primary flex items-center justify-center flex-shrink-0">
              <span className="text-[10px] font-bold text-white">
                {role === "AGENT" ? "CA" : "SA"}
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[12px] font-medium text-sidebar-accent-foreground leading-none truncate">
                {role === "AGENT" ? "Agent User" : "Adjuster User"}
              </span>
              <span className="text-[11px] text-sidebar-muted-foreground mt-0.5 truncate">nexus-portal</span>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-2 px-2.5 py-1.5 text-[12px] text-sidebar-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent/60 transition-colors rounded-sm"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-12 bg-card border-b border-border flex items-center justify-between px-5 sticky top-0 z-10">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="font-medium text-foreground text-[13px]">
              {title || (role === "AGENT" ? "Agent Portal" : "Adjuster Portal")}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative hidden sm:block">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="search"
                placeholder="Search claims, Najm ref..."
                className="h-7 w-60 rounded-sm border border-input bg-background px-3 pl-8 text-[12px] placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
          </div>
        </header>
        <main className="flex-1 p-5 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
