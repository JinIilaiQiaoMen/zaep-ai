import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "服务条款",
  description: "智元企业AI中台服务条款 - 使用我们的服务前请仔细阅读",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-16">
        <h1 className="text-3xl font-bold mb-2">服务条款</h1>
        <p className="text-sm text-muted-foreground mb-8">最后更新日期：2026年4月29日</p>

        <div className="prose prose-sm max-w-none space-y-6 text-foreground">
          <section>
            <h2 className="text-xl font-semibold mb-3">1. 服务概述</h2>
            <p className="text-muted-foreground">
              智元企业AI中台（以下简称"本服务"）由智元科技提供，是企业级AI智能化管理平台。
              使用本服务即表示您同意遵守本服务条款。
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">2. 账户注册</h2>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>您必须提供真实、准确的信息进行注册</li>
              <li>您有责任保护账户安全，不得将账户借给他人使用</li>
              <li>如发现未经授权使用，应立即通知我们</li>
              <li>每个组织可注册一个账户，根据套餐级别享有不同权限</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">3. 服务内容</h2>
            <p className="text-muted-foreground">本服务提供以下功能模块：</p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>智能体引擎：多模型AI对话、工具调用、协作编排</li>
              <li>企业知识库：文档管理、向量化检索、权限控制</li>
              <li>工作流自动化：可视化编排、定时任务、条件分支</li>
              <li>多平台集成：第三方平台对接、RPA自动化</li>
              <li>监控与告警：系统监控、性能分析、告警通知</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">4. 付费服务</h2>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>付费套餐按月计费，在订阅周期开始时收取费用</li>
              <li>升级套餐后，差价按剩余天数比例计算</li>
              <li>降级套餐将在当前订阅周期结束后生效</li>
              <li>订阅后7天内可申请全额退款，超过7天不予退款</li>
              <li>逾期未付款将暂停服务，保留数据30天</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">5. 使用限制</h2>
            <p className="text-muted-foreground">您不得使用本服务：</p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>违反任何法律法规</li>
              <li>侵犯他人的知识产权或其他权利</li>
              <li>传播恶意软件或其他有害内容</li>
              <li>干扰或破坏服务的正常运行</li>
              <li>未经授权访问他人数据</li>
              <li>超过套餐限额使用服务</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">6. 知识产权</h2>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>本服务的软件、界面和文档归智元科技所有</li>
              <li>您上传的内容和创建的智能体配置归您所有</li>
              <li>AI生成的内容的使用权归您所有</li>
              <li>您授予我们使用上传内容提供服务的有限许可</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">7. 数据保护</h2>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>我们采用行业标准的加密和安全措施保护您的数据</li>
              <li>多租户架构确保组织间数据隔离</li>
              <li>我们不会将您的数据出售给第三方</li>
              <li>详细的数据处理方式请参阅《隐私政策》</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">8. 服务可用性</h2>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>我们努力保持99.5%以上的服务可用性</li>
              <li>计划维护将提前24小时通知</li>
              <li>因不可抗力导致的服务中断不承担责任</li>
              <li>企业版用户享有SLA保障</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">9. 免责声明</h2>
            <p className="text-muted-foreground">
              AI生成的内容可能存在不准确之处，我们不对其准确性、完整性或适用性作出保证。
              您应自行验证AI输出的内容，不应完全依赖AI生成的内容做出重要决策。
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">10. 条款修改</h2>
            <p className="text-muted-foreground">
              我们保留随时修改本服务条款的权利。重大变更将提前30天通知。
              继续使用服务即表示您接受修改后的条款。
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">11. 联系方式</h2>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>客服邮箱：support@zaep.com</li>
              <li>法务邮箱：legal@zaep.com</li>
              <li>客服热线：400-888-0000</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
