declare global {
  interface Element {
    readonly dataset: DOMStringMap;
  }
  interface Window {
    MemoryAuth: {
      session(): {
        id: string;
        email: string;
        name: string;
        lab: string;
        language: 'vi' | 'en';
      } | null;
      update(changes: {
        name: string;
        lab: string;
        language?: 'vi' | 'en';
        username?: string;
      }): Promise<{ name: string; lab: string; language: 'vi' | 'en'; username?: string | null }>;
      logout(): Promise<void>;
      logoutAll(): Promise<void>;
    };
    MemoryWorkspace: {
      serverOffset: number | null;
      initial: unknown;
      workspaceId: string | null;
      role: 'owner' | 'editor' | 'viewer';
      onStatus: (message: string, failed?: boolean) => void;
      save(data: unknown): void;
      flush(): Promise<boolean>;
      hasPending(): boolean;
      upload(file: File): Promise<{ id: string; name: string; size: number; src?: string }>;
      remove(id: string): Promise<void>;
      url(id: string): string;
      people(): Promise<{ people: { id: string; name: string }[]; canAssign: boolean; me: string }>;
      sampleHistory(id: string): Promise<
        {
          id: string;
          sample_code: string;
          actor_id: string | null;
          actor_name: string;
          type: 'created' | 'edited' | 'deleted';
          changes: { field: string; before: string; after: string }[];
          created_at: string;
        }[]
      >;
    };
  }
}
export {};
