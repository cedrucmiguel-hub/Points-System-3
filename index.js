import express from "express";
import dotenv from "dotenv";
import pool from "./db.js";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
let dbReady = false;
const memoryTasks = new Set();
const memoryMembers = new Map();
const memoryTransactionsByMember = new Map();

const DEFAULT_MEMBER = {
  memberId: "ZUS2024001",
  fullName: "Sarah Anderson",
  email: "sarah.anderson@email.com",
  phone: "+1 (555) 123-4567",
  profileImage: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80",
  memberSince: "January 15, 2020",
  status: "Active",
  points: 2475,
  pendingPoints: 350,
  lifetimePoints: 48920,
  expiringPoints: 150,
  daysUntilExpiry: 7,
  earnedThisMonth: 845,
  redeemedThisMonth: 420,
  profileComplete: true,
  hasDownloadedApp: true,
  surveysCompleted: 5,
};

const SECOND_MEMBER = {
  memberId: "ZUS2024002",
  fullName: "Miguel Cruz",
  email: "miguel.cruz@email.com",
  phone: "+1 (555) 987-6543",
  profileImage: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80",
  memberSince: "March 5, 2024",
  status: "Active",
  points: 1320,
  pendingPoints: 120,
  lifetimePoints: 6320,
  expiringPoints: 80,
  daysUntilExpiry: 10,
  earnedThisMonth: 410,
  redeemedThisMonth: 120,
  profileComplete: true,
  hasDownloadedApp: true,
  surveysCompleted: 2,
};

const DEFAULT_MEMBERS = [DEFAULT_MEMBER, SECOND_MEMBER];

const SAMPLE_USERS = [
  { username: "admin", password: "admin123", role: "admin", memberId: "ZUS2024001" },
  { username: "mem", password: "mem001", role: "member", memberId: "ZUS2024001" },
  { username: "staff", password: "staff123", role: "member", memberId: "ZUS2024001" },
  { username: "mem2", password: "mem002", role: "member", memberId: "ZUS2024002" },
];

const DEFAULT_PROFILE_IMAGE = "https://images.unsplash.com/photo-1521119989659-a83eee488004?auto=format&fit=crop&w=300&q=80";

function resolveMemberLogin(username, password) {
  // Supports mem/mem001, mem2/mem002, mem3/mem003...
  if (!username.startsWith("mem")) return null;
  const suffix = username.slice(3);
  const n = suffix === "" ? 1 : Number(suffix);
  if (!Number.isInteger(n) || n <= 0) return null;
  const expectedPassword = `mem${String(n).padStart(3, "0")}`;
  if (password !== expectedPassword) return null;
  const memberId = `ZUS${String(2024000 + n)}`;
  return { username, role: "member", memberId };
}

app.use(express.json());
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

function tierByLifetimePoints(points) {
  if (points >= 50000) return "Diamond";
  if (points >= 30000) return "Platinum";
  if (points >= 15000) return "Gold";
  if (points >= 5000) return "Silver";
  return "Bronze";
}

function shouldUseMemoryFallback(error) {
  const msg = String(error?.message || error || "").toLowerCase();
  return (
    msg.includes("relation") ||
    msg.includes("does not exist") ||
    msg.includes("timeout") ||
    msg.includes("connect") ||
    msg.includes("closed") ||
    msg.includes("econn")
  );
}

function initMemoryMember() {
  memoryMembers.clear();
  memoryTransactionsByMember.clear();
  DEFAULT_MEMBERS.forEach((seed) => {
    memoryMembers.set(seed.memberId, {
      ...seed,
      tier: tierByLifetimePoints(seed.lifetimePoints),
    });
    memoryTransactionsByMember.set(seed.memberId, []);
  });
}

function getMemoryMember(memberId) {
  const memoryMember = memoryMembers.get(memberId);
  if (!memoryMember) return null;
  const tx = memoryTransactionsByMember.get(memberId) || [];
  return {
    ...memoryMember,
    transactions: [...tx].sort((a, b) => new Date(b.date) - new Date(a.date)),
  };
}

