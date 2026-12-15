#!/usr/bin/env node
// Stage 5: "Expose deployment through MCP. Deploy, status, and rollback become tools,
// scoped per environment, so the agent's deployment powers are an allowlist rather than
// a shell script with credentials."
//
// A dependency-free MCP server over stdio (newline-delimited JSON-RPC 2.0).
//   node mcp/deploy-server.mjs --envs dev,staging
// Environments not in --envs do not exist as far as the agent is concerned. Production is
// deliberately absent from .mcp.json: the agent prepares a release, a human authorizes it.
import readline from 'node:readline';
import { deploy, status, rollback, ENVIRONMENTS } from '../scripts/deploy.mjs';

const argIdx = process.argv.indexOf('--envs');
export const allowedEnvs = (argIdx >= 0 ? process.argv[argIdx + 1] : 'dev').split(',').filter((e) => ENVIRONMENTS[e]);

const envSchema = { type: 'string', enum: allowedEnvs, description: `Target environment (${allowedEnvs.join(', ')})` };
const TOOLS = [
  {
    name: 'status',
    description: 'Current and previous release in an environment.',
    inputSchema: { type: 'object', properties: { env: envSchema }, required: ['env'] },
    run: (a) => status(a),
  },
  {
    name: 'deploy',
    description: 'Deploy a version (git sha) to an environment.',
    inputSchema: { type: 'object', properties: { env: envSchema, version: { type: 'string' } }, required: ['env', 'version'] },
    run: (a) => deploy({ ...a, actor: 'claude-agent' }),
  },
  {
    name: 'rollback',
    description: 'Roll an environment back to its previous release. The most rehearsed path in the pipeline.',
    inputSchema: { type: 'object', properties: { env: envSchema }, required: ['env'] },
    run: (a) => rollback({ ...a, actor: 'claude-agent' }),
  },
];

async function handle(msg) {
  switch (msg.method) {
    case 'initialize':
      return {
        protocolVersion: msg.params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'deploy', version: '0.1.0' },
      };
    case 'ping':
      return {};
    case 'tools/list':
      return { tools: TOOLS.map(({ run: _run, ...t }) => t) };
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === msg.params?.name);
      if (!tool) throw Object.assign(new Error(`Unknown tool ${msg.params?.name}`), { code: -32602 });
      const args = msg.params?.arguments ?? {};
      if (!allowedEnvs.includes(args.env)) {
        return { isError: true, content: [{ type: 'text', text: `Environment "${args.env}" is not available to the agent. Allowed: ${allowedEnvs.join(', ')}.` }] };
      }
      try {
        const result = await tool.run(args);
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (e) {
        return { isError: true, content: [{ type: 'text', text: e.message }] };
      }
    }
    default:
      throw Object.assign(new Error(`Method not found: ${msg.method}`), { code: -32601 });
  }
}

if (process.argv[1]?.endsWith('deploy-server.mjs')) {
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', async (line) => {
    if (!line.trim()) return;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (msg.id === undefined) return; // notification
    try {
      const result = await handle(msg);
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, result })}\n`);
    } catch (e) {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: e.code ?? -32603, message: e.message } })}\n`);
    }
  });
}

export { handle };
