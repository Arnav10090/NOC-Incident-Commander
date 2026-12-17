// ABOUTME: Application layout shell with 64px left navigation sidebar.
// ABOUTME: Provides nav icons for War Room, Incidents, Scenario Lab, and Settings.

import { Outlet, NavLink } from "react-router-dom";
import {
  Activity,
  Shield,
  FlaskConical,
  BarChart3,
  Settings,
  Radio,
} from "lucide-react";

const NAV_ITEMS = [
  { to: "/", icon: Activity, label: "War Room" },
  { to: "/incidents", icon: Shield, label: "Incidents" },
  { to: "/scenarios", icon: FlaskConical, label: "Scenarios" },
  { to: "/evaluation", icon: BarChart3, label: "Evaluation" },
  { to: "/settings", icon: Settings, label: "Settings" },
];

export default function Layout() {
  return (
    <div style={{ display: "flex", minHeight: "100vh", width: "100%" }}>
      <nav
        style={{
          width: 64,
          minWidth: 64,
          background: "var(--bg-base)",
          borderRight: "1px solid var(--border-default)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          paddingTop: 16,
          gap: 4,
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 8,
            background: "var(--info-muted)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 24,
          }}
        >
          <Radio size={20} style={{ color: "var(--info)" }} />
        </div>

        {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            style={({ isActive }) => ({
              width: 44,
              height: 44,
              borderRadius: 4,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: isActive ? "var(--text-primary)" : "var(--text-muted)",
              background: isActive ? "var(--bg-surface)" : "transparent",
              textDecoration: "none",
              transition: "all 0.15s ease",
            })}
            title={label}
          >
            <Icon size={20} />
          </NavLink>
        ))}
      </nav>

      <main style={{ flex: 1, overflow: "hidden" }}>
        <Outlet />
      </main>
    </div>
  );
}