function writeMemoryTransaction({ memberId, description, type, points, category, receiptId }) {
  const memoryMember = memoryMembers.get(memberId);
  if (!memoryMember) throw new Error("Member not found.");
  const memoryTransactions = memoryTransactionsByMember.get(memberId) || [];

  let pointsBalance = Number(memoryMember.points);
  let pendingPoints = Number(memoryMember.pendingPoints);
  let lifetimePoints = Number(memoryMember.lifetimePoints);
  let earnedThisMonth = Number(memoryMember.earnedThisMonth);
  let redeemedThisMonth = Number(memoryMember.redeemedThisMonth);
  let surveysCompleted = Number(memoryMember.surveysCompleted);

  if (type === "earned") {
    pointsBalance += points;
    lifetimePoints += points;
    earnedThisMonth += points;
  } else if (type === "redeemed" || type === "gifted") {
    if (pointsBalance < points) throw new Error("Not enough points.");
    pointsBalance -= points;
    redeemedThisMonth += points;
  } else if (type === "pending") {
    pendingPoints += points;
  } else if (type === "expired") {
    pointsBalance = Math.max(0, pointsBalance - points);
  }

  if (String(description).toLowerCase().includes("survey completion") && type === "earned") {
    surveysCompleted += 1;
  }

  memoryMembers.set(memberId, {
    ...memoryMember,
    points: pointsBalance,
    pendingPoints,
    lifetimePoints,
    earnedThisMonth,
    redeemedThisMonth,
    surveysCompleted,
    tier: tierByLifetimePoints(lifetimePoints),
  });

  memoryTransactions.unshift({
    id: String(Date.now() + Math.floor(Math.random() * 1000)),
    date: new Date().toISOString().slice(0, 10),
    description,
    type,
    points,
    balance: pointsBalance,
    category: category || undefined,
    receiptId: receiptId || undefined,
  });
  memoryTransactionsByMember.set(memberId, memoryTransactions);
}

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS member_accounts (
      member_id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      profile_image TEXT NOT NULL,
      member_since TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      tier TEXT NOT NULL DEFAULT 'Bronze',
      points INTEGER NOT NULL DEFAULT 0,
      pending_points INTEGER NOT NULL DEFAULT 0,
      lifetime_points INTEGER NOT NULL DEFAULT 0,
      expiring_points INTEGER NOT NULL DEFAULT 0,
      days_until_expiry INTEGER NOT NULL DEFAULT 0,
      earned_this_month INTEGER NOT NULL DEFAULT 0,
      redeemed_this_month INTEGER NOT NULL DEFAULT 0,
      profile_complete BOOLEAN NOT NULL DEFAULT true,
      has_downloaded_app BOOLEAN NOT NULL DEFAULT true,
      surveys_completed INTEGER NOT NULL DEFAULT 0
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS point_transactions (
      id BIGSERIAL PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES member_accounts(member_id) ON DELETE CASCADE,
      tx_date DATE NOT NULL DEFAULT CURRENT_DATE,
      description TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('earned','redeemed','expired','pending','gifted')),
      points INTEGER NOT NULL,
      balance INTEGER NOT NULL,
      category TEXT,
      receipt_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS auth_users (
      username TEXT PRIMARY KEY,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin','member')),
      member_id TEXT NOT NULL REFERENCES member_accounts(member_id) ON DELETE CASCADE
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS member_tasks (
      member_id TEXT NOT NULL REFERENCES member_accounts(member_id) ON DELETE CASCADE,
      task_id TEXT NOT NULL,
      completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (member_id, task_id)
    )
  `);

  for (const seed of DEFAULT_MEMBERS) {
    const memberExists = await pool.query(
      `SELECT member_id FROM member_accounts WHERE member_id = $1`,
      [seed.memberId]
    );
    if (memberExists.rowCount > 0) continue;
    await pool.query(
      `INSERT INTO member_accounts (
        member_id, full_name, email, phone, profile_image, member_since, status, tier,
        points, pending_points, lifetime_points, expiring_points, days_until_expiry,
        earned_this_month, redeemed_this_month, profile_complete, has_downloaded_app, surveys_completed
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18
      )`,
      [
        seed.memberId,
        seed.fullName,
        seed.email,
        seed.phone,
        seed.profileImage,
        seed.memberSince,
        seed.status,
        tierByLifetimePoints(seed.lifetimePoints),
        seed.points,
        seed.pendingPoints,
        seed.lifetimePoints,
        seed.expiringPoints,
        seed.daysUntilExpiry,
        seed.earnedThisMonth,
        seed.redeemedThisMonth,
        seed.profileComplete,
        seed.hasDownloadedApp,
        seed.surveysCompleted,
      ]
    );
  }

  for (const u of SAMPLE_USERS) {
    await pool.query(
      `INSERT INTO auth_users (username, password, role, member_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (username) DO NOTHING`,
      [u.username, u.password, u.role, u.memberId]
    );
  }
}

async function getMember(memberId) {
  if (!dbReady) {
    return getMemoryMember(memberId);
  }

  const userResult = await pool.query(
    `SELECT * FROM member_accounts WHERE member_id = $1`,
    [memberId]
  );
  if (userResult.rowCount === 0) return null;
  const row = userResult.rows[0];

  const txResult = await pool.query(
    `SELECT id, tx_date, description, type, points, balance, category, receipt_id
     FROM point_transactions
     WHERE member_id = $1
     ORDER BY created_at DESC
     LIMIT 200`,
    [memberId]
  );

  const transactions = txResult.rows.map((tx) => ({
    id: String(tx.id),
    date: tx.tx_date,
    description: tx.description,
    type: tx.type,
    points: Number(tx.points),
    balance: Number(tx.balance),
    category: tx.category || undefined,
    receiptId: tx.receipt_id || undefined,
  }));

  return {
    memberId: row.member_id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    profileImage: row.profile_image,
    tier: row.tier,
    memberSince: row.member_since,
    status: row.status,
    points: Number(row.points),
    pendingPoints: Number(row.pending_points),
    lifetimePoints: Number(row.lifetime_points),
    expiringPoints: Number(row.expiring_points),
    daysUntilExpiry: Number(row.days_until_expiry),
    earnedThisMonth: Number(row.earned_this_month),
    redeemedThisMonth: Number(row.redeemed_this_month),
    profileComplete: Boolean(row.profile_complete),
    hasDownloadedApp: Boolean(row.has_downloaded_app),
    surveysCompleted: Number(row.surveys_completed),
    transactions,
  };
}

async function searchMembers(query) {
  const q = String(query || "").trim().toLowerCase();

  if (!dbReady) {
    const rows = Array.from(memoryMembers.values())
      .filter((m) => {
        if (!q) return true;
        return (
          String(m.memberId).toLowerCase().includes(q) ||
          String(m.fullName).toLowerCase().includes(q) ||
          String(m.email).toLowerCase().includes(q)
        );
      })
      .map((m) => ({
        memberId: m.memberId,
        fullName: m.fullName,
        email: m.email,
        points: m.points,
        tier: m.tier,
        status: m.status,
      }));
    return rows;
  }

  const result = await pool.query(
    `SELECT member_id, full_name, email, points, tier, status
     FROM member_accounts
     WHERE $1 = '' OR lower(member_id) LIKE '%' || $1 || '%' OR lower(full_name) LIKE '%' || $1 || '%' OR lower(email) LIKE '%' || $1 || '%'
     ORDER BY member_id ASC
     LIMIT 50`,
    [q]
  );

  return result.rows.map((r) => ({
    memberId: r.member_id,
    fullName: r.full_name,
    email: r.email,
    points: Number(r.points),
    tier: r.tier,
    status: r.status,
  }));
}

async function getNextMemberId() {
  if (!dbReady) {
    const ids = Array.from(memoryMembers.keys());
    const max = ids.reduce((acc, id) => {
      const m = String(id).match(/^ZUS(\d+)$/i);
      if (!m) return acc;
      return Math.max(acc, Number(m[1]));
    }, 0);
    return `ZUS${max + 1}`;
  }

  const result = await pool.query(`SELECT member_id FROM member_accounts`);
  const max = result.rows.reduce((acc, row) => {
    const m = String(row.member_id || "").match(/^ZUS(\d+)$/i);
    if (!m) return acc;
    return Math.max(acc, Number(m[1]));
  }, 0);
  return `ZUS${max + 1}`;
}

async function writeTransaction(client, { memberId, description, type, points, category, receiptId }) {
  const current = await client.query(
    `SELECT points, pending_points, lifetime_points, earned_this_month, redeemed_this_month, surveys_completed
     FROM member_accounts WHERE member_id = $1 FOR UPDATE`,
    [memberId]
  );
  if (current.rowCount === 0) throw new Error("Member not found.");

  const row = current.rows[0];
  let pointsBalance = Number(row.points);
  let pendingPoints = Number(row.pending_points);
  let lifetimePoints = Number(row.lifetime_points);
  let earnedThisMonth = Number(row.earned_this_month);
  let redeemedThisMonth = Number(row.redeemed_this_month);
  let surveysCompleted = Number(row.surveys_completed);

  if (type === "earned") {
    pointsBalance += points;
    lifetimePoints += points;
    earnedThisMonth += points;
  } else if (type === "redeemed" || type === "gifted") {
    if (pointsBalance < points) {
      throw new Error("Not enough points.");
    }
    pointsBalance -= points;
    redeemedThisMonth += points;
  } else if (type === "pending") {
    pendingPoints += points;
  } else if (type === "expired") {
    pointsBalance = Math.max(0, pointsBalance - points);
  }

  if (description.toLowerCase().includes("survey completion") && type === "earned") {
    surveysCompleted += 1;
  }

  const tier = tierByLifetimePoints(lifetimePoints);

  await client.query(
    `UPDATE member_accounts
     SET points = $2, pending_points = $3, lifetime_points = $4, tier = $5,
         earned_this_month = $6, redeemed_this_month = $7, surveys_completed = $8
     WHERE member_id = $1`,
    [memberId, pointsBalance, pendingPoints, lifetimePoints, tier, earnedThisMonth, redeemedThisMonth, surveysCompleted]
  );

  await client.query(
    `INSERT INTO point_transactions (member_id, description, type, points, balance, category, receipt_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [memberId, description, type, points, pointsBalance, category || null, receiptId || null]
  );
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "OK", message: "API is running" });
});

