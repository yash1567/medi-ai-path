import { fromJSON, toJSON } from "seroval";

const r = await fetch("http://localhost:8085/src/lib/ai/assistant.functions.ts");
const js = await r.text();
const idMatch = js.match(/createClientRpc\(\s*["']([^"']+)["']/);
if (!idMatch) {
  console.error("Could not extract serverFn ID");
  process.exit(1);
}
const rawId = idMatch[1];
const url = rawId.startsWith("/") ? `http://localhost:8085${rawId}` : `http://localhost:8085/_serverFn/${rawId}`;
console.log("Calling live TanStack Start RPC:", url);

const ctx = {
  currentLocation: {
    location: "Main Atrium",
    floor: "Ground Floor",
    floorId: "G",
    anchorId: "G-ATR-014",
  },
  hasVerifiedLocation: true,
  wheelchair: false,
  routePreferences: { preferLifts: true, preferRamps: false, avoidStairs: false },
  facilityStatus: [
    {
      id: "lift-2",
      facilityKey: "lift-2",
      category: "lift",
      title: "Lift 2",
      status: "operational",
      detail: "Operational across B1, G, 1",
    },
  ],
};

for (const q of [
  "Reply with exactly: MediNav AI is working.",
  "List the available departments.",
  "Who are the doctors in Cardiology?",
  "What is the environment on Mars?",
]) {
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Origin: "http://localhost:8085",
      Referer: "http://localhost:8085/assistant",
      "x-tsr-serverfn": "true",
    },
    body: JSON.stringify(toJSON({ data: { question: q, context: ctx } })),
  });
  const raw = await resp.text();
  console.log(`\nHTTP ${resp.status} | Q: ${q}`);
  console.log("Raw RPC response:", raw);
}
