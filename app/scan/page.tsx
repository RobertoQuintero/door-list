import { DashboardSessionProvider } from "@/components/dashboard-session-provider";
import { DoorScanner } from "./scanner";
import "../dashboard/dashboard.css";
import "./scan.css";

export default function ScanPage() {
  return <DashboardSessionProvider><DoorScanner /></DashboardSessionProvider>;
}
