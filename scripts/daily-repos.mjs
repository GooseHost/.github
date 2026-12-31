#!/usr/bin/env node
/**
 * 每日同步 GooseHost 及其成员的公开作品、README 和 Releases（含附件），
 * 写入独立数据文件。页面运行时不请求 GitHub API。
 * 由 .github/workflows/daily-repos.yml 每天定时运行，也可本地 `node scripts/daily-repos.mjs`。
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fetchReleases, githubError, githubFetch, githubList, reposScript } from './github.mjs';

const ORG = 'GooseHost';
const OUTPUT = fileURLToPath(new URL('../data/repos.js', import.meta.url));
const README_LIMIT = 40000;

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
  const repos = await githubList(`${endpoint}?type=all`);
  return repos.filter(r => r.private === false && r.owner?.login === owner).map(slim);
}

async function fetchOrgMembers(org) {
  try {
    return await githubList(`orgs/${org}/members?filter=all`);
  } catch (e) {
    if (e.rateLimited || ![403, 404].includes(e.status)) throw e;
    return githubList(`orgs/${org}/public_members`);
  }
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
  const res = await githubFetch(`repos/${fullName}/readme`, 'application/vnd.github.raw+json');
  if (res.status === 404) return '';
  if (!res.ok) throw githubError(res);
  const md = await res.text();
  return md.length > README_LIMIT ? md.slice(0, README_LIMIT) + '\n\n> README 过长，已截断。' : md;
}

function writeRepos(repos) {
  const temp = `${OUTPUT}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temp, reposScript(repos), 'utf8');
    fs.renameSync(temp, OUTPUT);
  } finally {
    fs.rmSync(temp, { force: true });
  }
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
  const repos = await mapLimit([...byFullName.values()], 5, async r => ({
    ...r,
    readme: await fetchReadme(r.full_name),
    releases: await fetchReleases(r.full_name)
  }));
  writeRepos(repos);
  const releases = repos.flatMap(r => r.releases);
  console.log(`data/repos.js: ${repos.length} 个仓库，${releases.length} 个 Release，${releases.reduce((n, r) => n + r.assets.length, 0)} 个附件`);
})().catch(e => {
  console.error('同步失败:', e.message);
  process.exit(1);
});
