// server.js
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { verifyAndDecodeToken, createToken } from "./token.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---------- CONFIG HANDLING (JSON) ----------

const CONFIG_PATH = path.join(__dirname, "config.json");

// Load config.json, with a safe default
function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = fs.readFileSync(CONFIG_PATH, "utf8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error("Error reading config.json:", err);
  }
  // Default config if file doesn't exist or fails
  return {
    landingUrl: "https://moka-group.com",
    allowedDomains: ["moka-group.com", "www.moka-group.com"]
  };
}

// Save config.json
function saveConfig(newConfig) {
  try {
    fs.writeFileSync(
      CONFIG_PATH,
      JSON.stringify(newConfig, null, 2),
      "utf8"
    );
  } catch (err) {
    console.error("Error writing config.json:", err);
  }
}

let config = loadConfig();

// ---------- MIDDLEWARE ----------

app.use(express.urlencoded({ extended: true })); // Parse form submissions

const ADMIN_USER = process.env.ADMIN_USER;
const ADMIN_PASS = process.env.ADMIN_PASS;

// Simple Basic Auth middleware for /admin routes
function adminAuth(req, res, next) {
  if (!ADMIN_USER || !ADMIN_PASS) {
    return res
      .status(500)
      .send("Admin credentials not configured.");
  }

  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Basic ")) {
    res.set("WWW-Authenticate", 'Basic realm="Admin Area"');
    return res.status(401).send("Authentication required.");
  }

  const base64Credentials = authHeader.split(" ")[1];
  const credentials = Buffer.from(base64Credentials, "base64").toString(
    "utf8"
  );
  const [username, password] = credentials.split(":");

  if (username === ADMIN_USER && password === ADMIN_PASS) {
    return next();
  }

  res.set("WWW-Authenticate", 'Basic realm="Admin Area"');
  return res.status(401).send("Invalid credentials.");
}

// Simple file logger (could replace with DB later)
function logClick({ token, data, ip, userAgent, timestamp }) {
  const logEntry = {
    token,
    campaign: data.campaign || null,
    dest: data.dest || null,
    ip,
    userAgent,
    timestamp
  };

  const line = JSON.stringify(logEntry) + "\n";
  const logFile = path.join(__dirname, "clicks.log");

  fs.appendFile(logFile, line, (err) => {
    if (err) {
      console.error("Error logging click:", err);
    }
  });
}

// ---------- ROUTES ----------

// Root: redirect to landing URL from config.json
app.get("/", (_, res) => {
  const landing = config.landingUrl || "https://moka-group.com";
  res.redirect(301, landing);
});

// Redirect endpoint: https://go.moka-group.com/c/:token
app.get("/c/:token", (req, res) => {
  const { token } = req.params;

  const data = verifyAndDecodeToken(token);
  if (!data || !data.dest) {
    return res.status(400).send("Invalid or expired link.");
  }

  // Optional expiry support
  if (data.expiresAt) {
    const now = Date.now();
    const exp = Date.parse(data.expiresAt);
    if (!Number.isNaN(exp) && now > exp) {
      return res.status(410).send("This campaign link has expired.");
    }
  }

  // Log click
  logClick({
    token,
    data,
    ip: req.ip,
    userAgent: req.headers["user-agent"],
    timestamp: new Date().toISOString()
  });

  // 302 redirect to final destination
  res.redirect(302, data.dest);
});

// -------- ADMIN DASHBOARD --------

