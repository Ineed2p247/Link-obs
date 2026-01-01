# CyberDefenseTech Link Redirector

Self-hosted, signed tracking link redirector for `link.moka-group.com`.

Features:

- Branded tracking links: `https://link.moka-group.com/c/<token>`
- Signed tokens (HMAC, tamper-resistant)
- Click logging (`clicks.log`)
- Configurable landing page (`/` redirects to `landingUrl`)
- Admin dashboard:
  - Generate tracking links
  - Edit landing page URL
  - Manage allowed destination domains (domain allowlist)

---

## Setup

```bash
git clone <your-repo-url> cyberdefensetech-link-redirector
cd cyberdefensetech-link-redirector
npm install
cp .env.example .env
