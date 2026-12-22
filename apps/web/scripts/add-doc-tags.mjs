/**
 * 根据执行报告给文档打标签
 * 用法: node scripts/add-doc-tags.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

// 标签映射表（从执行报告中提取，只列需要打标签的文件）
// 格式: 相对 docs/ 的路径 => 标签
const tagMap = {
  // ❌ 低评分 → [文档有误]
  "README.md": "[文档有误]",
  "PROJECT_OVERVIEW.md": "[文档有误]",
  "ARCHITECTURE_V3.md": "[文档有误]",
  "database/schema.md": "[文档有误]",
  "AI_AGENT_INTEGRATION.md": "[文档有误]",
  "ARCHITECTURE_V2.md": "[文档有误]",
  "GO_TEMPLATE.md": "[文档有误]",
  "GSTACK_INTEGRATION.md": "[文档有误]",
  "MICROSERVICE_GUIDE.md": "[文档有误]",
  "MODEL_DOWNLOAD_GUIDE.md": "[文档有误]",
  "VUE_TEMPLATE.md": "[文档有误]",
  "DEPLOYMENT.md": "[文档有误]",
  "deployment/DEPLOYMENT.md": "[文档有误]",
  "QUICK_START.md": "[文档有误]",
  "DEVELOPMENT_GUIDE.md": "[文档有误]",
  "DOCKER_GUIDE.md": "[文档有误]",

  // ⚠️ 中评分 → [规划中] 或 [部分实现]
  "FEATURE_MODULES.md": "[规划中]",
  "AGENT_COLLAB_FRAMEWORK.md": "[部分实现]",
  "PROJECT_INTRODUCTION_v3.0_DETAILED.md": "[部分实现]",
  "api/README.md": "[规划中]",
  "IMPLEMENTATION_PLAN.md": "[规划中]",
  "AGENT_SKILL_SPEC.md": "[规划中]",
  "API_CONFIG_MODULE.md": "[部分实现]",
  "CONVERSATION_BOX_GUIDE.md": "[部分实现]",
  "CONFIGURATION_FILES.md": "[部分实现]",
  "DIRECTORY_STRUCTURE.md": "[部分实现]",
  "ENVIRONMENT_VARIABLES.md": "[部分实现]",
  "FEASIBILITY_ANALYSIS.md": "[规划中]",
  "FEATURE_UPGRADES.md": "[规划中]",
  "INTEGRATION_GUIDE.md": "[规划中]",
  "INTERNSHIP_SUMMARY.md": "[参考]",
  "MULTI_AGENT_COLLABORATION.md": "[部分实现]",
  "NETWORK_LIMITATION.md": "[规划中]",
  "OPENCLAW_INTEGRATION.md": "[部分实现]",
  "OPEN_SOURCE_GUIDE.md": "[规划中]",
  "PACKAGE_README.md": "[部分实现]",
  "PROJECT_INTRODUCTION.md": "[部分实现]",
  "PROJECT_INTRODUCTION_v3.0.md": "[部分实现]",
  "SELF_CHECK_GUIDE.md": "[已实现]",
  "SMART_CONTENT_PUBLISH_DESIGN.md": "[规划中]",
  "TASK_AUTO_EXECUTE_GUIDE.md": "[部分实现]",
  "TASK_ROUTING_DESIGN.md": "[部分实现]",
  "UI设计方案.md": "[部分实现]",
  "WEEKLY_REPORT.md": "[参考]",
  "api/AI_API_DOCUMENTATION.md": "[部分实现]",
  "api/crawler.md": "[部分实现]",
  "developer/AGENTS.md": "[部分实现]",
  "development/LAYOUT_IMPROVEMENT.md": "[部分实现]",
  "development/guide.md": "[部分实现]",
  "overview/README.md": "[部分实现]",
  "overview/architecture.md": "[部分实现]",
  "overview/modules.md": "[部分实现]",
  "performance-optimization.md": "[规划中]",

  // ✅ 高评分 → [已实现]
  "API_RESPONSE_GUIDE.md": "[已实现]",
  "LOGIC_CHECK_REPORT.md": "[已实现]",
  "PROGRESS_AND_ERROR_FEATURE.md": "[已实现]",
  "SELF_CHECK_AND_FIX_PROCESS.md": "[已实现]",
  "cleanup-plan.md": "[已实现]",
  "cleanup-result.md": "[已实现]",
  "fixes/fix-log.md": "[已实现]",
  "fixes/fix-plan.md": "[已实现]",
};

function addTagToFile(filePath, tag) {
  const fullPath = path.join(projectRoot, filePath);
  
  // 检查文件是否存在（.to-delete 中的文件已移动，跳过）
  if (!fs.existsSync(fullPath)) {
    console.log(`  ⚠️  跳过（文件不存在，可能已移动）: ${filePath}`);
    return false;
  }
  
  let content = fs.readFileSync(fullPath, 'utf8');
  
  // 检查是否已有标签（以 [ 开头的行）
  const firstLine = content.split('\n')[0] || '';
  if (firstLine.match(/^\[.*\]\s*$/)) {
    console.log(`  ⚠️  跳过（已有标签: ${firstPath}）: ${filePath}`);
    return false;
  }
  
  // 在文件顶部添加标签
  const tagged = `${tag}\n\n${content}`;
  fs.writeFileSync(fullPath, tagged, 'utf8');
  console.log(`  ✅ ${tag} ${filePath}`);
  return true;
}

console.log('📝 开始给文档打标签...\n');

let successCount = 0;
let skipCount = 0;
let errorCount = 0;

for (const [filePath, tag] of Object.entries(tagMap)) {
  try {
    const result = addTagToFile(`docs/${filePath}`, tag);
    if (result) {
      successCount++;
    } else {
      skipCount++;
    }
  } catch (err) {
    console.error(`  ❌ 错误: ${filePath}`, err.message);
    errorCount++;
  }
}

console.log(`\n📊 完成！成功: ${successCount}，跳过: ${skipCount}，错误: ${errorCount}`);
