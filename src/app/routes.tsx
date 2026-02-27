import { createBrowserRouter, Navigate, Outlet, useLocation } from "react-router";
import Root from "./root";
import Dashboard from "./pages/dashboard";
import EarnPoints from "./pages/earn-points";
import PointsActivity from "./pages/points-activity";
import Rewards from "./pages/rewards";
import Profile from "./pages/profile";
import Login from "./pages/login";
import AdminBalanceCheck from "./pages/admin-balance-check";

type Session = {
  token: string;
  user: {
    username: string;
    role: "admin" | "member";
    memberId: string;
  };
};

const AUTH_KEY = "points-auth-v1";

function getSession(): Session | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    const normalizedRole = parsed?.user?.role === "staff" ? "member" : parsed?.user?.role;
    return {
      ...parsed,
      user: {
        ...parsed.user,
        role: normalizedRole as "admin" | "member",
      },
    };
  } catch {
    return null;
  }
}

function HomeRedirect() {
  const session = getSession();
  if (!session) return <Navigate to="/login" replace />;
  return <Navigate to={`/${session.user.role}`} replace />;
}

function RoleLayout({ role }: { role: "admin" | "member" }) {
  const session = getSession();
  const location = useLocation();

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (session.user.role !== role) {
    return <Navigate to={`/${session.user.role}`} replace />;
  }

  return <Outlet />;
}

export const router = createBrowserRouter([
  { path: "/", Component: HomeRedirect },
  { path: "/login", Component: Login },
  {
    path: "/admin",
    Component: () => <RoleLayout role="admin" />,
    children: [
      { index: true, Component: AdminBalanceCheck },
    ],
  },
  {
    path: "/member",
    Component: () => <RoleLayout role="member" />,
    children: [
      {
        path: "",
        Component: Root,
        children: [
          { index: true, Component: Dashboard },
          { path: "earn", Component: EarnPoints },
          { path: "activity", Component: PointsActivity },
          { path: "rewards", Component: Rewards },
          { path: "profile", Component: Profile },
        ],
      },
    ],
  },
  { path: "/staff", Component: () => <Navigate to="/member" replace /> },
]);
