// Core types for Antigravity

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  role: 'admin' | 'user';
  createdAt: string;
}

export interface Session {
  userId: string;
  role: 'admin' | 'user';
  expiresAt: number; // Unix timestamp
}

export interface PromptBatch {
  id: string;
  name: string;
  audioKey: string | null;
  clipCount: number;
  releaseDate: string; // ISO date string
  createdAt: string;
}

export interface Prompt {
  id: string;
  batchId: string;
  userId: string;
  text: string;
  imageKey: string | null;
  order: number;
  instagram?: {
    caption: string;
    handle: string;
  };
}

export interface Upload {
  id: string;
  promptId: string;
  userId: string;
  clips: string[]; // R2 keys
  finalVideoKey: string | null;
  status: 'pending' | 'processing' | 'done' | 'error';
  checklist: {
    reviewedPrompt: boolean;
    createdOnSora: boolean;
    uploadedClips: boolean;
    // finalVideoReady is derived from status === 'done'
  };
  createdAt: string;
}

// Workers bindings
export interface Env {
  AUTH: KVNamespace;
  DATA: KVNamespace;
  MEDIA: R2Bucket;
  ENV: string;
}
