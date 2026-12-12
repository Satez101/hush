// Read every commit of a local repo straight from its .git folder, in the browser.
// isomorphic-git runs on a read-only in-memory file system built from the dropped files,
// so nothing is uploaded and no git install is needed.

import type { Collector } from "../collect.ts";
import { fileRuleFor, scanText } from "../scan.ts";
import type { CommitInfo } from "../types.ts";
import { isBinary, MAX_FILE_BYTES, shouldSkipPath } from "../util.ts";
import { tick, type Progress, type VFile } from "./folder.ts";

const MAX_COMMITS = 3000;
const MAX_BLOBS = 25000;

type Stat = {
  type: "file" | "dir";
  mode: number;
  size: number;
  ino: number;
  mtimeMs: number;
  ctimeMs: number;
  uid: number;
  gid: number;
  dev: number;
  isFile(): boolean;
  isDirectory(): boolean;
  isSymbolicLink(): boolean;
};

function enoent(p: string) {
  const e = new Error(`ENOENT: no such file or directory, '${p}'`) as Error & { code: string };
  e.code = "ENOENT";
  return e;
}

/** A tiny read-only fs (plus an in-memory overlay for any write) over the dropped .git files. */
function memoryFs(files: VFile[], BufferImpl: { from(b: Uint8Array): Uint8Array }) {
  const byPath = new Map<string, VFile>();
  const dirs = new Map<string, Set<string>>();
  const overlay = new Map<string, Uint8Array>();
  const addDir = (p: string) => {
    if (!dirs.has(p)) dirs.set(p, new Set());
  };
  addDir("/");
  for (const f of files) {
    const p = "/" + f.path;
    byPath.set(p, f);
    const parts = p.split("/").filter(Boolean);
    let cur = "";
    for (let i = 0; i < parts.length; i++) {
      const parent = cur || "/";
      cur += "/" + parts[i];
      addDir(parent);
      dirs.get(parent)!.add(parts[i]);
      if (i < parts.length - 1) addDir(cur);
    }
  }
  const norm = (p: string) => ("/" + p).replace(/\/+/g, "/").replace(/\/$/, "") || "/";
  const stat = (p: string): Stat => {
    const n = norm(p);
    const f = byPath.get(n);
    const o = overlay.get(n);
    const isDir = !f && !o && dirs.has(n);
    if (!f && !o && !isDir) throw enoent(n);
    return {
      type: isDir ? "dir" : "file",
      mode: isDir ? 0o40000 : 0o100644,
      size: f?.size ?? o?.length ?? 0,
      ino: 0,
      mtimeMs: 0,
      ctimeMs: 0,
      uid: 0,
      gid: 0,
      dev: 0,
      isFile: () => !isDir,
      isDirectory: () => isDir,
      isSymbolicLink: () => false,
    };
  };
  const promises = {
    async readFile(p: string, opts?: string | { encoding?: string }) {
      const n = norm(p);
      const bytes = overlay.get(n) ?? (await byPath.get(n)?.read());
      if (!bytes) throw enoent(n);
      const enc = typeof opts === "string" ? opts : opts?.encoding;
      return enc === "utf8" ? new TextDecoder().decode(bytes) : BufferImpl.from(bytes);
    },
    async writeFile(p: string, data: Uint8Array | string) {
      overlay.set(norm(p), typeof data === "string" ? new TextEncoder().encode(data) : data);
    },
    async unlink(p: string) {
      overlay.delete(norm(p));
    },
    async readdir(p: string) {
      const d = dirs.get(norm(p));
      if (!d) throw enoent(norm(p));
      return [...d];
    },
    async mkdir() {},
    async rmdir() {},
    async stat(p: string) {
      return stat(p);
    },
    async lstat(p: string) {
      return stat(p);
    },
    async readlink(p: string): Promise<string> {
      throw enoent(norm(p));
    },
    async symlink() {},
    async chmod() {},
  };
  return { promises };
}

export interface HistoryResult {
  commits: number;
  blobs: number;
  truncated: boolean;
}

