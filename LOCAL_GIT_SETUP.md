# Local Git Repository Support

This MCP server now supports local git repositories! You can use it to analyze and search through your local codebases without needing to push them to GitHub.

## Features

- **Local Documentation Fetching**: Automatically finds and reads README files, CHANGELOG, CONTRIBUTING guides, etc.
- **Local Code Search**: Search through your codebase with file extension filtering
- **Local Documentation Search**: Search within documentation files
- **Git Information**: Get repository status, current branch, and remote information
- **Automatic Server Management**: Cursor automatically starts the MCP server when needed

## Quick Setup

### Option 1: Automatic Setup (Recommended)

Use the provided setup script to automatically configure Cursor:

```bash
node setup-local-git.js /path/to/your/git/repo
```

Example:
```bash
node setup-local-git.js /Users/username/my-awesome-project
```

This will:
- Validate that the path is a git repository
- Add the configuration to your `~/.cursor/mcp.json` file
- Provide instructions for next steps

### Option 2: Manual Setup

Add this to your `~/.cursor/mcp.json` file:

```json
{
  "mcpServers": {
    "my-local-repo": {
      "command": "node",
      "args": [
        "/path/to/git-mcp/mcp-local-runner.js",
        "/local/path/to/your/git/repo"
      ]
    }
  }
}
```

## Usage

After setup, restart Cursor and you can:

1. **Ask about your codebase**: "What does the main function do in this project?"
2. **Search for specific code**: "Find all functions that handle authentication"
3. **Get documentation**: "What's in the README for this project?"
4. **Check git status**: "What's the current branch and any uncommitted changes?"

## Available Tools

When connected to a local repository, you'll have access to these tools:

- `fetch_local_documentation`: Get all documentation files (README, CHANGELOG, etc.)
- `search_local_documentation`: Search within documentation files
- `search_local_code`: Search through code files with optional extension filtering
- `get_local_git_info`: Get git repository information (branch, remotes, status)

## Examples

### Search for specific code patterns:
```
Find all TypeScript files that export a function named "validate"
```

### Get project documentation:
```
What's the setup process described in the README?
```

### Check git status:
```
What branch am I on and are there any uncommitted changes?
```

## Multiple Local Repositories

You can set up multiple local repositories by running the setup script multiple times:

```bash
node setup-local-git.js /path/to/project1
node setup-local-git.js /path/to/project2
node setup-local-git.js /path/to/project3
```

Each will get its own configuration key in Cursor.

## Troubleshooting

### "Not a valid git repository"
Make sure the path you provide points to a directory containing a `.git` folder.

### "Server failed to start"
- Check if port 5173 is available
- Make sure you have Node.js and npm installed
- Try running `npm install` in the git-mcp directory

### "MCP connection failed"
- Restart Cursor after adding the configuration
- Check that the path in your configuration is correct
- Verify the git repository is accessible

## Technical Details

- **Endpoint Pattern**: `/local/path/to/repo`
- **Handler**: `LocalGitRepoHandler`
- **File Support**: All common documentation formats (MD, RST, TXT) and code files
- **Search**: Uses `grep` for fast text search with regex support
- **Git Integration**: Uses `git` commands to get repository information

## Security Notes

- The local git handler only reads files, never modifies them
- Git commands are executed in read-only mode
- No sensitive information is transmitted to external services
- All operations are performed locally on your machine
