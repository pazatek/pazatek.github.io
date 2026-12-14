import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Read-only numbers for the Claude Home Screen widget on Piotr's iPhone, which can only read a link that needs no key header.
//   GET /widget/<token> -> { temp_f, co2_ppm, updated, age_min }   the bedside meter's latest reading
// The token is room_secrets 'widget_token'. To rotate it, change that row and give the phone the new link.

const BASE = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };
const BED = "B0E9FEDA7740"; // Meter Pro (CO2 Monitor) by the bed

Deno.serve(async (req: Request) => {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method !== "GET") return reply({ error: "method" }, 405);
  try {
    const token = new URL(req.url).pathname.split("/").filter(Boolean).pop() ?? "";
    const s = await fetch(`${BASE}/rest/v1/room_secrets?name=eq.widget_token&select=value`, { headers: db });
    if (!s.ok) throw new Error(`room_secrets http ${s.status}`);
    const want = ((await s.json()) as { value: string }[])[0]?.value;
    if (!want || token !== want) return reply({ error: "not found" }, 404);
    const r = await fetch(`${BASE}/rest/v1/air_readings?device_id=eq.${BED}&select=ts,temp_c,co2&order=ts.desc&limit=1`, { headers: db });
    if (!r.ok) throw new Error(`air_readings http ${r.status}`);
    const row = ((await r.json()) as { ts: string; temp_c: number; co2: number }[])[0];
    if (!row) return reply({ error: "no reading" }, 503);
    return reply({
      temp_f: Math.round((row.temp_c * 9 / 5 + 32) * 10) / 10,
      co2_ppm: row.co2,
      updated: row.ts,
      age_min: Math.round((Date.now() - Date.parse(row.ts)) / 60000),
    });
  } catch (e) {
    return reply({ error: "server", detail: (e as Error).message.slice(0, 200) }, 502);
  }
});
