export type ServerLocale = 'en' | 'ta';

export interface ServerLocaleMeta {
  id: ServerLocale;
  label: string;
  nativeLabel: string;
}

export interface ServerDictionary {
  common: {
    done: string;
    noOutput: string;
    commandFailed: string;
    cloneCompleted: string;
    cloneProgress: string;
    preparedProposals: string;
  };
  errors: {
    internalServer: string;
    agentNotFound: string;
    promptNotFound: string;
    skillNotFound: string;
    workspaceNotFound: string;
    messageNotFound: string;
    diffArtifactNotFound: string;
    terminalArtifactNotFound: string;
    invalidDocRequest: string;
    docNotFound: string;
    dirListFailed: string;
    folderNotExist: string;
    parentDirNotExist: string;
    targetDirNotEmpty: string;
    gitCloneFailed: string;
    fileReadFailed: string;
    pathEscapesRoot: string;
    fileNotFound: string;
    terminalSpawnFailed: string;
    terminalBanner: string;
    terminalExited: string;
  };
  validation: {
    invalidInput: string;
    apiKeyRequired: string;
    verificationFailed: string;
    ollamaHttpError: string;
    ollamaUnreachable: string;
  };
  orchestrator: {
    noAgentsAssigned: string;
    handoffBanner: string;
    offlineHeader: string;
    offlineReviewed: string;
    offlineSampleFiles: string;
    offlineEmptyDir: string;
    offlineFooter: string;
    offlineTerminalReason: string;
    offlineDiffSummary: string;
    agentError: string;
  };
  providers: {
    anthropicLabel: string;
    googleLabel: string;
    openaiLabel: string;
    ollamaLabel: string;
  };
}