app.post("/api/login", async (req, res) => {
  try {
    const username = String(req.body?.username || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!username || !password) {
      return res.status(400).json({ error: "Username and password are required" });
    }

    let user = SAMPLE_USERS.find((entry) => entry.username === username && entry.password === password);

    if (!user && dbReady) {
      const dbUserResult = await pool.query(
        `SELECT username, role, member_id FROM auth_users WHERE username = $1 AND password = $2 LIMIT 1`,
        [username, password]
      );
      if (dbUserResult.rowCount > 0) {
        const row = dbUserResult.rows[0];
        user = {
          username: row.username,
          role: row.role,
          memberId: row.member_id,
        };
      }
    }

    if (!user) {
      const mapped = resolveMemberLogin(username, password);
      if (mapped) {
        const exists = await getMember(mapped.memberId);
        if (exists) {
          user = mapped;
        }
      }
    }

    if (!user) {
      return res.status(401).json({
        error: "Invalid username or password",
        hint: "Try admin/admin123, mem/mem001, mem2/mem002",
      });
    }

    return res.json({
      token: `demo-token-${Date.now()}`,
      user: { username: user.username, role: user.role, memberId: user.memberId },
    });
  } catch (error) {
    return res.status(500).json({ error: "Login failed", details: String(error.message || error) });
  }
});

