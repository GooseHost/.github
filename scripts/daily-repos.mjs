#!/usr/bin/env node
/**
 * 每日仓库同步（所有内容都由 Action 预生成并写进仓库，页面运行时不再请求 GitHub API）：
 *   GooseHost 组织仓库 + 真实统计 -> index.html
 *   Minecraftgoose 用户仓库 + README -> works.html
 * 由 .github/workflows/daily-repos.yml 每天定时运行，也可本地 `node scripts/daily-repos.mjs`。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const API = 'https://api.github.com';
const README_LIMIT = 40000; // 单个 README 最多嵌入的字符数，避免页面过大

const TARGETS = [
  { file: 'index.html',  marker: 'ORG_REPOS',  endpoint: 'orgs/GooseHost/repos',       owner: 'GooseHost' },
  { file: 'works.html',  marker: 'USER_REPOS', endpoint: 'users/Minecraftgoose/repos', owner: 'Minecraftgoose', withReadme: true }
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

/* 真实统计：只把「非 fork + 非点开头」的仓库算作产品，与页面展示规则一致 */
function computeStats(repos) {
  const products = repos.filter(r => !r.fork && r.name && !r.name.startsWith('.'));
  return {
    products: products.length,
    repos: repos.length,
    stars: repos.reduce((s, r) => s + (r.stargazers_count || 0), 0),
    languages: [...new Set(repos.map(r => r.language).filter(Boolean))].length,
    updated: new Date().toISOString()
  };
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
  let orgRepos = [];
  for (const t of TARGETS) {
    let repos = await fetchRepos(t.endpoint, t.owner);
    if (t.marker === 'ORG_REPOS') orgRepos = repos;
    if (t.withReadme) {
      const readmes = await mapLimit(repos, 6, r => fetchReadme(r.full_name));
      repos = repos.map((r, i) => ({ ...r, readme: readmes[i] }));
      console.log(`${t.file}: README ${readmes.filter(Boolean).length}/${repos.length}`);
    }
    embed(t.file, t.marker, repos);
    console.log(`${t.file}: 写入 ${repos.length} 个仓库`);
  }

  const stats = computeStats(orgRepos);
  embed('index.html', 'SITE_STATS', stats);
  console.log(`index.html: 统计 ${JSON.stringify(stats)}`);
})().catch(e => {
  console.error('同步失败:', e.message);
  process.exit(1);
});
