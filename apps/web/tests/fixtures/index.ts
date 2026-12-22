import users from './users.json';
import agents from './agents.json';
import conversations from './conversations.json';
import tasks from './tasks.json';
import knowledgeBases from './knowledge-bases.json';

export const fixtures = {
  users,
  agents,
  conversations,
  tasks,
  knowledgeBases
};

export type FixtureData = typeof fixtures;

export const getFixture = <K extends keyof FixtureData>(key: K): FixtureData[K] => {
  return fixtures[key];
};

export const getRandomFixture = <K extends keyof FixtureData>(key: K): FixtureData[K][number] => {
  const items = fixtures[key];
  const index = Math.floor(Math.random() * items.length);
  return items[index];
};

export const getFixtureById = async (collection: string, id: string) => {
  const data = fixtures[collection as keyof FixtureData];
  if (!Array.isArray(data)) return null;
  return (data as Array<{ id: string }>).find(item => item.id === id) || null;
};

export default fixtures;
