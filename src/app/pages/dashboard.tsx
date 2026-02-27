import { useMemo, useState } from "react";
import { ArrowUpRight, ArrowDownRight, Clock, TrendingUp, Gift, Award, CheckCircle2, Shield, Medal, Trophy, Crown, Gem } from "lucide-react";
import { Link, useOutletContext } from "react-router";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Progress } from "../components/ui/progress";
import type { AppOutletContext } from "../types/app-context";

const tierLevels = [
  { name: "Bronze", min: 0, max: 5000, icon: Shield },
  { name: "Silver", min: 5000, max: 15000, icon: Medal },
  { name: "Gold", min: 15000, max: 30000, icon: Trophy },
  { name: "Platinum", min: 30000, max: 50000, icon: Crown },
  { name: "Diamond", min: 50000, max: 50000, icon: Gem },
] as const;

export default function Dashboard() {
  const { user } = useOutletContext<AppOutletContext>();
  const [selectedTier, setSelectedTier] = useState<(typeof tierLevels)[number]["name"]>(user.tier);

  const projectedBalance = user.points + user.pendingPoints;
  const currentTierIndex = tierLevels.findIndex((tier) => tier.name === user.tier);
  const currentTierData = tierLevels[Math.max(0, currentTierIndex)];
  const nextTierData = tierLevels[currentTierIndex + 1] ?? null;
  const maxTierCap = tierLevels[tierLevels.length - 1].max;
  const tierProgress = Math.min(100, (user.lifetimePoints / maxTierCap) * 100);

  const selectedTierInfo = useMemo(
    () => tierLevels.find((tier) => tier.name === selectedTier) ?? tierLevels[0],
    [selectedTier]
  );

  const loyaltyCapabilities = [
    "Earn points automatically when I make a purchase",
    "See points earned displayed on receipt / POS",
    "Earn points for app downloads / completing profile / survey completion",
    "Projected point balance based on pending transactions",
    "Lifetime points earned",
    "Use points as partial payment / apply points automatically at checkout",
    "Reserve rewards before redeeming",
    "Gift points to another member",
    "Redeem points online for delivery",
    "Cancel redemption and restore points",
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 mt-1">Welcome back, {user.fullName.split(" ")[0]}!</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-6 bg-gradient-to-br from-sky-600 to-sky-500 text-white border-0">
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="text-white/90 text-sm font-medium">Current Balance</p>
              <h2 className="text-3xl font-bold mt-2 text-white">{user.points.toLocaleString()}</h2>
              <p className="text-white/90 text-sm mt-1">points</p>
            </div>
            <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
              <Award className="w-5 h-5" />
            </div>
          </div>
          <div className="flex items-center gap-2 text-white/90 text-sm">
            <TrendingUp className="w-4 h-4" />
            <span>+{user.earnedThisMonth} this month</span>
          </div>
        </Card>

        <Card className="p-6 border-sky-200 bg-sky-50/50">
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="text-gray-600 text-sm font-medium">Pending Points</p>
              <h2 className="text-3xl font-bold text-gray-900 mt-2">{user.pendingPoints}</h2>
              <p className="text-gray-500 text-sm mt-1">processing</p>
            </div>
            <div className="w-10 h-10 bg-sky-100 rounded-lg flex items-center justify-center">
              <Clock className="w-5 h-5 text-sky-600" />
            </div>
          </div>
          <p className="text-sky-700 text-sm">Projected: {projectedBalance.toLocaleString()} pts</p>
        </Card>

        <Card className="p-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="text-gray-600 text-sm font-medium">Earned This Month</p>
              <h2 className="text-3xl font-bold text-gray-900 mt-2">{user.earnedThisMonth}</h2>
              <p className="text-gray-500 text-sm mt-1">points</p>
            </div>
            <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
              <ArrowUpRight className="w-5 h-5 text-green-600" />
            </div>
          </div>
          <p className="text-gray-600 text-sm">
            {user.transactions.filter((t) => t.type === "earned" && new Date(t.date).getMonth() === new Date().getMonth()).length} transactions
          </p>
        </Card>

        <Card className="p-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="text-gray-600 text-sm font-medium">Redeemed This Month</p>
              <h2 className="text-3xl font-bold text-gray-900 mt-2">{user.redeemedThisMonth}</h2>
              <p className="text-gray-500 text-sm mt-1">points</p>
            </div>
            <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
              <ArrowDownRight className="w-5 h-5 text-orange-600" />
            </div>
          </div>
          <p className="text-gray-600 text-sm">
            {user.transactions.filter((t) => t.type === "redeemed" && new Date(t.date).getMonth() === new Date().getMonth()).length} redemptions
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-gray-900">Lifetime Points</h3>
              <p className="text-gray-500 text-sm mt-1">Total points earned since joining</p>
            </div>
            <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-purple-600" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <h2 className="text-4xl font-bold text-gray-900">{user.lifetimePoints.toLocaleString()}</h2>
            <p className="text-gray-500">points</p>
          </div>
          <p className="text-sm text-gray-600 mt-3">Member since {user.memberSince}</p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-xl font-semibold text-gray-900">Tier Progress</h3>
              <p className="text-gray-500 text-sm mt-1">{nextTierData ? `Progress to ${nextTierData.name}` : "Maximum tier achieved!"}</p>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold bg-gradient-to-r from-sky-600 to-sky-500 text-white">
              <currentTierData.icon className="w-4 h-4" />
              {user.tier}
            </div>
          </div>

          <div className="mb-4 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
            {tierLevels.map((tier) => {
              const TierIcon = tier.icon;
              const isCurrent = tier.name === user.tier;
              const isReached = user.lifetimePoints >= tier.min;
              const isSelected = selectedTier === tier.name;
              return (
                <button
                  key={tier.name}
                  type="button"
                  onClick={() => setSelectedTier(tier.name)}
                  className={`rounded-lg border px-3 py-2 text-sm flex items-center gap-2 text-left ${
                    isSelected
                      ? "border-[#00A3AD] bg-[#e6f8fa] text-[#1A2B47] font-semibold"
                      : isCurrent
                      ? "border-[#00A3AD]/40 bg-[#f0fbfc] text-[#1A2B47]"
                      : isReached
                      ? "border-gray-200 bg-white text-gray-700"
                      : "border-gray-100 bg-gray-50 text-gray-400"
                  }`}
                >
                  <TierIcon className="w-4 h-4" />
                  <span>{tier.name}</span>
                </button>
              );
            })}
          </div>

          <p className="text-sm text-gray-600 mb-3">
            <strong>{selectedTierInfo.name}</strong> starts at {selectedTierInfo.min.toLocaleString()} lifetime points.
          </p>

          <div className="space-y-2">
            <Progress value={tierProgress} className="h-3" />
            <div className="flex items-center justify-between text-sm gap-2">
              <span className="text-gray-600">{user.lifetimePoints.toLocaleString()} / {maxTierCap.toLocaleString()} points</span>
              {nextTierData ? (
                <span className="text-sky-600 font-medium text-right">
                  {Math.max(nextTierData.min - user.lifetimePoints, 0).toLocaleString()} to {nextTierData.name}
                </span>
              ) : null}
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link to="earn">
          <Card className="p-6 hover:shadow-lg transition-shadow cursor-pointer border-sky-200 bg-gradient-to-br from-sky-50/50 to-white">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-sky-100 rounded-xl flex items-center justify-center">
                <Gift className="w-6 h-6 text-sky-600" />
              </div>
              <div>
                <h4 className="font-semibold text-gray-900">Earn More Points</h4>
                <p className="text-sm text-gray-500 mt-1">Complete tasks and earn rewards</p>
              </div>
            </div>
          </Card>
        </Link>

        <Link to="rewards">
          <Card className="p-6 hover:shadow-lg transition-shadow cursor-pointer border-orange-200 bg-gradient-to-br from-orange-50/50 to-white">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-orange-100 rounded-xl flex items-center justify-center">
                <Award className="w-6 h-6 text-orange-600" />
              </div>
              <div>
                <h4 className="font-semibold text-gray-900">Redeem Rewards</h4>
                <p className="text-sm text-gray-500 mt-1">Browse available rewards</p>
              </div>
            </div>
          </Card>
        </Link>

        <Link to="activity">
          <Card className="p-6 hover:shadow-lg transition-shadow cursor-pointer border-blue-200 bg-gradient-to-br from-blue-50/50 to-white">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <h4 className="font-semibold text-gray-900">View Activity</h4>
                <p className="text-sm text-gray-500 mt-1">Track your transactions</p>
              </div>
            </div>
          </Card>
        </Link>
      </div>

      <Card className="p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-semibold text-gray-900 text-lg">Loyalty Program Capabilities</h3>
            <p className="text-sm text-gray-600 mt-1">End-to-end earning and redemption experience aligned to your requested flow</p>
          </div>
          <Badge variant="outline" className="text-sky-700 border-sky-200">
            {loyaltyCapabilities.length} features
          </Badge>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {loyaltyCapabilities.map((feature) => (
            <div key={feature} className="rounded-xl border border-gray-200 p-3 bg-white flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-sky-600 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-gray-700">{feature}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
