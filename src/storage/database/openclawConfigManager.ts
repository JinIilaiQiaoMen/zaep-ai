export interface OpenClawConfig {
  id: string;
  webhookUrl: string;
  apiKey: string;
  autoTrigger: boolean;
  notifyOnStart: boolean;
  notifyOnComplete: boolean;
  notifyOnError: boolean;
  description: string;
  createdAt: string;
  updatedAt: string;
}

interface OpenClawConfigInput {
  webhookUrl: string;
  apiKey: string;
  autoTrigger?: boolean;
  notifyOnStart?: boolean;
  notifyOnComplete?: boolean;
  notifyOnError?: boolean;
  description?: string;
}

class OpenClawConfigManager {
  private configs: Map<string, OpenClawConfig> = new Map();
  private defaultConfigId: string = 'default';

  constructor() {
    this.configs.set(this.defaultConfigId, {
      id: this.defaultConfigId,
      webhookUrl: '',
      apiKey: '',
      autoTrigger: false,
      notifyOnStart: true,
      notifyOnComplete: true,
      notifyOnError: true,
      description: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  async getConfig(): Promise<OpenClawConfig | null> {
    const config = this.configs.get(this.defaultConfigId);
    return config || null;
  }

  async createConfig(input: OpenClawConfigInput): Promise<OpenClawConfig> {
    const existing = this.configs.get(this.defaultConfigId);
    const now = new Date().toISOString();
    
    const newConfig: OpenClawConfig = {
      id: this.defaultConfigId,
      webhookUrl: input.webhookUrl,
      apiKey: input.apiKey,
      autoTrigger: input.autoTrigger ?? false,
      notifyOnStart: input.notifyOnStart ?? true,
      notifyOnComplete: input.notifyOnComplete ?? true,
      notifyOnError: input.notifyOnError ?? true,
      description: input.description ?? '',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    
    this.configs.set(this.defaultConfigId, newConfig);
    return newConfig;
  }

  async updateConfig(id: string, updates: Partial<OpenClawConfigInput>): Promise<OpenClawConfig | null> {
    const existing = this.configs.get(id);
    if (!existing) {
      return null;
    }

    const updatedConfig: OpenClawConfig = {
      ...existing,
      ...updates,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };

    this.configs.set(id, updatedConfig);
    return updatedConfig;
  }

  async deleteConfig(id: string): Promise<boolean> {
    if (id === this.defaultConfigId) {
      const now = new Date().toISOString();
      this.configs.set(this.defaultConfigId, {
        id: this.defaultConfigId,
        webhookUrl: '',
        apiKey: '',
        autoTrigger: false,
        notifyOnStart: true,
        notifyOnComplete: true,
        notifyOnError: true,
        description: '',
        createdAt: now,
        updatedAt: now,
      });
      return true;
    }
    return false;
  }
}

export const openclawConfigManager = new OpenClawConfigManager();
