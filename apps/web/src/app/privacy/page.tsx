import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "隐私政策",
  description: "智元企业AI中台隐私政策 - 了解我们如何收集、使用和保护您的个人信息",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-16">
        <h1 className="text-3xl font-bold mb-2">隐私政策</h1>
        <p className="text-sm text-muted-foreground mb-8">最后更新日期：2026年6月25日</p>

        <div className="prose prose-sm max-w-none space-y-6 text-foreground">
          <section>
            <h2 className="text-xl font-semibold mb-3">1. 信息收集</h2>
            <p className="text-muted-foreground">我们收集以下类型的信息以提供和改进服务：</p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li><strong>账户信息：</strong>注册时提供的姓名、邮箱地址、组织名称</li>
              <li><strong>使用数据：</strong>登录时间、功能使用记录、对话历史（用于改进AI服务质量）</li>
              <li><strong>文档数据：</strong>您上传到知识库的文档内容（仅用于知识检索和AI对话）</li>
              <li><strong>技术数据：</strong>IP地址、浏览器类型、设备信息、操作系统（用于安全防护和限流）</li>
              <li><strong>遥测数据：</strong>匿名的功能使用统计和性能指标（用于服务优化，不含用户输入内容）</li>
              <li><strong>支付信息：</strong>交易记录（支付卡信息由第三方支付平台处理，我们不存储）</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">2. 法律依据</h2>
            <p className="text-muted-foreground">
              我们基于以下法律依据处理您的个人信息：
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li><strong>合同履行：</strong>为提供您所请求的服务所必需的数据处理</li>
              <li><strong>合法利益：</strong>服务优化、安全防护、欺诈检测（已进行利益平衡评估）</li>
              <li><strong>法律义务：</strong>遵守税务、审计等法律法规要求</li>
              <li><strong>您的同意：</strong>分析Cookie、营销推荐、数据跨境传输（您可随时撤回）</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">3. 信息使用</h2>
            <p className="text-muted-foreground">我们使用收集的信息用于：</p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>提供、维护和改进我们的服务</li>
              <li>处理交易和发送相关信息</li>
              <li>发送技术通知、更新和安全警报</li>
              <li>响应您的评论、问题和客服请求</li>
              <li>监控和分析趋势、使用情况和活动</li>
              <li>检测、调查和防止欺诈交易和其他非法活动</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">4. 数据安全</h2>
            <p className="text-muted-foreground">
              我们采用行业标准的安全措施保护您的数据，包括：
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>AES-256-GCM加密存储敏感数据</li>
              <li>TLS 1.3加密传输所有数据</li>
              <li>PBKDF2密码哈希存储</li>
              <li>多租户数据隔离</li>
              <li>基于RBAC的访问控制</li>
              <li>定期安全审计和漏洞扫描</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">5. 数据保留</h2>
            <p className="text-muted-foreground">
              我们在实现收集目的所需的期限内保留您的个人信息。审计日志默认保留90天，
              交易记录保留5年（法律要求），其他数据在账户删除后30天内清除。
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">6. 数据跨境传输</h2>
            <p className="text-muted-foreground">
              部分服务涉及数据跨境传输。当我们将您的数据传输到中国境外时，会采取以下保护措施：
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>与境外AI模型提供商（如OpenAI、Anthropic、Google）签订标准合同条款（SCC）</li>
              <li>跨境传输前对数据进行加密处理</li>
              <li>仅传输提供服务所必需的最小数据集合</li>
              <li>对于达到申报门槛的数据出境，依法完成安全评估</li>
            </ul>
            <p className="text-muted-foreground mt-2">
              您可以通过 privacy@zaep.com 索取我们与第三方签署的数据处理协议副本。
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">7. 您的权利</h2>
            <p className="text-muted-foreground">根据适用法律，您享有以下权利：</p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li><strong>访问权：</strong>获取我们持有的关于您的个人信息副本</li>
              <li><strong>更正权：</strong>更新不准确或不完整的信息</li>
              <li><strong>删除权（被遗忘权）：</strong>请求彻底删除您的账户及关联数据</li>
              <li><strong>限制处理权：</strong>在特定情况下限制我们对您数据的处理</li>
              <li><strong>数据可携带权：</strong>以结构化格式导出您的个人数据</li>
              <li><strong>反对权：</strong>反对基于合法利益的数据处理</li>
              <li><strong>撤回同意：</strong>随时撤回此前给予的同意（不影响撤回前已进行的处理）</li>
            </ul>
            <p className="text-muted-foreground mt-2">
              行使上述权利请联系 dpo@zaep.com，我们将在30个工作日内响应。
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">8. Cookie政策</h2>
            <p className="text-muted-foreground">
              我们使用Cookie和类似技术来提供、保护和改进我们的服务。
              首次访问时，您将看到Cookie同意弹窗，可以选择接受或拒绝非必要Cookie。
              必要的Cookie用于身份验证和安全性，分析Cookie用于了解服务使用情况，营销Cookie用于个性化推荐。
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">9. 自动化决策与AI</h2>
            <p className="text-muted-foreground">
              我们的AI引擎可能基于您提供的信息生成建议、路由任务或自动执行工作流。
              这些自动化决策不会对您产生法律效力或类似重大影响。
              您始终有权拒绝或修改AI生成的建议，并要求人工复核。
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">10. 数据泄露通知</h2>
            <p className="text-muted-foreground">
              如果发生可能影响您个人信息安全的数据泄露事件，我们将在发现后72小时内通知监管机构，
              并在可行的情况下尽快通知受影响的个人。通知将包含泄露的性质、可能后果及已采取的措施。
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">11. 未成年人保护</h2>
            <p className="text-muted-foreground">
              我们的服务不面向未满14周岁的未成年人。如果我们发现无意中收集了未成年人的个人信息，
              将立即删除相关数据。如果您是未成年人的监护人，发现未成年人向我们提供了个人信息，
              请联系 privacy@zaep.com 要求我们删除。
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">12. 第三方服务</h2>
            <p className="text-muted-foreground">
              我们可能使用第三方服务（如AI模型提供商、支付处理商、分析服务），
              这些服务有各自的隐私政策。我们仅共享提供服务所必需的信息。
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">13. 投诉渠道</h2>
            <p className="text-muted-foreground">
              如果您认为我们对您个人信息的处理违反了适用法律，您有权向监管机构投诉：
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>中国境内：向当地网信部门或公安机关投诉</li>
              <li>欧盟境内：向您所在成员国的数据保护监管机构投诉</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">14. 数据保护官（DPO）</h2>
            <p className="text-muted-foreground">
              我们已任命数据保护官负责监督隐私合规事务：
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>邮箱：dpo@zaep.com</li>
              <li>职责：处理数据主体请求、监督隐私政策执行、与监管机构沟通</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">15. 联系我们</h2>
            <p className="text-muted-foreground">
              如有关于本隐私政策的任何问题，请联系：
            </p>
            <ul className="list-disc pl-6 text-muted-foreground space-y-1">
              <li>隐私事务：privacy@zaep.com</li>
              <li>数据保护官：dpo@zaep.com</li>
              <li>主体：智元科技（ZAEP）</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
