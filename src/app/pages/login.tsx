import { FormEvent, useState } from "react";
import { useNavigate } from "react-router";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { requestJson } from "../lib/api";

const AUTH_KEY = "points-auth-v1";

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("mem");
  const [password, setPassword] = useState("mem001");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!username.trim() || !password.trim()) {
      setError("Username and password are required.");
      return;
    }

    try {
      setLoading(true);
      const payload = await requestJson<{ user: { role: string } }>("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const role = payload.user.role === "staff" ? "member" : payload.user.role;
      const normalizedPayload = { ...payload, user: { ...payload.user, role } };
      
      localStorage.setItem(AUTH_KEY, JSON.stringify(normalizedPayload));
      navigate(`/${role}`, { replace: true });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-[#1A2B47]">Points Balance Login</h1>
        <p className="mt-1 text-sm text-gray-500">Sign in as Admin or Mem</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="username" className="mb-1 block text-sm font-medium text-gray-700">Username</label>
            <input
              id="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 outline-none focus:border-[#00A3AD]"
              placeholder="admin or mem"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-gray-700">Password</label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 pr-10 outline-none focus:border-[#00A3AD]"
                placeholder="Enter password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-500 hover:bg-gray-100"
                aria-label="Toggle password"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error ? <p className="text-sm text-red-600">{error}</p> : null}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1A2B47] px-4 py-2.5 font-medium text-white hover:brightness-110 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            {loading ? "Signing in..." : "Sign In"}
          </button>

          <div className="rounded-lg border border-[#00A3AD]/30 bg-[#e6f8fa] p-3 text-xs text-[#1A2B47]">
            <p><strong>Admin:</strong> admin / admin123</p>
            <p className="mt-1"><strong>Member:</strong> mem / mem001</p>
            <p className="mt-1"><strong>Member 2:</strong> mem2 / mem002</p>
          </div>
        </form>
      </div>
    </div>
  );
}
