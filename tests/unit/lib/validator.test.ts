import { describe, it, expect } from 'vitest';
import { z } from 'zod';

describe('Validator', () => {
  it('should validate agent name length', () => {
    const agentSchema = z.object({
      name: z.string().max(50, '智能体名称不能超过50个字符')
    });
    
    const result = agentSchema.safeParse({ name: 'a'.repeat(51) });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe('智能体名称不能超过50个字符');
  });

  it('should accept valid agent name', () => {
    const agentSchema = z.object({
      name: z.string().max(50, '智能体名称不能超过50个字符')
    });
    
    const result = agentSchema.safeParse({ name: '测试智能体' });
    expect(result.success).toBe(true);
  });
});
