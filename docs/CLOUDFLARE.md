# 免费部署到 Cloudflare

Cloudflare 版适合不想维护服务器的个人或小团队。它使用 Workers Free 和免费
`*.workers.dev` 地址。部署完成后，**Shodan API Key 是唯一的应用配置**。
使用者在页面输入自己的 Key，Explorer 验证成功后才会打开接口工作台。

## 三步开始

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2Fliuweitao%2Fshodan-explorer%2Ftree%2Fmain%2Ffrontend)

1. 点击 **Deploy to Cloudflare**，按提示登录 Cloudflare 和 GitHub。Cloudflare 会复制
   所需的源码，并在云端自动构建。保留默认设置即可。
2. 构建完成后打开 Cloudflare 提供的 `*.workers.dev` 地址。将此地址发给其他人时，
   他们可以用各自的 Key 试用同一部署。
3. 从 [Shodan 账户](https://account.shodan.io/) 复制自己的 API Key。回到 Explorer 粘贴，
   点击 **Connect**。连接成功后选择 **API Plan Information**，查看账户套餐和额度。

不需要安装 Node 或 Docker，也不需要购买域名、开通 Cloudflare Access 或配置 Worker
Secret。注册免费 Shodan 账户可获得 Key。可用接口和额度取决于 Shodan 套餐。

浏览器仅在当前标签页的内存中保留 Key。刷新页面或点击 **Disconnect key** 会清除它。
请只在自己部署或信任的 Explorer 站点输入 Key。

[Cloudflare 一键部署](https://developers.cloudflare.com/workers/platform/deploy-buttons/) ·
[Workers 免费额度](https://developers.cloudflare.com/workers/platform/limits/) ·
[Shodan 免费 Key](https://developer.shodan.io/api/requirements)

## 一键导入失败时

在 GitHub Fork 本仓库，然后在 Cloudflare 的 **Workers & Pages → Create application →
Import a repository** 中选择 Fork。Worker 名称应与 `frontend/wrangler.jsonc` 的
`name` 一致，构建配置如下。

| 设置 | 值 |
| --- | --- |
| Root directory | `frontend` |
| Build command | `pnpm build` |
| Deploy command | `pnpm run deploy` |

## 维护与发布

Cloudflare 版提供只读 API。多 Key 池、代理管理后台和变更操作由
[Docker Compose](../README_CN.md#快速开始) 提供。

项目的 GitHub Pages 工作流发布静态部署入口。启用方式是在仓库 **Settings → Pages →
Source** 选择 **GitHub Actions**，然后运行 **Publish Shodan Explorer website**。
可查询真实数据的在线实例由 Cloudflare Worker 提供。

开发者可以在 `frontend` 目录运行 `pnpm cloudflare:dev` 本地验证，
`pnpm cloudflare:check` 检查部署包，或使用已授权的 Wrangler 运行
`pnpm cloudflare:deploy`。
