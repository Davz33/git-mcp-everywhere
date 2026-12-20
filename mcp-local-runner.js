#!/usr/bin/env node

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createServer } from 'http';
import { promisify } from 'util';
import { exec } from 'child_process';

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Get the endpoint from command line arguments
const endpoint = process.argv[2] || '/docs';
const serverUrl = `http://localhost:5173${endpoint}`;

// Helper function to convert local path to endpoint
function convertLocalPathToEndpoint(localPath) {
  // Convert absolute path to relative endpoint
  if (localPath.startsWith('/')) {
    return `/local${localPath}`;
  } else {
    return `/local/${localPath}`;
  }
}

// Check if the endpoint is a local path
const isLocalPath = endpoint.startsWith('/local/') || endpoint.startsWith('local/');
const finalEndpoint = isLocalPath ? endpoint : endpoint;
const finalServerUrl = `http://localhost:5173${finalEndpoint}`;

// Check if server is already running
async function isServerRunning(port = 5173) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        resolve(true);
      } else {
        resolve(false);
      }
    });
    server.once('listening', () => {
      server.close();
      resolve(false);
    });
    server.listen(port);
  });
}

// Wait for server to be ready
async function waitForServer(url, maxAttempts = 30) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const response = await fetch(url);
      if (response.ok || response.status === 404) {
        return true;
      }
    } catch (e) {
      // Server not ready yet
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  return false;
}

async function main() {
  const isRunning = await isServerRunning();

  if (isRunning) {
    console.log('Development server already running, connecting to:', finalServerUrl);
    // Server is already running, just proxy the MCP connection
    try {
      const { default: mcp } = await import('mcp-remote');
      await mcp(finalServerUrl);
    } catch (error) {
      // Fallback to npx if import fails
      const mcpProcess = spawn('npx', ['mcp-remote', finalServerUrl], {
        stdio: 'inherit',
        shell: true
      });

      mcpProcess.on('exit', (code) => {
        process.exit(code);
      });
    }
  } else {
    console.log('Starting development server...');

    // Start the dev server
    const devServer = spawn('npm', ['run', 'dev'], {
      cwd: __dirname,
      stdio: 'pipe',
      shell: true,
      env: { ...process.env, FORCE_COLOR: '1' }
    });

    devServer.stdout.on('data', (data) => {
      process.stdout.write(data);
    });

    devServer.stderr.on('data', (data) => {
      process.stderr.write(data);
    });

    devServer.on('error', (error) => {
      console.error(`Error starting dev server: ${error}`);
      process.exit(1);
    });

    // Wait for server to be ready
    console.log('Waiting for server to be ready...');
    const serverReady = await waitForServer('http://localhost:5173');

    if (!serverReady) {
      console.error('Server failed to start');
      devServer.kill();
      process.exit(1);
    }

    console.log('Server ready! Connecting MCP to:', finalServerUrl);

    // Now start the MCP connection
    const mcpProcess = spawn('npx', ['mcp-remote', finalServerUrl], {
      stdio: 'inherit',
      shell: true
    });

    // Handle cleanup
    const cleanup = () => {
      mcpProcess.kill();
      devServer.kill();
      process.exit(0);
    };

    process.on('SIGINT', cleanup);
    process.on('SIGTERM', cleanup);

    mcpProcess.on('exit', (code) => {
      devServer.kill();
      process.exit(code);
    });
  }
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});