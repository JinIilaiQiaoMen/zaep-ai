import type { Metadata } from "next";
import IntroExperience from "./_components/IntroExperience";
import "./intro.css";

export const metadata: Metadata = {
  title: "产品介绍 | 智元企业AI中台",
  description:
    "智元企业 AI 中台（ZAEP）把知识库、AI 智能体、可视化工作流与业务系统连在一起：七大模块交互预览、技术架构、70+ REST 接口与双授权说明。",
  alternates: {
    canonical: "/intro",
  },
  openGraph: {
    title: "智元企业AI中台 · 产品介绍",
    description: "七大模块交互预览、技术架构与接口清单：把企业知识、智能体与流程装进同一个中台。",
    url: "/intro",
    type: "website",
  },
};

export default function IntroPage() {
  return <IntroExperience />;
}
