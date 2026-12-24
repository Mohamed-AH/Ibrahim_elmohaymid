/* One commit to main with the given files (the git data API: base tree -> new tree -> commit -> move main), used by
   «تحديث الموقع» (review/worker.js) and «أخفِها من الموقع الآن» (review/find.js, the page and the bot). -> { changed } */
import { REPO } from "./data.js";

export async function commitChoices(env, files, message, fetcher = fetch) {
  const gh = (path, init = {}) => fetcher(`https://api.github.com/repos/${REPO}/${path}`, { ...init, headers: { authorization: "Bearer " + env.GH_TOKEN, accept: "application/vnd.github+json",
    "user-agent": "almuhaymid-review", "x-github-api-version": "2022-11-28", ...(init.body ? { "content-type": "application/json" } : {}) } })
    .then(async r => { if (!r.ok) throw new Error(`GitHub answered ${r.status} on ${path.split("/").slice(0, 2).join("/")}`); return r.json(); });
  const ref = await gh("git/ref/heads/main"), head = await gh(`git/commits/${ref.object.sha}`);
  const tree = await gh("git/trees", { method: "POST", body: JSON.stringify({ base_tree: head.tree.sha, tree: Object.entries(files).map(([path, content]) => ({ path, mode: "100644", type: "blob", content })) }) });
  if (tree.sha === head.tree.sha) return { changed: false };
  const commit = await gh("git/commits", { method: "POST", body: JSON.stringify({ message, tree: tree.sha, parents: [head.sha] }) });
  await gh("git/refs/heads/main", { method: "PATCH", body: JSON.stringify({ sha: commit.sha }) });
  return { changed: true };
}