// GET /admin - show HTML forms (protected)
app.get("/admin", adminAuth, (req, res) => {
  const host = req.get("host");
  const protocol = req.protocol;
  const baseUrl =
    process.env.BASE_URL || `${protocol}://${host}`;

  const generatedLink = req.query.generated
    ? decodeURIComponent(req.query.generated)
    : "";

  const landingUrl = config.landingUrl || "https://moka-group.com";
  const allowedDomains = config.allowedDomains || [];

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>CyberDefenseTech Link Admin</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #0b1020;
      color: #f5f5f5;
      display: flex;
      justify-content: center;
      align-items: flex-start;
      padding: 40px 16px;
    }
    .card {
      background: #151a2c;
      border-radius: 16px;
      max-width: 720px;
      width: 100%;
      padding: 24px 24px 20px;
      box-shadow: 0 18px 45px rgba(0,0,0,0.45);
      border: 1px solid rgba(255,255,255,0.06);
    }
    h1 {
      font-size: 1.4rem;
      margin: 0 0 6px;
    }
    p.subtitle {
      margin: 0 0 18px;
      font-size: 0.9rem;
      color: #a5b0d0;
    }
    label {
      display: block;
      font-size: 0.85rem;
      margin-bottom: 4px;
      color: #c4c9e6;
    }
    input, button {
      font-family: inherit;
      font-size: 0.95rem;
    }
    input[type="text"], input[type="url"], input[type="datetime-local"] {
      width: 100%;
      padding: 9px 10px;
      border-radius: 8px;
      border: 1px solid #2b3350;
      background: #0f1424;
      color: #f5f5f5;
      box-sizing: border-box;
      margin-bottom: 14px;
    }
    input:focus {
      outline: none;
      border-color: #4f8cff;
      box-shadow: 0 0 0 1px rgba(79,140,255,0.4);
    }
    .hint {
      font-size: 0.78rem;
      color: #8088aa;
      margin: -8px 0 10px;
    }
    button {
      margin-top: 6px;
      padding: 9px 14px;
      border-radius: 999px;
      border: none;
      background: linear-gradient(135deg, #4f8cff, #5fd4ff);
      color: #050814;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    button:hover {
      filter: brightness(1.05);
    }
    .result {
      margin-top: 18px;
      padding: 12px 10px;
      background: #0f1424;
      border-radius: 10px;
      border: 1px solid #28324c;
      font-size: 0.8rem;
      word-break: break-all;
    }
    .result-label {
      font-size: 0.8rem;
      color: #a5b0d0;
      margin-bottom: 4px;
    }
    .base-url {
      font-size: 0.8rem;
      margin-bottom: 10px;
      color: #8088aa;
    }
    .section-title {
      font-size: 0.95rem;
      font-weight: 600;
      margin: 18px 0 8px;
      color: #d0d6f6;
    }
    hr {
      border: none;
      border-top: 1px solid #232840;
      margin: 18px 0 14px;
    }
    ul.domain-list {
      list-style: none;
      padding: 0;
      margin: 8px 0 10px;
    }
    ul.domain-list li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 0;
      font-size: 0.85rem;
    }
    ul.domain-list form {
      margin: 0;
    }
    .domain-pill {
      padding: 3px 8px;
      border-radius: 999px;
      background: #202840;
      border: 1px solid #2d3550;
      margin-right: 8px;
    }
    .btn-small {
      padding: 4px 8px;
      font-size: 0.75rem;
      border-radius: 999px;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>CyberDefenseTech Link Admin</h1>
    <p class="subtitle">Generate and manage signed tracking URLs on <strong>${baseUrl}</strong></p>
    <div class="base-url">Base URL: ${baseUrl}</div>

    <div class="section-title">Create tracking link</div>
    <form method="POST" action="/admin/create">
      <label for="dest">Destination URL</label>
      <input type="url" id="dest" name="dest" required placeholder="https://moka-group.com/some-page" />

      <label for="campaign">Campaign ID</label>
      <input type="text" id="campaign" name="campaign" required placeholder="NEWSLETTER_JAN_2026" />
      <div class="hint">Used for analytics only; not visible to users.</div>

      <label for="expiresAt">Expires At (optional)</label>
      <input type="datetime-local" id="expiresAt" name="expiresAt" />
      <div class="hint">Leave blank for no expiry. Time is server-local.</div>

      <button type="submit">
        Generate link
        <span>↗</span>
      </button>
    </form>

    ${
      generatedLink
        ? `<div class="result">
             <div class="result-label">Generated link:</div>
             <div>${generatedLink}</div>
           </div>`
        : ""
    }

    <hr />

    <div class="section-title">Landing page URL</div>
    <p class="hint">
      This controls where <code>https://${host}/</code> redirects. Changing it updates <code>config.json</code>.
    </p>
    <form method="POST" action="/admin/landing">
      <label for="landingUrl">Landing page URL</label>
      <input type="url" id="landingUrl" name="landingUrl" required value="${landingUrl}" />
      <button type="submit">
        Update landing URL
      </button>
    </form>

    <hr />

    <div class="section-title">Allowed destination domains</div>
    <p class="hint">
      Only destinations whose hostname matches or is a subdomain of these domains can be used.
      This prevents your redirector being abused as an open redirect.
    </p>

    <ul class="domain-list">
      ${
        allowedDomains.length === 0
          ? "<li><em>No allowed domains configured.</em></li>"
          : allowedDomains
              .map(
                (d) => `
        <li>
          <span class="domain-pill">${d}</span>
          <form method="POST" action="/admin/domains/delete">
            <input type="hidden" name="domain" value="${d}" />
            <button type="submit" class="btn-small">Remove</button>
          </form>
        </li>`
              )
              .join("")
      }
    </ul>

    <form method="POST" action="/admin/domains/add">
      <label for="newDomain">Add new allowed domain</label>
      <input type="text" id="newDomain" name="domain" required placeholder="example.com or sub.example.com" />
      <div class="hint">Do not include protocol. Just the hostname, e.g. <code>moka-group.com</code>.</div>
      <button type="submit">
        Add domain
      </button>
    </form>

  </div>
</body>
</html>
`;
  res.send(html);
});

// POST /admin/create - handle link generation form (with domain allowlist)
app.post("/admin/create", adminAuth, (req, res) => {
  const { dest, campaign, expiresAt } = req.body;

  if (!dest || !campaign) {
    return res
      .status(400)
      .send("Destination URL and Campaign ID are required.");
  }

  // ---- DOMAIN ALLOWLIST CHECK ----
  let hostname;
  try {
    const parsed = new URL(dest);
    hostname = parsed.hostname.toLowerCase();
  } catch (err) {
    return res.status(400).send("Destination URL is not a valid URL.");
  }

  const allowed = (config.allowedDomains || []).map((d) =>
    d.toLowerCase()
  );

  const isAllowed = allowed.some((domain) => {
    domain = domain.trim();
    if (!domain) return false;
    // Exact match
    if (hostname === domain) return true;
    // Subdomain match
    return hostname.endsWith(`.${domain}`);
  });

  if (!isAllowed) {
    return res
      .status(400)
      .send(
        `Destination domain "${hostname}" is not allowed. Allowed domains: ` +
          (allowed.length ? allowed.join(", ") : "(none configured)")
      );
  }
  // ---- END ALLOWLIST CHECK ----

  const payload = {
    dest,
    campaign,
    createdAt: new Date().toISOString()
  };

  if (expiresAt) {
    payload.expiresAt = new Date(expiresAt).toISOString();
  }

  const host = req.get("host");
  const protocol = req.protocol;
  const baseUrl =
    process.env.BASE_URL || `${protocol}://${host}`;

  const token = createToken(payload);
  const link = `${baseUrl}/c/${token}`;

  const encoded = encodeURIComponent(link);
  res.redirect(`/admin?generated=${encoded}`);
});

