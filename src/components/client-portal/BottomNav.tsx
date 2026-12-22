import { Home, Dumbbell, LineChart, Lock, CreditCard, Moon, Sun } from "lucide-react";

type View = "home" | "routine" | "progress" | "membership";

interface Props {
  active: View;
  onChange: (v: View) => void;
  routineDisabled?: boolean;
  showMembership?: boolean;
  membershipAlert?: boolean;
  dark?: boolean;
  onToggleDark?: () => void;
}

export default function BottomNav({ active, onChange, routineDisabled, showMembership, membershipAlert, dark, onToggleDark }: Props) {
  const tabs: { id: View; label: string; Icon: typeof Home }[] = [
    { id: "home", label: "Inicio", Icon: Home },
    { id: "routine", label: "Rutina", Icon: Dumbbell },
    { id: "progress", label: "Progreso", Icon: LineChart },
    ...(showMembership ? [{ id: "membership" as View, label: "Membresía", Icon: CreditCard }] : []),
  ];

  const navBg = dark ? "rgba(30,26,24,0.92)" : "rgba(255,255,255,0.85)";
  const navBorder = dark ? "rgba(58,52,50,0.7)" : "rgba(214,207,200,0.7)";
  const inactiveColor = dark ? "#A89E98" : "#7A6E68";
  const activeBg = dark ? "rgba(181,131,141,0.18)" : "rgba(181,131,141,0.10)";
  const shadow = dark
    ? "0 10px 30px -10px rgba(0,0,0,0.5), 0 2px 8px -2px rgba(0,0,0,0.3)"
    : "0 10px 30px -10px rgba(45,45,45,0.18), 0 2px 8px -2px rgba(45,45,45,0.08)";

  return (
    <nav
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[420px] z-40"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Navegación principal"
    >
      <div
        className="mx-3 mb-3 rounded-2xl backdrop-blur-xl flex items-stretch justify-around px-2 py-1.5"
        style={{ backgroundColor: navBg, border: `1px solid ${navBorder}`, boxShadow: shadow }}
      >
        {tabs.map(({ id, label, Icon }) => {
          const isActive = active === id;
          const disabled = id === "routine" && routineDisabled;
          return (
            <button
              key={id}
              type="button"
              onClick={() => !disabled && onChange(id)}
              disabled={disabled}
              className="relative flex-1 flex flex-col items-center justify-center gap-0.5 py-2 rounded-xl transition-all active:scale-[0.94] disabled:opacity-40"
              style={{
                color: isActive ? "#B5838D" : inactiveColor,
                backgroundColor: isActive ? activeBg : "transparent",
              }}
              aria-current={isActive ? "page" : undefined}
              aria-label={label}
            >
              <div className="relative">
                {disabled ? <Lock className="h-[22px] w-[22px]" strokeWidth={1.8} /> : <Icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.2 : 1.8} />}
                {id === "membership" && membershipAlert && (
                  <span
                    className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full ring-2"
                    style={{ backgroundColor: "#E55353", borderColor: dark ? "#1A1614" : "white" }}
                  />
                )}
              </div>
              <span
                className="text-[10.5px] leading-none tracking-wide"
                style={{ fontWeight: isActive ? 700 : 500 }}
              >
                {label}
              </span>
              {isActive && (
                <span
                  className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-6 h-[3px] rounded-full"
                  style={{ backgroundColor: "#B5838D" }}
                />
              )}
            </button>
          );
        })}
        {onToggleDark && (
          <button
            type="button"
            onClick={onToggleDark}
            className="flex flex-col items-center justify-center gap-0.5 py-2 px-2 rounded-xl transition-all active:scale-[0.94]"
            style={{ color: inactiveColor }}
            aria-label={dark ? "Modo claro" : "Modo oscuro"}
          >
            {dark ? <Sun className="h-[20px] w-[20px]" strokeWidth={1.8} /> : <Moon className="h-[20px] w-[20px]" strokeWidth={1.8} />}
          </button>
        )}
      </div>
    </nav>
  );
}
