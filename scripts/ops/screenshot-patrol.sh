#!/bin/bash
# 全量页面巡检截图脚本
SDIR="C:/Users/rcg16/Downloads/project_20260427_023528/projects/deliverables/screenshots"
BASE="http://localhost:5002"

declare -A PAGES=(
  ["03-agents"]="/agents"
  ["04-agents-hive"]="/agents/hive"
  ["05-agents-status"]="/agents/status"
  ["06-trade-global-dashboard"]="/trade/global-dashboard"
  ["07-trade-customers"]="/trade/customers"
  ["08-trade-orders"]="/trade/orders"
  ["09-trade-products"]="/trade/products"
  ["10-trade-analytics"]="/trade/analytics"
  ["11-ai-chat"]="/ai/chat"
  ["12-ai-knowledge"]="/ai/knowledge"
  ["13-ai-models"]="/ai/models"
  ["14-enterprise-employees"]="/enterprise/employees"
  ["15-enterprise-departments"]="/enterprise/departments"
  ["16-marketing-content"]="/marketing/content"
  ["17-marketing-email"]="/marketing/email"
  ["18-data-collector"]="/data/collector"
  ["19-settings"]="/settings"
  ["20-api-management"]="/settings/api"
)

RESULTS=()

for name in "${!PAGES[@]}"; do
  path="${PAGES[$name]}"
  url="${BASE}${path}"
  echo "=== $name: $url ==="
  
  agent-browser open "$url"
  STATUS=$?
  sleep 2
  
  CURRENT_URL=$(agent-browser get url 2>/dev/null)
  agent-browser screenshot "$SDIR/${name}.png" --full
  
  echo "URL: $CURRENT_URL | EXIT: $STATUS"
  RESULTS+=("$name|$url|$CURRENT_URL|$STATUS")
done

echo ""
echo "=== 巡检完成 ==="
for r in "${RESULTS[@]}"; do
  echo "$r"
done