// POST /admin/landing - update landing URL in config.json
app.post("/admin/landing", adminAuth, (req, res) => {
  const { landingUrl } = req.body;

  if (!landingUrl) {
    return res.status(400).send("Landing URL is required.");
  }

  // Very basic sanity check: require http or https
  if (!/^https?:\/\//i.test(landingUrl)) {
    return res
      .status(400)
      .send("Landing URL must start with http:// or https://");
  }

  config.landingUrl = landingUrl;
  saveConfig(config);

  res.redirect("/admin");
});

// POST /admin/domains/add - add a domain to allowedDomains
app.post("/admin/domains/add", adminAuth, (req, res) => {
  let { domain } = req.body;
  if (!domain) {
    return res.status(400).send("Domain is required.");
  }

  domain = domain.trim().toLowerCase();

  // Basic sanity: no spaces, no protocol
  if (
    !domain ||
    domain.includes(" ") ||
    domain.includes("http://") ||
    domain.includes("https://")
  ) {
    return res
      .status(400)
      .send(
        "Domain must be a hostname only (no protocol, no spaces)."
      );
  }

  if (!config.allowedDomains) {
    config.allowedDomains = [];
  }

  const exists = config.allowedDomains
    .map((d) => d.toLowerCase())
    .includes(domain);

  if (!exists) {
    config.allowedDomains.push(domain);
    saveConfig(config);
  }

  res.redirect("/admin");
});

// POST /admin/domains/delete - remove a domain from allowedDomains
app.post("/admin/domains/delete", adminAuth, (req, res) => {
  let { domain } = req.body;
  if (!domain) {
    return res.status(400).send("Domain is required.");
  }

  domain = domain.trim().toLowerCase();

  if (!config.allowedDomains) {
    config.allowedDomains = [];
  }

  config.allowedDomains = config.allowedDomains.filter(
    (d) => d.toLowerCase() !== domain
  );

  saveConfig(config);

  res.redirect("/admin");
});

// Optionally: fallback for unknown routes
// app.use((req, res) => {
//   const landing = config.landingUrl || "https://moka-group.com";
//   res.redirect(301, landing);
// });

app.listen(PORT, () => {
  console.log(`Redirect service running on port ${PORT}`);
});