app.get("/api/members", async (req, res) => {
  try {
    const query = String(req.query?.query || "");
    const members = await searchMembers(query);
    return res.json({ members });
  } catch (error) {
    if (shouldUseMemoryFallback(error)) {
      dbReady = false;
      const query = String(req.query?.query || "");
      const members = await searchMembers(query);
      return res.json({ members });
    }
    return res.status(500).json({ error: "Failed to search members", details: String(error.message || error) });
  }
});

app.post("/api/members", async (req, res) => {
  try {
    const fullName = String(req.body?.fullName || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const phone = String(req.body?.phone || "").trim();
    const username = String(req.body?.username || "").trim().toLowerCase();
    const password = String(req.body?.password || "").trim();

    if (!fullName || !email || !username || !password) {
      return res.status(400).json({ error: "fullName, email, username, and password are required." });
    }

    const memberId = await getNextMemberId();
    const memberSince = new Date().toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });

    if (!dbReady) {
      const exists = SAMPLE_USERS.some((u) => u.username === username);
      if (exists) return res.status(409).json({ error: "Username already exists." });

      const newMember = {
        memberId,
        fullName,
        email,
        phone: phone || "N/A",
        profileImage: DEFAULT_PROFILE_IMAGE,
        memberSince,
        status: "Active",
        points: 0,
        pendingPoints: 0,
        lifetimePoints: 0,
        expiringPoints: 0,
        daysUntilExpiry: 0,
        earnedThisMonth: 0,
        redeemedThisMonth: 0,
        profileComplete: false,
        hasDownloadedApp: false,
        surveysCompleted: 0,
        tier: "Bronze",
      };

      memoryMembers.set(memberId, newMember);
      memoryTransactionsByMember.set(memberId, []);
      SAMPLE_USERS.push({ username, password, role: "member", memberId });
      return res.status(201).json({ member: getMemoryMember(memberId), credentials: { username, password } });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const userExists = await client.query(`SELECT username FROM auth_users WHERE username = $1`, [username]);
      if (userExists.rowCount > 0) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "Username already exists." });
      }

      await client.query(
        `INSERT INTO member_accounts (
          member_id, full_name, email, phone, profile_image, member_since, status, tier,
          points, pending_points, lifetime_points, expiring_points, days_until_expiry,
          earned_this_month, redeemed_this_month, profile_complete, has_downloaded_app, surveys_completed
        ) VALUES (
          $1,$2,$3,$4,$5,$6,'Active','Bronze',0,0,0,0,0,0,0,false,false,0
        )`,
        [memberId, fullName, email, phone || "N/A", DEFAULT_PROFILE_IMAGE, memberSince]
      );

      await client.query(
        `INSERT INTO auth_users (username, password, role, member_id) VALUES ($1, $2, 'member', $3)`,
        [username, password, memberId]
      );
      await client.query("COMMIT");
      SAMPLE_USERS.push({ username, password, role: "member", memberId });
      const member = await getMember(memberId);
      return res.status(201).json({ member, credentials: { username, password } });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    if (shouldUseMemoryFallback(error)) {
      dbReady = false;
      return res.status(503).json({ error: "Database unavailable. Retry in memory mode." });
    }
    return res.status(500).json({ error: "Failed to create member", details: String(error.message || error) });
  }
});

