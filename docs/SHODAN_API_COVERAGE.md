# Shodan API 覆盖审计

核对日期为 2026 年 12 月 2 日。工作台覆盖 64 个方法，其中 45 个属于主 REST API。

## 主 REST API

- 已逐一对照 45 组 HTTP 方法和路径。现有目录包含全部方法。搜索补上 `fields`，DNS 域名查询补上 `history`、`type` 和 `page`。组织邀请的 `notify` 按官方 Python 客户端放在 PUT 查询串中。创建告警的 `expires` 按整数序列化，更新告警要求提供 `filters`。[REST 参考](https://developer.shodan.io/api) · [官方 Python 客户端](https://github.com/achillean/shodan-python/blob/master/shodan/client.py)
- 搜索和历史主机响应以原有 JSON 树展示。搜索表单解释 `fields`，历史与搜索表单均提示大型字段可能被省略并列在 `metadata.truncated` 中。10 月加入的 TLS 和网络字段、11 月加入的 Java CPE 由通用响应视图直接呈现。[官方更新日志](https://book.shodan.io/changelog/) · [搜索裁剪说明](https://book.shodan.io/changelog/2026-11-02/)
- 按需扫描保持现有提交方式。本次核对还识别了可指定扫描协议的 `service` 参数。[REST 参考](https://developer.shodan.io/api)

## 专用服务

| 服务 | 工作台覆盖 | 凭据 |
| --- | --- | --- |
| [Trends](https://developer.shodan.io/api/trends) | 历史聚合搜索、过滤器、分面 | 服务端 Key |
| [Streaming](https://developer.shodan.io/api/stream) | 本账户全部或单个监控告警的预览，最多 20 条或 30 秒 | 服务端 Key |
| [CVEDB](https://cvedb.shodan.io/openapi.json) | CVE、EUVD、GHSA 详情，CVE 和 CPE 查询 | 免 Key |
| [InternetDB](https://book.shodan.io/developer-apis/internetdb/) | 单 IP 查询 | 免 Key |
| [DNSDB](https://book.shodan.io/developer-apis/dnsdb/) | 单域名摘要 | 服务端 Key |
| [Certificate Transparency](https://book.shodan.io/developer-apis/certificate-transparency/) | 域名证书、证书主机名、SHA-256 查询 | 免 Key |
| [Geonet](https://geonet.shodan.io/docs) | DNS 与 Ping 的单点和多地区查询 | 免 Key |

官方 Streaming 参考另外列出六种全局数据流。本次接入范围为账户内已有监控告警的预览。
专用服务由 Explorer 按固定域名和路径转发。Trends 和监控告警流使用查询参数认证，
DNSDB 使用 Authorization 请求头。部署方式和访问要求见 [中文说明](../README_CN.md#专用接口凭据)。
