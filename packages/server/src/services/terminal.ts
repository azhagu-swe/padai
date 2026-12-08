import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import type { WebSocket } from 'ws';
import { tServer, type ServerLocale } from '../i18n/index.js';

export function attachTerminalSocket(
  ws: WebSocket,
  cwd: string,
  locale: ServerLocale = 'en',
): void {
  const isWin = process.platform === 'win32';
  const shell = isWin ? 'powershell.exe' : process.env.SHELL || '/bin/sh';
  const args = isWin ? ['-NoLogo'] : ['-i'];

  let proc: ChildProcessWithoutNullStreams;
  try {
    proc = spawn(shell, args, {
      cwd,
      env: { ...process.env, TERM: 'xterm-256color' },
      stdio: 'pipe',
    });
  } catch (err) {
    const errText = tServer(locale, 'errors.terminalSpawnFailed', {
      cwd,
      error: err instanceof Error ? err.message : String(err),
    });
    ws.send(`\r\n\x1b[31m${errText}\x1b[0m\r\n`);
    ws.close();
    return;
  }

  ws.send(`\x1b[38;5;214m${tServer(locale, 'errors.terminalBanner')}\x1b[0m \x1b[2m(${cwd})\x1b[0m\r\n`);

  const onData = (chunk: Buffer) => {
    if (ws.readyState === 1) {
      ws.send(chunk.toString('utf8').replace(/\r?\n/g, '\r\n'));
    }
  };

  proc.stdout.on('data', onData);
  proc.stderr.on('data', onData);

  proc.on('exit', (code) => {
    if (ws.readyState === 1) {
      ws.send(`\r\n\x1b[2m${tServer(locale, 'errors.terminalExited', { code: code ?? 0 })}\x1b[0m\r\n`);
      ws.close();
    }
  });

  ws.on('message', (raw) => {
    const text = raw.toString();
    try {
      const parsed = JSON.parse(text) as { type?: string; data?: string };
      if (parsed.type === 'input' && typeof parsed.data === 'string') {
        proc.stdin.write(parsed.data.replace(/\r/g, '\n'));
        return;
      }
      if (parsed.type === 'resize') {
        return;
      }
    } catch {
      // Raw text fallback
    }
    proc.stdin.write(text.replace(/\r/g, '\n'));
  });

  ws.on('close', () => {
    try {
      proc.kill();
    } catch {
      // ignore
    }
  });
}
