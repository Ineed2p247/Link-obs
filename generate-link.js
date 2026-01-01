// generate-link.js
import dotenv from "dotenv";
import { createToken } from "./token.js";

dotenv.config();

const BASE_URL =
  process.env.BASE_URL || "https://link.moka-group.com";

function createMarketingLink({ dest, campaign, expiresAt }) {
  const payload = {
    dest,
    campaign,
    createdAt: new Date().toISOString()
  };

  if (expiresAt) {
    payload.expiresAt = expiresAt;
  }

  const token = createToken(payload);
  return `${BASE_URL}/c/${token}`;
}

// Usage: npm run generate -- "https://moka-group.com" "CAMPAIGN_ID"
const [dest, campaign] = process.argv.slice(2);
if (!dest || !campaign) {
  console.error(
    "Usage: npm run generate -- <destUrl> <campaignId>"
  );
  process.exit(1);
}

const link = createMarketingLink({
  dest,
  campaign
});

console.log("Generated marketing link:");
console.log(link);
