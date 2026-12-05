// Uploads XSPY-Trader.apk and updates version.json in Supabase Storage 'app-downloads'
// so the Profile page and /api/app/download always reflect the newest build automatically.
const fs = require("fs");
const path = require("path");
const { createClient } = require(path.join(process.cwd(), "node_modules/@supabase/supabase-js"));

function loadEnv() {
  const env = {};
  for (const file of [".env", ".env.local"]) {
    const p = path.join(process.cwd(), file);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^([^#=]+)=(.*)$/);
      if (m) env[m[1].trim()] = m[2].trim().replace(/^['"]|['"]$/g, "");
    }
  }
  return env;
}

async function main() {
  const env = loadEnv();
  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  const bucket = "app-downloads";
  const apkPath = path.join(process.cwd(), "XSPY-Trader.apk");
  const gradlePath = path.join(process.cwd(), "mobile-app/android/app/build.gradle");

  let version = "3.0.0";
  let versionCode = 3;
  if (fs.existsSync(gradlePath)) {
    const g = fs.readFileSync(gradlePath, "utf8");
    const vc = g.match(/versionCode\s+(\d+)/);
    const vn = g.match(/versionName\s+["']([^"']+)["']/);
    if (vc) versionCode = Number(vc[1]);
    if (vn) version = vn[1];
  }

  const stat = fs.statSync(apkPath);
  const sizeMB = (stat.size / (1024 * 1024)).toFixed(2);
  const { data: pub } = sb.storage.from(bucket).getPublicUrl("XSPY-Trader.apk");

  const meta = {
    version,
    versionCode,
    sizeMB,
    updatedAt: new Date().toISOString(),
    apkUrl: pub.publicUrl,
  };

  if (process.argv.includes("--meta-only")) {
    const { error } = await sb.storage
      .from(bucket)
      .upload("version.json", Buffer.from(JSON.stringify(meta, null, 2)), {
        contentType: "application/json",
        upsert: true,
        cacheControl: "0",
      });
    if (error) throw error;
    console.log("VERSION_JSON_UPDATED:", meta);
    return;
  }

  const buf = fs.readFileSync(apkPath);
  const { error: upErr } = await sb.storage
    .from(bucket)
    .upload("XSPY-Trader.apk", buf, {
      contentType: "application/vnd.android.package-archive",
      upsert: true,
      cacheControl: "0",
    });
  if (upErr) throw upErr;

  const { error: metaErr } = await sb.storage
    .from(bucket)
    .upload("version.json", Buffer.from(JSON.stringify(meta, null, 2)), {
      contentType: "application/json",
      upsert: true,
      cacheControl: "0",
    });
  if (metaErr) throw metaErr;

  console.log("PUBLISHED_APK:", meta);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
