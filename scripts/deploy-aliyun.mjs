import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import OSS from "ali-oss";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(scriptDirectory, "..");
const distributionDirectory = path.join(projectDirectory, "dist");
const dryRun = process.argv.includes("--dry-run");

function getRequiredEnvironment(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`缺少环境变量 ${name}`);
  }
  return value;
}

function isEnabled(name, defaultValue = false) {
  const value = process.env[name];
  return value === undefined ? defaultValue : value.toLowerCase() === "true";
}

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        return collectFiles(absolutePath);
      }
      return [absolutePath];
    }),
  );

  return files.flat();
}

function objectKeyFor(filePath) {
  return path.relative(distributionDirectory, filePath).split(path.sep).join("/");
}

function cacheControlFor(objectKey) {
  if (objectKey.endsWith(".html")) {
    return "no-cache, no-store, must-revalidate";
  }

  if (/^assets\/.*-[A-Za-z0-9_-]{6,}\./.test(objectKey)) {
    return "public, max-age=31536000, immutable";
  }

  if (objectKey.startsWith("frames/")) {
    return "public, max-age=86400, stale-while-revalidate=604800";
  }

  return "public, max-age=3600";
}

async function uploadFiles(client, files) {
  const queue = [...files];
  const workers = Array.from({ length: Math.min(4, files.length) }, async () => {
    while (queue.length > 0) {
      const filePath = queue.shift();
      const objectKey = objectKeyFor(filePath);
      await client.put(objectKey, filePath, {
        headers: {
          "Cache-Control": cacheControlFor(objectKey),
        },
      });
      console.log(`已上传 ${objectKey}`);
    }
  });

  await Promise.all(workers);
}

async function listRemoteObjectKeys(client) {
  const keys = [];
  let marker;

  do {
    const result = await client.list({ marker, "max-keys": 1000 });
    keys.push(...(result.objects ?? []).map((object) => object.name));
    marker = result.isTruncated ? result.nextMarker : undefined;
  } while (marker);

  return keys;
}

async function pruneRemoteFiles(client, localKeys) {
  const remoteKeys = await listRemoteObjectKeys(client);
  const staleKeys = remoteKeys.filter((key) => !localKeys.has(key));

  for (let index = 0; index < staleKeys.length; index += 1000) {
    const batch = staleKeys.slice(index, index + 1000);
    await client.deleteMulti(batch, { quiet: true });
    console.log(`已删除 ${batch.length} 个旧文件`);
  }
}

async function main() {
  const indexPath = path.join(distributionDirectory, "index.html");
  const indexStats = await stat(indexPath).catch(() => null);
  if (!indexStats?.isFile()) {
    throw new Error("未找到 dist/index.html，请先执行 npm run build");
  }

  const allFiles = await collectFiles(distributionDirectory);
  const files = allFiles.sort((left, right) => {
    if (objectKeyFor(left) === "index.html") return 1;
    if (objectKeyFor(right) === "index.html") return -1;
    return left.localeCompare(right);
  });

  if (dryRun) {
    console.log(`部署检查通过，共 ${files.length} 个文件：`);
    for (const filePath of files) {
      const objectKey = objectKeyFor(filePath);
      console.log(`- ${objectKey} | ${cacheControlFor(objectKey)}`);
    }
    return;
  }

  const region = getRequiredEnvironment("ALIYUN_OSS_REGION");
  const bucket = getRequiredEnvironment("ALIYUN_OSS_BUCKET");
  const endpoint = process.env.ALIYUN_OSS_ENDPOINT?.trim();
  const client = new OSS({
    region,
    bucket,
    accessKeyId: getRequiredEnvironment("ALIYUN_ACCESS_KEY_ID"),
    accessKeySecret: getRequiredEnvironment("ALIYUN_ACCESS_KEY_SECRET"),
    stsToken: process.env.ALIYUN_STS_TOKEN?.trim() || undefined,
    secure: true,
    ...(endpoint
      ? { endpoint, cname: isEnabled("ALIYUN_OSS_CNAME") }
      : {}),
  });

  if (isEnabled("ALIYUN_OSS_CONFIGURE_BUCKET", true)) {
    await client.putBucketWebsite(bucket, {
      index: "index.html",
      error: "error.html",
    });
    await client.putBucketACL(bucket, "public-read");
    console.log("已配置 OSS 静态网站和 Bucket 公共读权限");
  }

  await uploadFiles(client, files);

  if (isEnabled("ALIYUN_OSS_PRUNE")) {
    await pruneRemoteFiles(
      client,
      new Set(files.map((filePath) => objectKeyFor(filePath))),
    );
  }

  const siteUrl = process.env.ALIYUN_OSS_SITE_URL?.trim();
  console.log(`部署完成${siteUrl ? `：${siteUrl}` : "，请通过自定义域名访问"}`);
}

main().catch((error) => {
  console.error(`阿里云 OSS 部署失败：${error.message}`);
  process.exitCode = 1;
});
