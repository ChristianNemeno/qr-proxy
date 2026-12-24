export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  created_at: string;
}

export interface LinkRow {
  id: string;
  user_id: string;
  slug: string;
  title: string;
  target_url: string;
  is_active: number;
  expires_at: string | null;
  scan_count: number;
  last_scanned_at: string | null;
  created_at: string;
  updated_at: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    user: AuthUser;
    sessionTokenHash: string;
  };
};
