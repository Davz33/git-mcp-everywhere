import type { RepoData } from "../../../shared/repoData.js";
import type { RepoHandler, Tool } from "./RepoHandler.js";
import { z } from "zod";
import { exec } from "child_process";
import { promisify } from "util";
import { readFile, readdir, stat } from "fs/promises";
import { join, basename } from "path";

const execAsync = promisify(exec);

interface LocalRepoData extends RepoData {
  localPath: string;
}

class LocalGitRepoHandler implements RepoHandler {
  name = "local-git";

  getTools(repoData: RepoData, env: any, ctx: any): Array<Tool> {
    const localRepoData = repoData as LocalRepoData;

    return [
      {
        name: "fetch_local_documentation",
        description: `Fetch documentation from local git repository at ${localRepoData.localPath}`,
        paramsSchema: z.union([z.object({}), z.null()]),
        cb: async () => {
          return this.fetchDocumentation({ repoData: localRepoData, env, ctx });
        },
      },
      {
        name: "search_local_documentation",
        description: `Search documentation in local git repository at ${localRepoData.localPath}`,
        paramsSchema: {
          query: z
            .string()
            .describe("The search query to find relevant documentation"),
        },
        cb: async ({ query }) => {
          return this.searchRepositoryDocumentation({
            repoData: localRepoData,
            query,
            env,
            ctx,
          });
        },
      },
      {
        name: "search_local_code",
        description: `Search code files in local git repository at ${localRepoData.localPath}`,
        paramsSchema: {
          query: z
            .string()
            .describe("The search query to find relevant code files"),
          fileExtensions: z
            .array(z.string())
            .optional()
            .describe(
              "File extensions to search in (e.g., ['.ts', '.js', '.py'])",
            ),
        },
        cb: async ({ query, fileExtensions }) => {
          return this.searchRepositoryCode({
            repoData: localRepoData,
            query,
            fileExtensions,
            env,
            ctx,
          });
        },
      },
      {
        name: "get_local_git_info",
        description: `Get git repository information for local repo at ${localRepoData.localPath}`,
        paramsSchema: z.union([z.object({}), z.null()]),
        cb: async () => {
          return this.getGitInfo(localRepoData.localPath);
        },
      },
    ];
  }

  async fetchDocumentation({
    repoData,
    env,
    ctx,
  }: {
    repoData: LocalRepoData;
    env: any;
    ctx: any;
  }): Promise<{
    fileUsed: string;
    content: { type: "text"; text: string }[];
  }> {
    const { localPath } = repoData;
    console.log(
      "LocalGitRepoHandler: fetchDocumentation called with localPath:",
      localPath,
    );

    // Look for common documentation files
    const docFiles = [
      "README.md",
      "README.rst",
      "README.txt",
      "README",
      "docs/README.md",
      "docs/index.md",
      "CHANGELOG.md",
      "CONTRIBUTING.md",
      "LICENSE",
      "LICENSE.md",
    ];

    let content = "";
    let fileUsed = "";

    for (const docFile of docFiles) {
      try {
        const fullPath = join(localPath, docFile);
        const fileContent = await readFile(fullPath, "utf-8");
        if (fileContent.trim()) {
          content += `\n\n=== ${docFile} ===\n${fileContent}`;
          if (!fileUsed) fileUsed = docFile;
        }
      } catch (error) {
        // File doesn't exist, continue to next
        continue;
      }
    }

    // If no documentation found, try to get a directory listing
    if (!content) {
      try {
        const files = await this.getDirectoryStructure(localPath, 2);
        content = `No standard documentation files found. Repository structure:\n${files}`;
        fileUsed = "directory-structure";
      } catch (error) {
        content = `Error reading repository: ${error}`;
        fileUsed = "error";
      }
    }

    return {
      fileUsed,
      content: [{ type: "text", text: content }],
    };
  }

  async searchRepositoryDocumentation({
    repoData,
    query,
    env,
    ctx,
  }: {
    repoData: LocalRepoData;
    query: string;
    env: any;
    ctx: any;
  }): Promise<{
    searchQuery: string;
    content: { type: "text"; text: string }[];
  }> {
    const { localPath } = repoData;

    try {
      // Search in documentation files using grep
      const { stdout } = await execAsync(
        `grep -r -i -n "${query}" "${localPath}" --include="*.md" --include="*.rst" --include="*.txt" --include="README*" --include="CHANGELOG*" --include="CONTRIBUTING*" | head -20`,
        { cwd: localPath },
      );

      const results = stdout.trim();
      const content = results
        ? `Search results for "${query}":\n\n${results}`
        : `No documentation found matching "${query}"`;

      return {
        searchQuery: query,
        content: [{ type: "text", text: content }],
      };
    } catch (error) {
      return {
        searchQuery: query,
        content: [
          { type: "text", text: `Error searching documentation: ${error}` },
        ],
      };
    }
  }

