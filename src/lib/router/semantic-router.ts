/**
 * 语义路由器
 * 
 * 基于语义相似度的路由策略
 * 使用简单的词频向量作为嵌入，无需外部嵌入服务
 */

import type { AgentSkill, AgentRecommendation, EmbeddingVector, CachedEmbedding } from './types';
import { getCachedAgents } from './parser';

// 缓存嵌入向量
const embeddingCache: Map<string, CachedEmbedding> = new Map();

/**
 * 简单的文本分词
 */
function tokenize(text: string): string[] {
  // 移除标点符号，转小写
  const cleaned = text.toLowerCase().replace(/[^\u4e00-\u9fa5a-z0-9\s]/g, ' ');
  
  // 分词 (简单空格分词 + 中文单字分词)
  const tokens: string[] = [];
  const words = cleaned.split(/\s+/);
  
  for (const word of words) {
    if (word.length === 0) continue;
    
    // 如果是英文单词
    if (/^[a-z0-9]+$/.test(word)) {
      tokens.push(word);
    } else {
      // 中文：按字符分词 (简单处理)
      for (const char of word) {
        tokens.push(char);
      }
    }
  }
  
  return tokens;
}

/**
 * 构建 TF-IDF 向量
 */
function buildTfIdfVector(text: string, idfMap: Map<string, number>): EmbeddingVector {
  const tokens = tokenize(text);
  const tf = new Map<string, number>();
  
  // 计算词频
  for (const token of tokens) {
    tf.set(token, (tf.get(token) || 0) + 1);
  }
  
  // 构建 TF-IDF 向量
  const vector: EmbeddingVector = [];
  const vocabSize = idfMap.size;
  let index = 0;
  
  for (const [term, idf] of idfMap) {
    const tfValue = tf.get(term) || 0;
    const tfidf = (tfValue / tokens.length) * idf;
    vector.push(tfidf);
    index++;
  }
  
  return vector;
}

/**
 * 计算余弦相似度
 */
function cosineSimilarity(vec1: EmbeddingVector, vec2: EmbeddingVector): number {
  if (vec1.length !== vec2.length) {
    return 0;
  }
  
  let dotProduct = 0;
  let norm1 = 0;
  let norm2 = 0;
  
  for (let i = 0; i < vec1.length; i++) {
    dotProduct += vec1[i] * vec2[i];
    norm1 += vec1[i] * vec1[i];
    norm2 += vec2[i] * vec2[i];
  }
  
  if (norm1 === 0 || norm2 === 0) {
    return 0;
  }
  
  return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
}

/**
 * 构建词汇表和 IDF 映射
 */
function buildVocabulary(texts: string[]): Map<string, number> {
  const documentFrequency = new Map<string, number>();
  const vocab = new Set<string>();
  
  // 统计文档频率
  for (const text of texts) {
    const tokens = new Set(tokenize(text));
    for (const token of tokens) {
      documentFrequency.set(token, (documentFrequency.get(token) || 0) + 1);
      vocab.add(token);
    }
  }
  
  // 计算 IDF
  const idfMap = new Map<string, number>();
  const totalDocs = texts.length;
  
  for (const term of vocab) {
    const df = documentFrequency.get(term) || 1;
    const idf = Math.log(totalDocs / df) + 1;
    idfMap.set(term, idf);
  }
  
  return idfMap;
}

/**
 * 为智能体构建嵌入向量
 */
function embedAgent(agent: AgentSkill, idfMap: Map<string, number>): EmbeddingVector {
  // 合并智能体的所有文本信息
  const text = [
    agent.name,
    agent.role,
    agent.description,
    ...agent.capabilities,
    ...agent.keywords,
  ].join(' ');
  
  return buildTfIdfVector(text, idfMap);
}

/**
 * 为输入构建嵌入向量
 */
function embedInput(input: string, idfMap: Map<string, number>): EmbeddingVector {
  return buildTfIdfVector(input, idfMap);
}

/**
 * 预计算智能体嵌入
 */
let globalIdfMap: Map<string, number> | null = null;

function ensureEmbeddingsReady(): Map<string, number> {
  if (globalIdfMap) {
    return globalIdfMap;
  }
  
  const agents = getCachedAgents();
  const texts: string[] = [];
  
  // 收集所有智能体的文本
  for (const agent of agents.values()) {
    texts.push(
      agent.name,
      agent.role,
      agent.description,
      ...agent.capabilities,
      ...agent.keywords,
    );
  }
  
  // 构建词汇表
  globalIdfMap = buildVocabulary(texts);
  
  // 为每个智能体计算嵌入
  for (const [name, agent] of agents) {
    const embedding = embedAgent(agent, globalIdfMap);
    embeddingCache.set(name, {
      agent: name,
      embedding,
      lastUpdated: new Date().toISOString(),
    });
  }
  
  return globalIdfMap;
}

/**
 * 语义路由结果
 */
export interface SemanticRouteResult {
  recommendations: AgentRecommendation[];
  inputEmbedding: EmbeddingVector;
}

/**
 * 执行语义路由
 */
export function semanticRoute(input: string): SemanticRouteResult {
  const idfMap = ensureEmbeddingsReady();
  const agents = getCachedAgents();
  
  // 计算输入的嵌入
  const inputEmbedding = embedInput(input, idfMap);
  
  // 计算与每个智能体的相似度
  const recommendations: AgentRecommendation[] = [];
  
  for (const [name, agent] of agents) {
    const cached = embeddingCache.get(name);
    if (!cached) continue;
    
    const similarity = cosineSimilarity(inputEmbedding, cached.embedding);
    
    if (similarity > 0) {
      recommendations.push({
        agent: name,
        confidence: similarity,
        matchSource: 'semantic',
        similarityScore: similarity,
        loadFactor: (agent.currentLoad || 0) / (agent.maxCapacity || 5),
      });
    }
  }
  
  // 按相似度降序排序
  recommendations.sort((a, b) => b.confidence - a.confidence);
  
  return {
    recommendations,
    inputEmbedding,
  };
}

/**
 * 获取最相似的智能体
 */
export function getMostSimilar(input: string, threshold = 0.6): AgentRecommendation | null {
  const result = semanticRoute(input);
  
  if (result.recommendations.length === 0) {
    return null;
  }
  
  const top = result.recommendations[0];
  if (top.confidence >= threshold) {
    return top;
  }
  
  return null;
}

/**
 * 批量语义路由
 */
export function batchSemanticRoute(inputs: string[]): Map<string, SemanticRouteResult> {
  const results = new Map<string, SemanticRouteResult>();
  
  for (const input of inputs) {
    results.set(input, semanticRoute(input));
  }
  
  return results;
}

/**
 * 刷新嵌入缓存
 */
export function refreshEmbeddings(): void {
  globalIdfMap = null;
  embeddingCache.clear();
  ensureEmbeddingsReady();
}

/**
 * 获取缓存的嵌入
 */
export function getCachedEmbedding(agentName: string): CachedEmbedding | undefined {
  return embeddingCache.get(agentName);
}

/**
 * 计算两个文本的相似度
 */
export function calculateTextSimilarity(text1: string, text2: string): number {
  const texts = [text1, text2];
  const idfMap = buildVocabulary(texts);
  
  const vec1 = buildTfIdfVector(text1, idfMap);
  const vec2 = buildTfIdfVector(text2, idfMap);
  
  return cosineSimilarity(vec1, vec2);
}
