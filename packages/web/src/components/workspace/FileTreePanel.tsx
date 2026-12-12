import React, { useState } from 'react';
import { ChevronDown, ChevronRight, FileCode, Folder } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { cn } from '@/lib/utils';
import type { FileTreeNode } from '@/types/padai';

interface FileTreePanelProps {
  nodes: FileTreeNode[];
  depth?: number;
  onSelectFile: (filePath: string) => void;
}

export const FileTreePanel: React.FC<FileTreePanelProps> = React.memo(({
  nodes,
  depth = 0,
  onSelectFile,
}) => {
  const { t } = useTranslation();
  const [openDirs, setOpenDirs] = useState<Record<string, boolean>>({});

  if (nodes.length === 0 && depth === 0) {
    return (
      <p className="px-2 py-3 text-xs leading-relaxed text-text-muted">
        {t('dashboard.noFilesDetected')}
      </p>
    );
  }

  return (
    <div>
      {nodes.map((node) => {
        if (node.type === 'dir') {
          const isOpen = Boolean(openDirs[node.path]);
          return (
            <div key={node.path}>
              <button
                type="button"
                onClick={() => setOpenDirs((p) => ({ ...p, [node.path]: !isOpen }))}
                style={{ paddingLeft: `${depth * 12 + 8}px` }}
                className="flex w-full items-center gap-1.5 rounded py-1.5 pr-2 text-left text-xs text-text-secondary hover:bg-bg-interactive hover:text-text-primary"
              >
                {isOpen ? (
                  <ChevronDown className="h-3 w-3 shrink-0 text-text-muted" />
                ) : (
                  <ChevronRight className="h-3 w-3 shrink-0 text-text-muted" />
                )}
                <Folder className="h-3.5 w-3.5 shrink-0 text-gold" />
                <span className="truncate">{node.name}</span>
              </button>
              {isOpen && node.children && (
                <FileTreePanel
                  nodes={node.children}
                  depth={depth + 1}
                  onSelectFile={onSelectFile}
                />
              )}
            </div>
          );
        }

        return (
          <button
            key={node.path}
            type="button"
            onClick={() => onSelectFile(node.path)}
            style={{ paddingLeft: `${depth * 12 + 22}px` }}
            className="flex w-full items-center justify-between gap-2 rounded py-1.5 pr-2 text-left text-xs text-text-secondary hover:bg-bg-interactive hover:text-text-primary"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <FileCode className="h-3.5 w-3.5 shrink-0 text-text-muted" />
              <span className="truncate font-mono text-[11px]">{node.name}</span>
            </span>
            {node.gitStatus && (
              <span
                className={cn(
                  'shrink-0 font-mono text-[10px] font-bold',
                  node.gitStatus === 'M' && 'text-status-warning',
                  node.gitStatus === 'A' && 'text-status-success',
                  node.gitStatus === 'U' && 'text-status-info',
                  node.gitStatus === 'D' && 'text-status-danger',
                )}
              >
                {node.gitStatus}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
});
