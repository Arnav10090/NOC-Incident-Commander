// ABOUTME: Root application component with React Router configuration.
// ABOUTME: Routes: War Room (/), Incidents, Scenarios (/scenarios), Evaluation (/evaluation).

import { BrowserRouter, Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import WarRoom from "./pages/WarRoom";
import IncidentList from "./pages/IncidentList";
import IncidentDetail from "./pages/IncidentDetail";
import ScenarioLab from "./pages/ScenarioLab";
import Evaluation from "./pages/Evaluation";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<WarRoom />} />
          <Route
            path="/incidents"
            element={<IncidentList />}
          />
          <Route
            path="/incidents/:id"
            element={<IncidentDetail />}
          />
          <Route path="/scenarios" element={<ScenarioLab />} />
          <Route path="/evaluation" element={<Evaluation />} />
          <Route path="/settings" element={<Placeholder name="Settings" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

function Placeholder({ name }: { name: string }) {
  return (
    <div
      style={{
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "var(--text-muted)",
        fontSize: 18,
      }}
    >
      {name} — coming soon
    </div>
  );
}
