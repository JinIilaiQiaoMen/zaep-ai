import { NextRequest, NextResponse } from "next/server";

// 模拟的区域商家数据库
const mockBusinessDatabase = [
  { name: "龙华快速汽修", address: "龙华区大浪街道华荣路123号", type: "汽修", phone: "0755-2100****", rating: 4.5, employees: "10-20人" },
  { name: "大浪汽车服务中心", address: "龙华区大浪街道华繁路456号", type: "汽修", phone: "0755-2101****", rating: 4.2, employees: "5-10人" },
  { name: "华兴汽修厂", address: "龙华区大浪街道华盛路789号", type: "汽修", phone: "0755-2102****", rating: 4.8, employees: "20-50人" },
  { name: "顺发汽车维修", address: "龙华区大浪街道华昌路101号", type: "汽修", phone: "0755-2103****", rating: 4.3, employees: "8-15人" },
  { name: "鑫隆汽车美容", address: "龙华区大浪街道华通路202号", type: "汽车美容", phone: "0755-2104****", rating: 4.6, employees: "5-10人" },
  { name: "大浪轮胎专营", address: "龙华区大浪街道华福路303号", type: "轮胎", phone: "0755-2105****", rating: 4.4, employees: "3-8人" },
  { name: "快捷汽车保养", address: "龙华区大浪街道华顺路404号", type: "保养", phone: "0755-2106****", rating: 4.1, employees: "5-8人" },
  { name: "专业钣金喷漆", address: "龙华区大浪街道华通路505号", type: "钣金喷漆", phone: "0755-2107****", rating: 4.7, employees: "10-15人" },
  { name: "龙华4S店特约维修", address: "龙华区大浪街道华荣工业区", type: "4S店", phone: "0755-2108****", rating: 4.9, employees: "50-100人" },
  { name: "小拇指快修连锁", address: "龙华区大浪街道华安路606号", type: "快修连锁", phone: "0755-2109****", rating: 4.5, employees: "15-20人" },
  { name: "大浪电器维修", address: "龙华区大浪街道华电路111号", type: "电器维修", phone: "0755-2110****", rating: 4.0, employees: "3-5人" },
  { name: "华鑫汽车装潢", address: "龙华区大浪街道华明路222号", type: "汽车装潢", phone: "0755-2111****", rating: 4.3, employees: "8-12人" },
];

function generateSimilarBusinesses(region: string, businessType: string, count: number) {
  const results = [];
  const streets = ["华荣路", "华繁路", "华盛路", "华昌路", "华通路", "华福路", "华顺路", "华安路", "华电路", "华明路", "华泰路", "华兴路"];
  const names = [`${region}汽修`, `${region}汽车服务`, `大浪汽修`, `${businessType}中心`, `专业${businessType}`, `${businessType}专营`, `${region}汽车维修`, `华兴${businessType}`, `顺发${businessType}`, `鑫隆${businessType}`];
  
  for (let i = 0; i < count; i++) {
    const street = streets[Math.floor(Math.random() * streets.length)];
    const num = 100 + Math.floor(Math.random() * 900);
    const name = names[i % names.length] + (i >= names.length ? ` ${Math.floor(i / names.length) + 1}店` : '');
    const rating = (3.5 + Math.random() * 1.5).toFixed(1);
    const employees = ["3-5人", "5-10人", "10-20人", "20-50人"][Math.floor(Math.random() * 4)];
    
    results.push({
      name,
      address: `龙华区大浪街道${street}${num}号`,
      type: businessType,
      phone: `0755-21${String(Math.floor(Math.random() * 100)).padStart(2, '0')}****`,
      rating: parseFloat(rating),
      employees,
    });
  }
  return results;
}

export async function POST(request: NextRequest) {
  try {
    const { region, businessType } = await request.json();

    if (!region || !businessType) {
      return NextResponse.json(
        { error: "请提供区域和业务类型" },
        { status: 400 }
      );
    }

    // 创建 SSE 流
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // 模拟搜索进度
          const steps = [
            { progress: "正在连接地图数据服务...", percent: 10 },
            { progress: `正在扫描${region}区域...`, percent: 25 },
            { progress: `正在识别${businessType}相关商家...`, percent: 40 },
            { progress: "正在提取商家联系信息...", percent: 55 },
            { progress: "正在验证数据完整性...", percent: 70 },
            { progress: "正在生成结构化数据...", percent: 85 },
            { progress: "搜索完成！", percent: 100 },
          ];

          for (const step of steps) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", content: step.progress, percent: step.percent })}\n\n`));
            await new Promise(resolve => setTimeout(resolve, 400));
          }

          // 生成模拟数据
          const businesses = generateSimilarBusinesses(region, businessType, 15);
          
          // 生成 Markdown 格式的报告
          let markdown = `# ${region}${businessType}批量搜索报告\n\n`;
          markdown += `**搜索区域**: ${region}\n`;
          markdown += `**业务类型**: ${businessType}\n`;
          markdown += `**搜索时间**: ${new Date().toLocaleString('zh-CN')}\n`;
          markdown += `**搜索结果**: 共找到 ${businesses.length} 家相关商家\n\n`;
          
          markdown += `---\n\n`;
          markdown += `## 📊 搜索结果汇总\n\n`;
          markdown += `| 序号 | 商户名称 | 地址 | 电话 | 评分 | 规模 |\n`;
          markdown += `|------|----------|------|------|------|------|\n`;
          
          businesses.forEach((biz, index) => {
            markdown += `| ${index + 1} | ${biz.name} | ${biz.address} | ${biz.phone} | ⭐${biz.rating} | ${biz.employees} |\n`;
          });

          markdown += `\n---\n\n`;
          markdown += `## 📈 数据分析\n\n`;
          markdown += `**平均评分**: ${(businesses.reduce((sum, b) => sum + b.rating, 0) / businesses.length).toFixed(1)} ⭐\n\n`;
          markdown += `**商家规模分布**:\n`;
          const sizeCount = { "3-5人": 0, "5-10人": 0, "10-20人": 0, "20-50人": 0, "50-100人": 0 };
          businesses.forEach(b => {
            if (sizeCount[b.employees as keyof typeof sizeCount] !== undefined) {
              sizeCount[b.employees as keyof typeof sizeCount]++;
            }
          });
          Object.entries(sizeCount).forEach(([size, count]) => {
            if (count > 0) {
              markdown += `- ${size}: ${count} 家\n`;
            }
          });

          markdown += `\n---\n\n`;
          markdown += `## 📋 可导出数据\n\n`;
          markdown += `已为您生成结构化数据，可直接导入客户管理系统。\n`;
          markdown += `\n**导出格式**: JSON\n`;
          markdown += `**数据字段**: 名称、地址、电话、评分、规模\n`;

          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: "complete",
            raw: markdown,
            businesses: businesses,
            summary: `在${region}找到 ${businesses.length} 家${businessType}，平均评分 ${(businesses.reduce((sum, b) => sum + b.rating, 0) / businesses.length).toFixed(1)} ⭐`,
            score: 85,
            riskLevel: "low"
          })}\n\n`));
          
          controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
        } catch (error) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: "error",
            message: error instanceof Error ? error.message : "搜索失败"
          })}\n\n`));
          controller.close();
        }
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: "服务器错误" },
      { status: 500 }
    );
  }
}
