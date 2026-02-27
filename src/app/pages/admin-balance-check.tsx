import { FormEvent, useEffect, useMemo, useState } from "react";
import { Search, UserRound, WalletCards, LogOut } from "lucide-react";
import { useNavigate } from "react-router";
import { requestJson } from "../lib/api";

const AUTH_KEY = "points-auth-v1";

type Tx = {
  id: string;
  date: string;
  description: string;
  type: string;
  points: number;
  balance: number;
};

type Member = {
  memberId: string;
  fullName: string;
  email: string;
  memberSince: string;
  status: string;
  tier: string;
  points: number;
  transactions: Tx[];
};

type MemberSearchItem = {
  memberId: string;
  fullName: string;
  email: string;
  points: number;
  tier: string;
  status: string;
};

export default function AdminBalanceCheck() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [member, setMember] = useState<Member | null>(null);
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    username: "",
    password: "",
  });

  useEffect(() => {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return;
    try {
      const session = JSON.parse(raw);
      const memberId = String(session?.user?.memberId || "");
      if (memberId) {
        setQuery(memberId);
        void loadMember(memberId);
      }
    } catch {
      // ignore
    }
  }, []);

  const loadMember = async (memberId: string) => {
    try {
      setLoading(true);
      setError("");
      const payload = await requestJson<{ member: Member }>(`/api/member/${encodeURIComponent(memberId)}`);
      setMember(payload.member);
    } catch (e) {
      setMember(null);
      setError(e instanceof Error ? e.message : "Failed to load member.");
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (event?: FormEvent) => {
    event?.preventDefault();
    const q = query.trim();
    if (!q) {
      setError("Please enter a member ID.");
      return;
    }
    try {
      setLoading(true);
      setError("");
      const listPayload = await requestJson<{ members: MemberSearchItem[] }>(`/api/members?query=${encodeURIComponent(q)}`);
      const members = listPayload.members || [];
      if (members.length === 0) {
        setMember(null);
        setError("Member not found.");
        return;
      }

      const exact = members.find((m) => m.memberId.toLowerCase() === q.toLowerCase());
      const targetId = (exact || members[0]).memberId;
      setQuery(targetId);
      await loadMember(targetId);
    } catch (e) {
      setMember(null);
      setError(e instanceof Error ? e.message : "Search failed.");
    } finally {
      setLoading(false);
    }
  };

  const tableRows = useMemo(() => member?.transactions ?? [], [member]);

  const handleLogout = () => {
    localStorage.removeItem(AUTH_KEY);
    navigate("/login", { replace: true });
  };

  const handleCreateMember = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError("");
    setCreateSuccess("");
    if (!createForm.fullName.trim() || !createForm.email.trim() || !createForm.username.trim() || !createForm.password.trim()) {
      setCreateError("Full name, email, username, and password are required.");
      return;
    }

    try {
      setCreateLoading(true);
      const payload = await requestJson<{ member: Member; credentials: { username: string; password: string } }>(
        "/api/members",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(createForm),
        }
      );
      setCreateSuccess(`Created ${payload.member.memberId}. Login: ${payload.credentials.username}/${payload.credentials.password}`);
      setCreateForm({ fullName: "", email: "", phone: "", username: "", password: "" });
      setQuery(payload.member.memberId);
      setMember(payload.member);
      setCreateModalOpen(false);
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : "Failed to create account.");
    } finally {
      setCreateLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100">
      <main className="mx-auto max-w-7xl px-6 py-8">
        <div className="mb-5 flex items-start justify-between">
          <div>
            <h1 className="text-5xl font-semibold text-slate-900">Balance Check</h1>
            <p className="mt-3 text-xl text-slate-600">
              Enter your member number to view your balance and transaction history
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-3xl font-semibold text-slate-900">Member Lookup</h2>
          <p className="mt-2 text-xl text-slate-500">Search by Member ID, name, or email</p>
          <form onSubmit={handleSearch} className="mt-5 flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="12345"
                className="h-14 w-full rounded-xl border border-slate-200 bg-slate-50 pl-12 pr-4 text-xl text-slate-700 outline-none focus:border-slate-400"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="h-14 rounded-xl bg-slate-950 px-7 text-lg font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {loading ? "Searching..." : "Search"}
            </button>
          </form>
          {error ? <p className="mt-3 text-base text-red-600">{error}</p> : null}
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-3xl font-semibold text-slate-900">Create Account</h2>
              <p className="mt-2 text-xl text-slate-500">Add a new member user with starting points fixed at 0.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCreateError("");
                setCreateModalOpen(true);
              }}
              className="h-12 rounded-xl bg-slate-950 px-6 text-base font-semibold text-white hover:bg-slate-800"
            >
              Create Account
            </button>
          </div>
          {createSuccess ? <p className="mt-3 text-base text-emerald-600">{createSuccess}</p> : null}
        </section>

        {createModalOpen ? (
          <div className="fixed inset-0 z-50 bg-black/40 px-4 py-8" onClick={() => setCreateModalOpen(false)}>
            <div
              className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-3xl font-semibold text-slate-900">Create Member Account</h3>
                  <p className="mt-1 text-lg text-slate-500">Fill in details below. Starting points are always 0.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>

              <form onSubmit={handleCreateMember} className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <input
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm((prev) => ({ ...prev, fullName: e.target.value }))}
                  placeholder="Full Name"
                  className="h-12 rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-700 outline-none focus:border-slate-400"
                />
                <input
                  value={createForm.email}
                  onChange={(e) => setCreateForm((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="Email"
                  className="h-12 rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-700 outline-none focus:border-slate-400"
                />
                <input
                  value={createForm.phone}
                  onChange={(e) => setCreateForm((prev) => ({ ...prev, phone: e.target.value }))}
                  placeholder="Phone (optional)"
                  className="h-12 rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-700 outline-none focus:border-slate-400"
                />
                <input
                  value={createForm.username}
                  onChange={(e) => setCreateForm((prev) => ({ ...prev, username: e.target.value }))}
                  placeholder="Username"
                  className="h-12 rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-700 outline-none focus:border-slate-400"
                />
                <input
                  type="password"
                  value={createForm.password}
                  onChange={(e) => setCreateForm((prev) => ({ ...prev, password: e.target.value }))}
                  placeholder="Password"
                  className="h-12 rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-700 outline-none focus:border-slate-400"
                />
                <input
                  value="Starting Points: 0"
                  disabled
                  className="h-12 rounded-xl border border-slate-200 bg-slate-100 px-4 text-base font-semibold text-slate-700"
                />

                <div className="md:col-span-2 flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={createLoading}
                    className="h-12 rounded-xl bg-slate-950 px-6 text-base font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {createLoading ? "Creating..." : "Create Account"}
                  </button>
                  {createError ? <p className="text-base text-red-600">{createError}</p> : null}
                </div>
              </form>
            </div>
          </div>
        ) : null}

        {member ? (
          <>
            <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <article className="rounded-2xl border border-slate-200 bg-white p-6">
                <h3 className="mb-6 flex items-center gap-2 text-3xl font-semibold text-slate-900">
                  <UserRound className="h-6 w-6" />
                  Member Information
                </h3>
                <div className="space-y-4 text-xl">
                  <p><span className="text-slate-500">Member ID</span><br /><span className="font-semibold text-slate-900">{member.memberId}</span></p>
                  <p><span className="text-slate-500">Name</span><br /><span className="font-semibold text-slate-900">{member.fullName}</span></p>
                  <p><span className="text-slate-500">Email</span><br /><span className="font-semibold text-slate-900">{member.email}</span></p>
                  <p><span className="text-slate-500">Member Since</span><br /><span className="font-semibold text-slate-900">{member.memberSince}</span></p>
                </div>
              </article>

              <article className="rounded-2xl bg-gradient-to-br from-blue-500 to-blue-600 p-6 text-white">
                <h3 className="mb-6 flex items-center gap-2 text-3xl font-semibold">
                  <WalletCards className="h-6 w-6" />
                  Current Balance
                </h3>
                <p className="text-6xl font-bold">${Number(member.points).toLocaleString()}</p>
                <p className="mt-2 text-xl text-blue-100">Available Balance</p>
              </article>
            </section>

            <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
              <h3 className="text-3xl font-semibold text-slate-900">Transaction History</h3>
              <p className="mt-1 text-xl text-slate-500">Recent account activity and transactions</p>
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-lg text-slate-600">
                      <th className="py-3">Date</th>
                      <th className="py-3">Description</th>
                      <th className="py-3">Type</th>
                      <th className="py-3 text-right">Amount</th>
                      <th className="py-3 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableRows.length === 0 ? (
                      <tr>
                        <td className="py-5 text-lg text-slate-500" colSpan={5}>
                          No transactions found.
                        </td>
                      </tr>
                    ) : (
                      tableRows.map((tx) => {
                        const credit = tx.points > 0;
                        return (
                          <tr key={tx.id} className="border-b border-slate-100 text-lg">
                            <td className="py-3 text-slate-700">{tx.date}</td>
                            <td className="py-3 text-slate-900">{tx.description}</td>
                            <td className="py-3">
                              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${credit ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                                {credit ? "Credit" : "Debit"}
                              </span>
                            </td>
                            <td className={`py-3 text-right font-semibold ${credit ? "text-emerald-600" : "text-rose-600"}`}>
                              {credit ? "+" : ""}{tx.points}
                            </td>
                            <td className="py-3 text-right font-semibold text-slate-900">
                              {Number(tx.balance).toLocaleString()}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}
