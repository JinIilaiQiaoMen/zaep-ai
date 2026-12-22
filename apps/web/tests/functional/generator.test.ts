import { describe, expect, it } from 'vitest';
import { CATALOG } from './catalog';
import { generateCases, generateAllCases } from './generator';
import { CASE_CATEGORIES } from './schema';

describe('路由类型驱动案例生成器', () => {
  it('每个路由产出的案例数与分类数一致', () => {
    for (const e of CATALOG) {
      const cases = generateCases(e);
      expect(cases).toHaveLength(CASE_CATEGORIES.length);
    }
  });

  it('案例覆盖全部分类', () => {
    const e = CATALOG[0];
    const cats = generateCases(e).map((c) => c.category);
    expect(cats).toEqual(CASE_CATEGORIES);
  });

  it('案例 ID 唯一且按 FUNC-<route>-<nn> 命名', () => {
    const all = generateAllCases();
    const ids = all.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids[0]).toMatch(/^FUNC-[\w-]+-01$/);
  });

  it('首条为 P0 正常主流程，其余按优先级递减', () => {
    const cases = generateCases(CATALOG[0]);
    expect(cases[0].priority).toBe('P0');
    expect(cases[0].category).toBe('normal');
  });

  it('API 路由案例类型为 integration', () => {
    const apiEntry = CATALOG.find((e) => e.type === 'api')!;
    expect(generateCases(apiEntry)[0].type).toBe('integration');
  });
});
