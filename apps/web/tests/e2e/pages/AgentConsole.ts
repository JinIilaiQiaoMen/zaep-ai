import { Page } from '@playwright/test';

export class AgentConsole {
  constructor(public readonly page: Page) {}

  async goto() {
    await this.page.goto('/agent-console');
  }

  async createAgent(name: string, role: string) {
    await this.page.click('button:has-text("创建智能体")');
    await this.page.fill('input[name="name"]', name);
    await this.page.selectOption('select[name="role"]', role);
    await this.page.click('button:has-text("创建")');
  }
}
