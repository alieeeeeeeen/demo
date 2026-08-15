# 阿里云静态网站部署

## 服务选择

本项目使用 **对象存储 OSS 静态网站托管**。生产环境建议在 OSS 前配置
**阿里云 CDN**，并绑定自定义域名和 HTTPS 证书。Heroku 主要面向动态应用，
静态页面也需要运行 Web 进程，因此不是本项目的首选。

重要限制：从 2025-03-20 起，阿里云新用户无法通过中国内地 Bucket 的默认公网
Endpoint 访问数据 API；默认 OSS 域名访问 HTML 也会触发下载。网站必须使用
映射到 Bucket 的自定义域名。中国内地 Bucket 的域名必须先完成 ICP 备案。

## 一次性控制台配置

1. 在 OSS 控制台创建一个只用于本网站的 Bucket。
2. 地域选择：已有备案域名可选中国内地；没有备案可选中国香港或新加坡。
3. 在 `权限控制 > 阻止公共访问` 中关闭阻止公共访问。
4. 创建 RAM 用户，不要使用主账号 AccessKey。
5. 将 [deploy/aliyun-ram-policy.json](deploy/aliyun-ram-policy.json) 中的
   `YOUR_BUCKET_NAME` 替换为实际 Bucket 名，创建自定义权限并授予 RAM 用户。
6. 在 `Bucket 设置 > 域名管理` 中映射自定义域名。
7. 在 DNS 中添加 CNAME，目标值使用 OSS 控制台给出的 CNAME 域名。
8. 为域名上传或申请 SSL 证书，并启用 HTTPS。

首次部署脚本会配置：

- 默认首页：`index.html`
- 默认错误页：`error.html`
- Bucket ACL：`public-read`

若“阻止公共访问”尚未关闭，首次部署会在设置 ACL 时失败。

## 本地部署

复制 `.env.deploy.example` 的变量到终端环境或不提交的 `.env` 管理工具中。
不要把 AccessKey 写入源码或提交到 Git。

先检查构建产物和缓存规则，无需凭据：

```bash
npm run deploy:aliyun:dry
```

设置变量后部署：

```bash
export ALIYUN_OSS_REGION=oss-cn-hangzhou
export ALIYUN_OSS_BUCKET=your-bucket
export ALIYUN_ACCESS_KEY_ID=your-ram-access-key-id
export ALIYUN_ACCESS_KEY_SECRET=your-ram-access-key-secret
export ALIYUN_OSS_SITE_URL=https://www.example.com
npm run deploy:aliyun
```

如果默认公网 Endpoint 返回 `PublicEndpointForbidden`，为 Bucket 映射一个不经过
CDN 的部署专用域名，并设置：

```bash
export ALIYUN_OSS_ENDPOINT=https://deploy.example.com
export ALIYUN_OSS_CNAME=true
```

## GitHub Actions

工作流位于 `.github/workflows/deploy-aliyun.yml`，推送到 `main` 或手动执行时部署。

在 GitHub `Settings > Environments > production` 配置：

Secrets：

- `ALIYUN_ACCESS_KEY_ID`
- `ALIYUN_ACCESS_KEY_SECRET`
- `ALIYUN_STS_TOKEN`（仅使用 STS 时填写）

Variables：

- `ALIYUN_OSS_REGION`
- `ALIYUN_OSS_BUCKET`
- `ALIYUN_OSS_SITE_URL`
- `ALIYUN_OSS_ENDPOINT`（可选）
- `ALIYUN_OSS_CNAME`（默认 `false`）
- `ALIYUN_OSS_CONFIGURE_BUCKET`（首次 `true`，之后可设为 `false`）
- `ALIYUN_OSS_PRUNE`（默认 `false`）

`ALIYUN_OSS_PRUNE=true` 会删除 Bucket 中不存在于 `dist/` 的文件，只能用于专用
Bucket。默认关闭，避免误删其他业务文件。

## CDN 生产配置

在阿里云 CDN 添加网站域名，以 OSS Bucket 为源站，并完成以下设置：

- DNS CNAME 指向 CDN 分配的 CNAME，而不是直接指向 OSS。
- 保持该网站域名在 OSS Bucket 中的域名映射。
- 配置 HTTPS 证书并开启 HTTP 到 HTTPS 跳转。
- `assets/*` 缓存 365 天（文件名带 hash）。
- `frames/*` 缓存 1 天。
- `index.html` 和 `error.html` 不缓存。
- 每次紧急更新首页后，在 CDN 控制台刷新 `/index.html`。

部署脚本已为对象写入对应的 `Cache-Control`，CDN 可选择遵循源站缓存头。

## 官方文档

- OSS 静态网站托管：<https://help.aliyun.com/zh/oss/user-guide/static-website-hosting>
- OSS 自定义域名：<https://www.alibabacloud.com/help/en/oss/user-guide/map-custom-domain-names-5>
- OSS 控制台：<https://oss.console.aliyun.com/bucket>