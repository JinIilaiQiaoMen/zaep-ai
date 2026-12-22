#!/usr/bin/env node
/**
 * 一次性数据导入 CLI 入口（dry-run / apply / verify）
 *
 * 详见 scripts/import/index.mjs 与 docs/import-cli.md。
 * 也可执行：node scripts/import-cli.mjs --help
 */

import { EXIT_OK, main } from './import/index.mjs';
import { sanitizeMessage } from './import/util.mjs';

main()
  .then((code) => {
    process.exitCode = code ?? EXIT_OK;
  })
  .catch((error) => {
    console.error('导入 CLI 异常终止：' + sanitizeMessage(error instanceof Error ? error.message : error));
    process.exitCode = 1;
  });