export async function scanGitHistory(gitFiles: VFile[], collector: Collector, onProgress: Progress): Promise<HistoryResult> {
  onProgress({ phase: "Opening git history" });
  const { Buffer } = await import("buffer");
  (globalThis as unknown as { Buffer?: unknown }).Buffer ??= Buffer;
  const git = await import("isomorphic-git");
  const fs = memoryFs(gitFiles, Buffer);
  const base = { fs, dir: "/", gitdir: "/.git", cache: {} as object };

  // Every branch we can see: HEAD, local branches, remote-tracking branches.
  const refs = new Set<string>(["HEAD"]);
  for (const b of await git.listBranches(base).catch(() => [] as string[])) refs.add(`refs/heads/${b}`);
  for (const b of await git.listBranches({ ...base, remote: "origin" }).catch(() => [] as string[])) {
    if (b !== "HEAD") refs.add(`refs/remotes/origin/${b}`);
  }

  const commits = new Map<string, { info: CommitInfo; tree: string; ts: number }>();
  let truncated = false;
  for (const ref of refs) {
    let log: Awaited<ReturnType<typeof git.log>> = [];
    try {
      log = await git.log({ ...base, ref, depth: MAX_COMMITS });
    } catch {
      continue;
    }
    for (const c of log) {
      if (commits.has(c.oid)) continue;
      if (commits.size >= MAX_COMMITS) {
        truncated = true;
        break;
      }
      commits.set(c.oid, {
        info: {
          sha: c.oid,
          message: c.commit.message.split("\n")[0].slice(0, 120),
          date: new Date(c.commit.author.timestamp * 1000).toISOString(),
          author: c.commit.author.name,
        },
        tree: c.commit.tree,
        ts: c.commit.author.timestamp,
      });
    }
  }

  // Oldest first, so a secret is attributed to the commit that first added it.
  const ordered = [...commits.values()].sort((a, b) => a.ts - b.ts);
  const seenTrees = new Set<string>();
  const seenBlobs = new Set<string>();
  const seenFilePaths = new Set<string>();
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let blobs = 0;

  for (let ci = 0; ci < ordered.length; ci++) {
    const c = ordered[ci];
    onProgress({ phase: "Reading every commit", detail: c.info.message, done: ci + 1, total: ordered.length });
    await tick();
    const stack: Array<{ oid: string; prefix: string }> = [{ oid: c.tree, prefix: "" }];
    while (stack.length) {
      const { oid, prefix } = stack.pop()!;
      if (seenTrees.has(oid)) continue;
      seenTrees.add(oid);
      let tree;
      try {
        tree = (await git.readTree({ ...base, oid })).tree;
      } catch {
        continue;
      }
      for (const entry of tree) {
        const path = prefix + entry.path;
        if (entry.type === "tree") {
          if (/(^|\/)(node_modules|\.next|vendor|bower_components)$/.test(path)) continue;
          stack.push({ oid: entry.oid, prefix: path + "/" });
          continue;
        }
        if (entry.type !== "blob") continue;
        const fr = fileRuleFor(path);
        if (fr && !seenFilePaths.has(path)) {
          seenFilePaths.add(path);
          collector.addFile(fr.id, path, { where: "history", commit: c.info, change: "added" });
        }
        if (seenBlobs.has(entry.oid) || shouldSkipPath(path)) continue;
        seenBlobs.add(entry.oid);
        if (blobs >= MAX_BLOBS) {
          truncated = true;
          continue;
        }
        let blob: Uint8Array;
        try {
          blob = (await git.readBlob({ ...base, oid: entry.oid })).blob;
        } catch {
          continue;
        }
        blobs++;
        if (blob.length > MAX_FILE_BYTES || isBinary(blob)) continue;
        const { hits } = scanText(decoder.decode(blob), path);
        for (const h of hits) collector.addHit(h, { where: "history", path, commit: c.info, change: "added" });
      }
    }
  }
  return { commits: ordered.length, blobs, truncated };
}
