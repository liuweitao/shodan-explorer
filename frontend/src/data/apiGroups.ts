import type { ApiGroup } from '@/types/api'

export const apiGroups: ApiGroup[] = [
  {
    name: '1. Search Methods',
    chineseName: '1. 搜索方法',
    apis: [
      {
        name: 'Host Information',
        chineseName: '主机信息',
        endpoint: '/shodan/host/{ip}',
        params: ['ip'],
        parameterHelp: {
          history:
            'Include up to 90 days of history. Banners list omitted large fields in metadata.truncated.'
        },
        optionalParams: ['history', 'minify'],
        selectOptions: { history: ['true', 'false'], minify: ['true', 'false'] }
      },
      {
        name: 'Search Count',
        chineseName: '搜索计数',
        endpoint: '/shodan/host/count',
        params: ['query'],
        optionalParams: ['facets']
      },
      {
        name: 'Search Shodan',
        chineseName: 'Shodan搜索',
        endpoint: '/shodan/host/search',
        params: ['query'],
        optionalParams: ['facets', 'page', 'minify', 'fields'],
        parameterHelp: {
          fields:
            'Comma-separated banner fields, such as ip_str,port,http.title. Set minify to false when requesting http.html. Omitted large fields are listed in metadata.truncated.'
        },
        selectOptions: { minify: ['true', 'false'] }
      },
      {
        name: 'Search Facets',
        chineseName: '搜索分面',
        endpoint: '/shodan/host/search/facets',
        params: []
      },
      {
        name: 'List Filters',
        chineseName: '列出过滤器',
        endpoint: '/shodan/host/search/filters',
        params: []
      },
      {
        name: 'Tokens',
        chineseName: '标记',
        endpoint: '/shodan/host/search/tokens',
        params: ['query']
      }
    ]
  },
  {
    name: '2. On-Demand Scanning',
    chineseName: '2. 按需扫描',
    apis: [
      {
        name: 'Ports',
        chineseName: '端口',
        endpoint: '/shodan/ports',
        params: []
      },
      {
        name: 'Protocols',
        chineseName: '协议',
        endpoint: '/shodan/protocols',
        params: []
      },
      {
        name: 'Scan IP',
        chineseName: '扫描IP',
        endpoint: '/shodan/scan',
        params: ['ips'],
        method: 'POST'
      },
      {
        name: 'Scan Internet',
        chineseName: '扫描互联网',
        endpoint: '/shodan/scan/internet',
        params: ['port', 'protocol'],
        method: 'POST'
      },
      {
        name: 'List Scans',
        chineseName: '列出扫描',
        endpoint: '/shodan/scans',
        params: [],
        optionalParams: ['page']
      },
      {
        name: 'Scan Status',
        chineseName: '扫描状态',
        endpoint: '/shodan/scan/{id}',
        params: ['id']
      }
    ]
  },
  {
    name: '3. Network Alerts',
    chineseName: '3. 网络警报',
    apis: [
      {
        name: 'Create Alert',
        chineseName: '创建警报',
        endpoint: '/shodan/alert',
        params: ['name', 'filters'],
        optionalParams: ['expires'],
        method: 'POST',
        jsonParams: ['filters'],
        integerBodyParams: ['expires'],
        jsonBody: ['name', 'filters', 'expires']
      },
      {
        name: 'Get Alert',
        chineseName: '获取警报',
        endpoint: '/shodan/alert/{id}/info',
        params: ['id']
      },
      {
        name: 'Delete Alert',
        chineseName: '删除警报',
        endpoint: '/shodan/alert/{id}',
        params: ['id'],
        method: 'DELETE'
      },
      {
        name: 'Update Alert',
        chineseName: '更新警报',
        endpoint: '/shodan/alert/{id}',
        params: ['id', 'filters'],
        method: 'POST',
        jsonParams: ['filters'],
        jsonBody: ['filters']
      },
      {
        name: 'List Alerts',
        chineseName: '列出警报',
        endpoint: '/shodan/alert/info',
        params: []
      },
      {
        name: 'Alert Triggers',
        chineseName: '警报触发器',
        endpoint: '/shodan/alert/triggers',
        params: []
      },
      {
        name: 'Enable Trigger',
        chineseName: '启用触发器',
        endpoint: '/shodan/alert/{id}/trigger/{trigger}',
        params: ['id', 'trigger'],
        method: 'PUT'
      },
      {
        name: 'Disable Trigger',
        chineseName: '禁用触发器',
        endpoint: '/shodan/alert/{id}/trigger/{trigger}',
        params: ['id', 'trigger'],
        method: 'DELETE'
      },
      {
        name: 'Ignore Service',
        chineseName: '忽略服务',
        endpoint: '/shodan/alert/{id}/trigger/{trigger}/ignore/{service}',
        params: ['id', 'trigger', 'service'],
        method: 'PUT'
      },
      {
        name: 'Unignore Service',
        chineseName: '取消忽略服务',
        endpoint: '/shodan/alert/{id}/trigger/{trigger}/ignore/{service}',
        params: ['id', 'trigger', 'service'],
        method: 'DELETE'
      },
      {
        name: 'Add Notifier',
        chineseName: '添加通知器',
        endpoint: '/shodan/alert/{id}/notifier/{notifier_id}',
        params: ['id', 'notifier_id'],
        method: 'PUT'
      },
      {
        name: 'Remove Notifier',
        chineseName: '移除通知器',
        endpoint: '/shodan/alert/{id}/notifier/{notifier_id}',
        params: ['id', 'notifier_id'],
        method: 'DELETE'
      }
    ]
  },
  {
    name: '4. Notifiers',
    chineseName: '4. 通知器',
    apis: [
      {
        name: 'List Notifiers',
        chineseName: '列出通知器',
        endpoint: '/notifier',
        params: []
      },
      {
        name: 'List Notifier Providers',
        chineseName: '列出通知器提供者',
        endpoint: '/notifier/provider',
        params: []
      },
      {
        name: 'Create Notifier',
        chineseName: '创建通知器',
        endpoint: '/notifier',
        params: ['provider', 'description', '**args'],
        method: 'POST'
      },
      {
        name: 'Delete Notifier',
        chineseName: '删除通知器',
        endpoint: '/notifier/{id}',
        params: ['id'],
        method: 'DELETE'
      },
      {
        name: 'Get Notifier',
        chineseName: '获取通知器',
        endpoint: '/notifier/{id}',
        params: ['id']
      },
      {
        name: 'Update Notifier',
        chineseName: '更新通知器',
        endpoint: '/notifier/{id}',
        params: ['id', '**args'],
        method: 'PUT'
      }
    ]
  },
  {
    name: '5. Directory Methods',
    chineseName: '5. 目录方法',
    apis: [
      {
        name: 'List Queries',
        chineseName: '列出查询',
        endpoint: '/shodan/query',
        params: [],
        optionalParams: ['page', 'sort', 'order'],
        selectOptions: { sort: ['votes', 'timestamp'], order: ['asc', 'desc'] }
      },
      {
        name: 'Search Queries',
        chineseName: '搜索查询',
        endpoint: '/shodan/query/search',
        params: ['query'],
        optionalParams: ['page']
      },
      {
        name: 'List Query Tags',
        chineseName: '列出查询标签',
        endpoint: '/shodan/query/tags',
        params: [],
        optionalParams: ['size']
      }
    ]
  },
  {
    name: '6. Bulk Data (Enterprise)',
    chineseName: '6. 批量数据（企业版）',
    apis: [
      {
        name: 'List Datasets',
        chineseName: '列出数据集',
        endpoint: '/shodan/data',
        params: []
      },
      {
        name: 'List Dataset Files',
        chineseName: '列出数据集文件',
        endpoint: '/shodan/data/{dataset}',
        params: ['dataset']
      }
    ]
  },
  {
    name: '7. Manage Organization (Enterprise)',
    chineseName: '7. 管理组织（企业版）',
    apis: [
      {
        name: 'Get Organization',
        chineseName: '获取组织',
        endpoint: '/org',
        params: []
      },
      {
        name: 'Add Organization Member',
        chineseName: '添加组织成员',
        endpoint: '/org/member/{user}',
        params: ['user'],
        optionalParams: ['notify'],
        queryParams: ['notify'],
        selectOptions: { notify: ['true', 'false'] },
        method: 'PUT'
      },
      {
        name: 'Remove Organization Member',
        chineseName: '移除组织成员',
        endpoint: '/org/member/{user}',
        params: ['user'],
        method: 'DELETE'
      }
    ]
  },
  {
    name: '8. Account Methods',
    chineseName: '8. 账户方法',
    apis: [
      {
        name: 'Account Profile',
        chineseName: '账户资料',
        endpoint: '/account/profile',
        params: []
      }
    ]
  },
  {
    name: '9. DNS Methods',
    chineseName: '9. DNS方法',
    apis: [
      {
        name: 'Domain Info',
        chineseName: '域名信息',
        endpoint: '/dns/domain/{domain}',
        params: ['domain'],
        optionalParams: ['history', 'type', 'page'],
        selectOptions: {
          history: ['true', 'false'],
          type: ['A', 'AAAA', 'CNAME', 'NS', 'SOA', 'MX', 'TXT']
        }
      },
      {
        name: 'DNS Lookup',
        chineseName: 'DNS查询',
        endpoint: '/dns/resolve',
        params: ['hostnames']
      },
      {
        name: 'Reverse DNS Lookup',
        chineseName: '反向DNS查询',
        endpoint: '/dns/reverse',
        params: ['ips']
      }
    ]
  },
  {
    name: '10. Utility Methods',
    chineseName: '10. 实用方法',
    apis: [
      {
        name: 'HTTP Headers',
        chineseName: 'HTTP头部',
        endpoint: '/tools/httpheaders',
        params: []
      },
      {
        name: 'My IP Address',
        chineseName: '我的IP地址',
        endpoint: '/tools/myip',
        params: []
      }
    ]
  },
  {
    name: '11. API Status Methods',
    chineseName: '11. API状态方法',
    apis: [
      {
        name: 'API Plan Information',
        chineseName: 'API计划信息',
        endpoint: '/api-info',
        params: []
      }
    ]
  },
  {
    name: '12. Historical Trends',
    chineseName: '12. 历史趋势',
    apis: [
      {
        name: 'Historical Trends',
        chineseName: '历史趋势',
        endpoint: '/data-api/trends/api/v1/search',
        params: ['query'],
        optionalParams: ['facets'],
        auth: 'direct'
      },
      {
        name: 'Trends Filters',
        chineseName: '趋势过滤器',
        endpoint: '/data-api/trends/api/v1/search/filters',
        params: [],
        auth: 'direct'
      },
      {
        name: 'Trends Facets',
        chineseName: '趋势分面',
        endpoint: '/data-api/trends/api/v1/search/facets',
        params: [],
        auth: 'direct'
      }
    ]
  },
  {
    name: '13. Monitored Asset Streams',
    chineseName: '13. 监控资产数据流',
    apis: [
      {
        name: 'All Monitored Alerts',
        chineseName: '全部监控告警数据流',
        endpoint: '/data-api/stream/shodan/alert',
        params: [],
        auth: 'direct',
        stream: true
      },
      {
        name: 'Single Monitored Alert',
        chineseName: '单个监控告警数据流',
        endpoint: '/data-api/stream/shodan/alert/{id}',
        params: ['id'],
        auth: 'direct',
        stream: true
      }
    ]
  },
  {
    name: '14. Vulnerability Advisories',
    chineseName: '14. 漏洞公告',
    apis: [
      {
        name: 'CVE Details',
        chineseName: 'CVE 详情',
        endpoint: '/data-api/cvedb/cve/{cve_id}',
        params: ['cve_id'],
        optionalParams: ['format'],
        selectOptions: { format: ['json', 'markdown'] },
        auth: 'public'
      },
      {
        name: 'EUVD Details',
        chineseName: 'EUVD 详情',
        endpoint: '/data-api/cvedb/euvd/{euvd_id}',
        params: ['euvd_id'],
        auth: 'public'
      },
      {
        name: 'GHSA Details',
        chineseName: 'GHSA 详情',
        endpoint: '/data-api/cvedb/ghsa/{ghsa_id}',
        params: ['ghsa_id'],
        auth: 'public'
      },
      {
        name: 'Find CPEs',
        chineseName: '查询 CPE',
        endpoint: '/data-api/cvedb/cpes',
        params: ['product'],
        optionalParams: ['count', 'skip', 'limit', 'format'],
        selectOptions: { count: ['true', 'false'], format: ['json', 'markdown'] },
        auth: 'public'
      },
      {
        name: 'Search CVE Advisories',
        chineseName: '查询 CVE 公告',
        endpoint: '/data-api/cvedb/cves',
        params: [],
        optionalParams: [
          'product',
          'cpe23',
          'count',
          'is_kev',
          'sort_by_epss',
          'skip',
          'limit',
          'start_date',
          'end_date',
          'format'
        ],
        selectOptions: {
          count: ['true', 'false'],
          is_kev: ['true', 'false'],
          sort_by_epss: ['true', 'false'],
          format: ['json', 'markdown']
        },
        auth: 'public'
      }
    ]
  },
  {
    name: '15. IP and Domain Data',
    chineseName: '15. IP 与域名数据',
    apis: [
      {
        name: 'InternetDB IP Lookup',
        chineseName: 'InternetDB IP 查询',
        endpoint: '/data-api/internetdb/{ip}',
        params: ['ip'],
        auth: 'public'
      },
      {
        name: 'DNSDB Domain Summary',
        chineseName: 'DNSDB 域名摘要',
        endpoint: '/data-api/dnsdb/{domain}',
        params: ['domain'],
        auth: 'direct'
      },
      {
        name: 'Domain Certificates',
        chineseName: '域名证书',
        endpoint: '/data-api/ctl/api/v1/domain/{domain}',
        params: ['domain'],
        auth: 'public'
      },
      {
        name: 'Certificate Hostnames',
        chineseName: '证书主机名',
        endpoint: '/data-api/ctl/api/v1/domain/{domain}/hostnames',
        params: ['domain'],
        auth: 'public'
      },
      {
        name: 'Certificate by SHA-256',
        chineseName: '根据 SHA-256 查询证书',
        endpoint: '/data-api/ctl/api/v1/cert/{sha256}',
        params: ['sha256'],
        auth: 'public'
      },
      {
        name: 'Geonet DNS Lookup',
        chineseName: 'Geonet DNS 查询',
        endpoint: '/data-api/geonet/api/dns/{hostname}',
        params: ['hostname'],
        optionalParams: ['rtype'],
        auth: 'public'
      },
      {
        name: 'Geonet Regional DNS Lookup',
        chineseName: 'Geonet 多地区 DNS 查询',
        endpoint: '/data-api/geonet/api/geodns/{hostname}',
        params: ['hostname'],
        optionalParams: ['rtype'],
        auth: 'public'
      },
      {
        name: 'Geonet Ping',
        chineseName: 'Geonet Ping',
        endpoint: '/data-api/geonet/api/ping/{ip}',
        params: ['ip'],
        auth: 'public'
      },
      {
        name: 'Geonet Regional Ping',
        chineseName: 'Geonet 多地区 Ping',
        endpoint: '/data-api/geonet/api/geoping/{ip}',
        params: ['ip'],
        auth: 'public'
      }
    ]
  }
]

// These reads are supported by the single-key Worker. Dataset file responses can
// contain credential-bearing download URLs, so that route stays on Compose.
export const cloudflareApiGroups = apiGroups
  .map((group) => ({
    ...group,
    apis: group.apis.filter(
      ({ method, endpoint }) =>
        (method === undefined || method === 'GET') && endpoint !== '/shodan/data/{dataset}'
    )
  }))
  .filter(({ apis }) => apis.length > 0)
