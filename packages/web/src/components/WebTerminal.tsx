import React, { useEffect, useRef } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { useAppStore } from '@/store/useAppStore';

interface WebTerminalProps {
  workspaceId: string;
}

export const WebTerminal: React.FC<WebTerminalProps> = ({ workspaceId }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const language = useAppStore((s) => s.language);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 12,
      fontFamily: '"JetBrains Mono", monospace',
      theme: {
        background: '#070A11',
        foreground: '#F8FAFC',
        cursor: '#F59E0B',
        selectionBackground: 'rgba(245, 158, 11, 0.25)',
      },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(el);
    fitAddon.fit();

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(
      `${proto}//${window.location.host}/ws/terminal?workspaceId=${encodeURIComponent(workspaceId)}&lang=${encodeURIComponent(language)}`,
    );

    ws.onmessage = (ev) => {
      term.write(String(ev.data));
    };

    const dataDispose = term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'input', data }));
      }
    });

    const onResize = () => fitAddon.fit();
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      dataDispose.dispose();
      ws.close();
      term.dispose();
    };
  }, [workspaceId, language]);

  return <div ref={containerRef} className="h-full min-h-[260px] w-full overflow-hidden rounded-lg bg-bg-terminal p-1" />;
};
