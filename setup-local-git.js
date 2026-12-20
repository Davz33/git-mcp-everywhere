#!/usr/bin/env node

import { readFile, writeFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Get the local git repository path from command line arguments
const localRepoPath = process.argv[2];

if (!localRepoPath) {
  console.log('Usage: node setup-local-git.js <path-to-git-repo>');
  console.log('Example: node setup-local-git.js /Users/username/my-project');
  process.exit(1);
}

async function validateGitRepo(path) {
  try {
    await execAsync('git rev-parse --git-dir', { cwd: path });
    return true;
  } catch (error) {
    return false;
  }
}

async function generateCursorConfig(localRepoPath) {
  const configPath = join(process.env.HOME || process.env.USERPROFILE, '.cursor', 'mcp.json');
  
  let existingConfig = {};
  try {
    const configContent = await readFile(configPath, 'utf-8');
    existingConfig = JSON.parse(configContent);
  } catch (error) {
    // Config file doesn't exist, that's fine
  }

  const repoName = localRepoPath.split('/').pop() || 'local-repo';
  const configKey = `local-git-${repoName}`.replace(/[^a-zA-Z0-9-]/g, '-');

  const newConfig = {
    ...existingConfig,
    mcpServers: {
      ...existingConfig.mcpServers,
      [configKey]: {
        command: "node",
        args: [
          `${__dirname}/mcp-local-runner.js`,
          `/local/${repoName}`
        ],
        env: {
          LOCAL_REPO_PATH: localRepoPath
        }
      }
    }
  };

  await writeFile(configPath, JSON.stringify(newConfig, null, 2));
  console.log(`✅ Added local git repository configuration to ${configPath}`);
  console.log(`📁 Repository: ${localRepoPath}`);
  console.log(`🔧 Config key: ${configKey}`);
  console.log(`🌐 Endpoint: /local/${repoName}`);
  console.log('');
  console.log('To use this configuration:');
  console.log('1. Restart Cursor');
  console.log('2. The MCP server will automatically start and connect to your local repository');
  console.log('3. You can now ask questions about your local codebase!');
}

async function main() {
  console.log('🔍 Validating git repository...');
  
  const isValidGit = await validateGitRepo(localRepoPath);
  if (!isValidGit) {
    console.error(`❌ Error: ${localRepoPath} is not a valid git repository`);
    process.exit(1);
  }

  console.log('✅ Valid git repository found');
  console.log('📝 Generating Cursor MCP configuration...');
  
  await generateCursorConfig(localRepoPath);
}

main().catch(error => {
  console.error('❌ Fatal error:', error);
  process.exit(1);
});
