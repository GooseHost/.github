const API = 'https://api.github.com/';

export async function githubFetch(endpoint, accept = 'application/vnd.github+json') {
  const url = new URL(endpoint, API);
  const res = await fetch(url, {
    headers: {
      Accept: accept,
      'User-Agent': 'goosehost-daily-repos',
      ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {})
    }
  });
  return res;
}

export function githubError(res) {
  return Object.assign(new Error(`${res.url}: HTTP ${res.status}`), {
    status: res.status,
    rateLimited: res.headers.get('x-ratelimit-remaining') === '0' || res.headers.has('retry-after')
  });
}

export async function githubList(endpoint) {
  let url = new URL(endpoint, API);
  url.searchParams.set('per_page', '100');
  const items = [];
  while (url) {
    const res = await githubFetch(url);
    if (!res.ok) throw githubError(res);
    items.push(...await res.json());
    const next = res.headers.get('link')?.match(/<([^>]+)>;\s*rel="next"/);
    url = next && new URL(next[1], API);
    if (url && url.origin !== new URL(API).origin) throw new Error('GitHub 分页链接来源不正确');
  }
  return items;
}

export async function fetchReleases(fullName) {
  const endpoint = `repos/${fullName}/releases`;
  const releases = (await githubList(endpoint)).filter(release => !release.draft);
  const details = [];
  for (const release of releases) {
    // 小列表直接用 Release 自带的附件；达到默认分页大小时，通过附件接口取完整列表。
    const assets = release.assets.length < 30
      ? release.assets
      : await githubList(`${endpoint}/${release.id}/assets`);
    details.push({
      tag_name: release.tag_name,
      name: release.name || '',
      published_at: release.published_at || release.created_at,
      prerelease: release.prerelease,
      html_url: release.html_url,
      body: release.body || '',
      zipball_url: release.zipball_url,
      tarball_url: release.tarball_url,
      assets: assets.map(asset => ({
        name: asset.name,
        label: asset.label || '',
        size: asset.size,
        browser_download_url: asset.browser_download_url
      }))
    });
  }
  return details.sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at));
}

export function reposScript(repos) {
  return `// 由 scripts/daily-repos.mjs 生成。\nwindow.GOOSEHOST_REPOS = ${JSON.stringify(repos, null, 2)};\n`;
}