app.get("/api/member/:memberId", async (req, res) => {
  try {
    const member = await getMember(req.params.memberId);
    if (!member) return res.status(404).json({ error: "Member not found" });
    return res.json({ member });
  } catch (error) {
    if (shouldUseMemoryFallback(error)) {
      dbReady = false;
      const member = getMemoryMember(req.params.memberId);
      if (!member) return res.status(404).json({ error: "Member not found" });
      return res.json({ member });
    }
    return res.status(500).json({ error: "Failed to fetch member", details: String(error.message || error) });
  }
});

app.get("/api/tasks/:memberId", async (req, res) => {
  try {
    if (!dbReady) {
      if (!getMemoryMember(req.params.memberId)) {
        return res.status(404).json({ error: "Member not found" });
      }
      return res.json({
        completedTaskIds: Array.from(memoryTasks)
          .filter((v) => v.startsWith(`${req.params.memberId}:`))
          .map((v) => v.split(":")[1]),
      });
    }

    const result = await pool.query(
      `SELECT task_id FROM member_tasks WHERE member_id = $1`,
      [req.params.memberId]
    );
    return res.json({ completedTaskIds: result.rows.map((r) => r.task_id) });
  } catch (error) {
    if (shouldUseMemoryFallback(error)) {
      dbReady = false;
      if (!getMemoryMember(req.params.memberId)) {
        return res.status(404).json({ error: "Member not found" });
      }
      return res.json({
        completedTaskIds: Array.from(memoryTasks)
          .filter((v) => v.startsWith(`${req.params.memberId}:`))
          .map((v) => v.split(":")[1]),
      });
    }
    return res.status(500).json({ error: "Failed to fetch tasks", details: String(error.message || error) });
  }
});

