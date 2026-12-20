#!/usr/bin/env node
/**
 * 每日仓库同步（所有内容都由 Action 预生成并写进仓库，页面运行时不再请求 GitHub API）：
 *   GooseHost 组织仓库 + 真实统计 -> index.html
 *   GooseHost 组织仓库 + 组织全部成员的个人仓库 + README -> works/index.html（动态抓取成员，成员公开后自动纳入）
 * 由 .github/workflows/daily-repos.yml 每天定时运行，也可本地 `node scripts/daily-repos.mjs`。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const API = 'https://api.github.com';
const README_LIMIT = 40000; // 单个 README 最多嵌入的字符数，避免页面过大

const ORG = 'GooseHost';
// 官网首页项目为手动维护，不再自动同步；此处只同步作品集。
const TARGETS = [
  { file: 'works/index.html', marker: 'USER_REPOS', withReadme: true }
];

const authHeaders = () => ({
  'User-Agent': 'goosehost-daily-repos',
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {})
});

const slim = r => ({
  full_name: r.full_name,
  name: r.name,
  description: r.description || '',
  language: r.language || '',
  stargazers_count: r.stargazers_count || 0,
  forks_count: r.forks_count || 0,
  open_issues_count: r.open_issues_count || 0,
  html_url: r.html_url,
  homepage: r.homepage || '',
  topics: r.topics || [],
  fork: !!r.fork,
  archived: !!r.archived,
  size: r.size || 0,
  created_at: r.created_at,
  updated_at: r.updated_at,
  default_branch: r.default_branch || 'main'
});

async function fetchRepos(endpoint, owner) {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const res = await fetch(`${API}/${endpoint}?per_page=100&page=${page}&type=all`, {
      headers: { Accept: 'application/vnd.github+json', ...authHeaders() }
    });
    if (!res.ok) throw new Error(`${endpoint} page ${page}: HTTP ${res.status}`);
    const data = await res.json();
    out.push(...data);
    if (data.length < 100) break;
  }
  // 只保留目标 owner 名下的仓库（users/.../repos?type=all 会混入其所属组织的仓库）
  const owned = out.filter(r => r.owner && r.owner.login === owner);
  // 去重
  const map = new Map();
  owned.forEach(r => map.set(r.full_name, r));
  return [...map.values()].map(slim);
}

/* 动态抓取组织全部成员：优先尝试含私有成员（filter=all，需 members:read 权限），
   失败则降级为公开成员。这样成员日后公开后无需改代码即可自动纳入作品集。 */
async function fetchOrgMembers(org) {
  const members = new Map();
  const variants = ['filter=all&', '']; // 先全量，再公开
  for (const variant of variants) {
    let full = false;
    for (let page = 1; page <= 10; page++) {
      const url = `${API}/orgs/${org}/members?${variant}per_page=100&page=${page}`;
      const res = await fetch(url, {
        headers: { Accept: 'application/vnd.github+json', ...authHeaders() }
      });
      if (!res.ok) break; // 权限不足/出错则切换到下一种 variant
      const data = await res.json();
      data.forEach(m => members.set(m.login, m));
      if (data.length < 100) { full = true; break; }
    }
    if (full) break;
  }
  return [...members.values()];
}

/* 并发受限的 map，避免一次性打出几十个请求 */
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

async function fetchReadme(fullName) {
  try {
    const res = await fetch(`${API}/repos/${fullName}/readme`, {
      headers: { Accept: 'application/vnd.github.raw+json', ...authHeaders() }
    });
    if (!res.ok) return '';
    let md = await res.text();
    if (md.length > README_LIMIT) md = md.slice(0, README_LIMIT) + '\n\n> README 过长，已截断。';
    return md;
  } catch (e) {
    console.warn(`  ! README ${fullName}: ${e.message}`);
    return '';
  }
}

function embed(file, marker, value) {
  const p = path.join(ROOT, file);
  let html = fs.readFileSync(p, 'utf8');
  // 转义 < 防止 description / README 中的 </script> 提前闭合脚本
  const json = JSON.stringify(value, null, 0).replace(/</g, '\\u003c');
  const block = `<!-- ${marker}:START -->\n<script>window.${marker} = ${json};</script>\n<!-- ${marker}:END -->`;
  const re = new RegExp(`<!-- ${marker}:START -->[\\s\\S]*?<!-- ${marker}:END -->`);
  if (!re.test(html)) throw new Error(`未找到标记 ${marker}（文件 ${file}）`);
  html = html.replace(re, block);
  fs.writeFileSync(p, html, 'utf8');
}

(async () => {
  // 作品集 = 组织仓库 + 全部成员的个人仓库，按 full_name 去重。
  // 成员列表动态抓取，日后成员公开后自动纳入，无需改代码。
  const orgRepos = await fetchRepos(`orgs/${ORG}/repos`, ORG);
  const members = await fetchOrgMembers(ORG);
  console.log(`组织成员 (${members.length}): ${members.map(m => m.login).join(', ') || '无'}`);
  const memberRepos = await mapLimit(members, 5, m => fetchRepos(`users/${m.login}/repos`, m.login));
  const byFullName = new Map();
  [...orgRepos, ...memberRepos.flat()].forEach(r => byFullName.set(r.full_name, r));
  let repos = [...byFullName.values()];

  for (const t of TARGETS) {
    let out = repos;
    if (t.withReadme) {
      const readmes = await mapLimit(out, 6, r => fetchReadme(r.full_name));
      out = out.map((r, i) => ({ ...r, readme: readmes[i] }));
      console.log(`${t.file}: README ${readmes.filter(Boolean).length}/${out.length}`);
    }
    embed(t.file, t.marker, out);
    console.log(`${t.file}: 写入 ${out.length} 个仓库`);
  }
})().catch(e => {
  console.error('同步失败:', e.message);
  process.exit(1);
});