  async searchRepositoryCode({
    repoData,
    query,
    fileExtensions,
    env,
    ctx,
  }: {
    repoData: LocalRepoData;
    query: string;
    fileExtensions?: string[];
    env: any;
    ctx: any;
  }): Promise<{
    searchQuery: string;
    content: { type: "text"; text: string }[];
  }> {
    const { localPath } = repoData;

    try {
      // Build grep command with file extensions
      let grepCmd = `grep -r -i -n "${query}" "${localPath}"`;

      if (fileExtensions && fileExtensions.length > 0) {
        const includeArgs = fileExtensions
          .map((ext) => `--include="*${ext}"`)
          .join(" ");
        grepCmd += ` ${includeArgs}`;
      } else {
        // Default to common code file extensions
        grepCmd += ` --include="*.ts" --include="*.js" --include="*.py" --include="*.java" --include="*.cpp" --include="*.c" --include="*.go" --include="*.rs" --include="*.php" --include="*.rb"`;
      }

      // Exclude common non-code directories
      grepCmd += ` --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist --exclude-dir=build --exclude-dir=.next`;

      // Limit results
      grepCmd += ` | head -30`;

      const { stdout } = await execAsync(grepCmd, { cwd: localPath });

      const results = stdout.trim();
      const content = results
        ? `Code search results for "${query}":\n\n${results}`
        : `No code found matching "${query}"`;

      return {
        searchQuery: query,
        content: [{ type: "text", text: content }],
      };
    } catch (error) {
      return {
        searchQuery: query,
        content: [{ type: "text", text: `Error searching code: ${error}` }],
      };
    }
  }

  async getGitInfo(localPath: string): Promise<{
    content: { type: "text"; text: string }[];
  }> {
    try {
      const [remoteResult, branchResult, statusResult] =
        await Promise.allSettled([
          execAsync("git remote -v", { cwd: localPath }),
          execAsync("git branch --show-current", { cwd: localPath }),
          execAsync("git status --porcelain", { cwd: localPath }),
        ]);

      let info = "Git Repository Information:\n\n";

      if (remoteResult.status === "fulfilled") {
        info += `Remotes:\n${remoteResult.value.stdout}\n`;
      }

      if (branchResult.status === "fulfilled") {
        info += `Current Branch: ${branchResult.value.stdout.trim()}\n\n`;
      }

      if (statusResult.status === "fulfilled") {
        const status = statusResult.value.stdout.trim();
        info += status
          ? `Uncommitted Changes:\n${status}\n`
          : "No uncommitted changes\n";
      }

      return {
        content: [{ type: "text", text: info }],
      };
    } catch (error) {
      return {
        content: [{ type: "text", text: `Error getting git info: ${error}` }],
      };
    }
  }

  private async getDirectoryStructure(
    path: string,
    maxDepth: number,
    currentDepth = 0,
  ): Promise<string> {
    if (currentDepth >= maxDepth) return "";

    try {
      const items = await readdir(path);
      let structure = "";

      for (const item of items) {
        if (item.startsWith(".")) continue; // Skip hidden files

        const itemPath = join(path, item);
        const stats = await stat(itemPath);

        const indent = "  ".repeat(currentDepth);
        if (stats.isDirectory()) {
          structure += `${indent}📁 ${item}/\n`;
          if (currentDepth < maxDepth - 1) {
            structure += await this.getDirectoryStructure(
              itemPath,
              maxDepth,
              currentDepth + 1,
            );
          }
        } else {
          structure += `${indent}📄 ${item}\n`;
        }
      }

      return structure;
    } catch (error) {
      return `Error reading directory: ${error}`;
    }
  }
}

let localGitRepoHandler: LocalGitRepoHandler;
export function getLocalGitRepoHandler(): LocalGitRepoHandler {
  if (!localGitRepoHandler) {
    localGitRepoHandler = new LocalGitRepoHandler();
  }
  return localGitRepoHandler;
}