app.post("/api/tasks/complete", async (req, res) => {
  const memberId = String(req.body?.memberId || "").trim();
  const taskId = String(req.body?.taskId || "").trim();
  const title = String(req.body?.title || "Task Completion").trim();
  const points = Number(req.body?.points || 0);
  if (!memberId || !taskId || points <= 0) {
    return res.status(400).json({ error: "Invalid task request" });
  }

  if (!dbReady) {
    if (!getMemoryMember(memberId)) {
      return res.status(404).json({ error: "Member not found" });
    }
    const key = `${memberId}:${taskId}`;
    if (memoryTasks.has(key)) {
      return res.status(409).json({ error: "Task already completed" });
    }
    memoryTasks.add(key);
    try {
      writeMemoryTransaction({
        memberId,
        description: `${title} Bonus`,
        type: "earned",
        points,
        category: "Task",
      });
      return res.json({ member: getMemoryMember(memberId) });
    } catch (error) {
      return res.status(400).json({ error: String(error.message || error) });
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const exists = await client.query(
      `SELECT task_id FROM member_tasks WHERE member_id = $1 AND task_id = $2`,
      [memberId, taskId]
    );
    if (exists.rowCount > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Task already completed" });
    }

    await client.query(
      `INSERT INTO member_tasks (member_id, task_id) VALUES ($1, $2)`,
      [memberId, taskId]
    );
    await writeTransaction(client, {
      memberId,
      description: `${title} Bonus`,
      type: "earned",
      points,
      category: "Task",
    });
    await client.query("COMMIT");
    const member = await getMember(memberId);
    return res.json({ member });
  } catch (error) {
    await client.query("ROLLBACK");
    if (shouldUseMemoryFallback(error)) {
      dbReady = false;
      const key = `${memberId}:${taskId}`;
      if (memoryTasks.has(key)) {
        return res.status(409).json({ error: "Task already completed" });
      }
      memoryTasks.add(key);
      try {
        writeMemoryTransaction({
          memberId,
          description: `${title} Bonus`,
          type: "earned",
          points,
          category: "Task",
        });
        return res.json({ member: getMemoryMember(memberId) });
      } catch (inner) {
        return res.status(400).json({ error: String(inner.message || inner) });
      }
    }
    return res.status(500).json({ error: String(error.message || error) });
  } finally {
    client.release();
  }
});

app.post("/api/points/earn", async (req, res) => {
  const memberId = String(req.body?.memberId || "").trim();
  const points = Number(req.body?.points || 0);
  const description = String(req.body?.description || "Points Earned").trim();
  const category = String(req.body?.category || "Bonus").trim();
  const receiptId = req.body?.receiptId ? String(req.body.receiptId) : null;
  const type = req.body?.type === "pending" ? "pending" : "earned";

  if (!memberId || !Number.isFinite(points) || points <= 0) {
    return res.status(400).json({
      error: "Invalid points request",
      required: {
        memberId: "string (e.g. ZUS2024001)",
        points: "number > 0",
      },
      received: { memberId, points: req.body?.points },
    });
  }

  if (!dbReady) {
    try {
      writeMemoryTransaction({ memberId, description, type, points, category, receiptId });
      return res.json({ member: getMemoryMember(memberId) });
    } catch (error) {
      return res.status(400).json({ error: String(error.message || error) });
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await writeTransaction(client, { memberId, description, type, points, category, receiptId });
    await client.query("COMMIT");
    const member = await getMember(memberId);
    return res.json({ member });
  } catch (error) {
    await client.query("ROLLBACK");
    if (shouldUseMemoryFallback(error)) {
      dbReady = false;
      try {
        writeMemoryTransaction({ memberId, description, type, points, category, receiptId });
        return res.json({ member: getMemoryMember(memberId) });
      } catch (inner) {
        return res.status(400).json({ error: String(inner.message || inner) });
      }
    }
    return res.status(500).json({ error: String(error.message || error) });
  } finally {
    client.release();
  }
});

app.post("/api/points/redeem", async (req, res) => {
  const memberId = String(req.body?.memberId || "").trim();
  const points = Number(req.body?.points || 0);
  const description = String(req.body?.description || "Reward Redemption").trim();
  const category = String(req.body?.category || "Reward").trim();
  const type = req.body?.type === "gifted" ? "gifted" : "redeemed";

  if (!memberId || !Number.isFinite(points) || points <= 0) {
    return res.status(400).json({
      error: "Invalid points request",
      required: {
        memberId: "string (e.g. ZUS2024001)",
        points: "number > 0",
      },
      received: { memberId, points: req.body?.points },
    });
  }

  if (!dbReady) {
    try {
      writeMemoryTransaction({ memberId, description, type, points, category });
      return res.json({ member: getMemoryMember(memberId) });
    } catch (error) {
      return res.status(400).json({ error: String(error.message || error) });
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await writeTransaction(client, { memberId, description, type, points, category });
    await client.query("COMMIT");
    const member = await getMember(memberId);
    return res.json({ member });
  } catch (error) {
    await client.query("ROLLBACK");
    if (shouldUseMemoryFallback(error)) {
      dbReady = false;
      try {
        writeMemoryTransaction({ memberId, description, type, points, category });
        return res.json({ member: getMemoryMember(memberId) });
      } catch (inner) {
        return res.status(400).json({ error: String(inner.message || inner) });
      }
    }
    return res.status(400).json({ error: String(error.message || error) });
  } finally {
    client.release();
  }
});

app.put("/api/member/:memberId/profile", async (req, res) => {
  try {
    const memberId = req.params.memberId;
    const fullName = String(req.body?.fullName || "").trim();
    const email = String(req.body?.email || "").trim();
    const phone = String(req.body?.phone || "").trim();
    const profileImage = String(req.body?.profileImage || "").trim();
    if (!dbReady) {
      const memoryMember = memoryMembers.get(memberId);
      if (!memoryMember) {
        return res.status(404).json({ error: "Member not found" });
      }
      memoryMembers.set(memberId, {
        ...memoryMember,
        fullName: fullName || memoryMember.fullName,
        email: email || memoryMember.email,
        phone: phone || memoryMember.phone,
        profileImage: profileImage || memoryMember.profileImage,
      });
      return res.json({ member: getMemoryMember(memberId) });
    }

    await pool.query(
      `UPDATE member_accounts
       SET full_name = COALESCE(NULLIF($2, ''), full_name),
           email = COALESCE(NULLIF($3, ''), email),
           phone = COALESCE(NULLIF($4, ''), phone),
           profile_image = COALESCE(NULLIF($5, ''), profile_image)
       WHERE member_id = $1`,
      [memberId, fullName, email, phone, profileImage]
    );
    const member = await getMember(memberId);
    return res.json({ member });
  } catch (error) {
    if (shouldUseMemoryFallback(error)) {
      dbReady = false;
      if (!getMemoryMember(req.params.memberId)) {
        return res.status(404).json({ error: "Member not found" });
      }
      return res.json({ member: getMemoryMember(req.params.memberId) });
    }
    return res.status(500).json({ error: "Failed to update profile", details: String(error.message || error) });
  }
});

app.get("/", async (_req, res) => {
  if (!dbReady) {
    return res.json({ status: "OK", dbTime: null, mode: "memory" });
  }
  try {
    const result = await pool.query("SELECT NOW()");
    res.json({
      status: "OK",
      dbTime: result.rows[0].now,
    });
  } catch (_err) {
    res.status(500).json({ error: "Database not connected" });
  }
});

app.listen(PORT, () => {
  console.log(`Loyalty app running at http://localhost:${PORT}`);
});

initMemoryMember();
initDb()
  .then(() => {
    dbReady = true;
    console.log("Database initialized.");
  })
  .catch((error) => {
    dbReady = false;
    console.error("Database init failed:", error.message || error);
  });
