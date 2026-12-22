import { Tool, ToolParameters, ToolDefinition, ToolResult } from "../types";

export abstract class BaseTool implements Tool {
  abstract name: string;
  abstract description: string;
  abstract parameters: ToolParameters;
  version?: string;
  category?: string;
  tags?: string[];
  enabled?: boolean;
  timeout?: number;
  maxRetries?: number;

  get definition(): ToolDefinition {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  abstract execute(params: Record<string, any>): Promise<ToolResult>;
}
