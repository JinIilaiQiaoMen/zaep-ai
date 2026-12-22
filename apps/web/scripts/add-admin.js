const fs = require('fs');
const path = require('path');
const { hashPassword } = require('../src/lib/crypto');

const DATA_DIR = path.join(process.cwd(), 'data');
const USERS_FILE_PATH = path.join(DATA_DIR, 'users.json');

async function addAdmin() {
  const adminPassword = 'zaep-admin-2024-dev';
  const hashed = await hashPassword(adminPassword);
  
  const adminUser = {
    id: 'user_default_admin',
    email: 'admin@zaep.com',
    password: hashed,
    name: '系统管理员',
    role: 'super_admin',
    permissions: ['*'],
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  
  let usersData = { users: [] };
  if (fs.existsSync(USERS_FILE_PATH)) {
    const data = fs.readFileSync(USERS_FILE_PATH, 'utf-8');
    usersData = JSON.parse(data);
  }
  
  const existingAdmin = usersData.users.find(u => u.email === 'admin@zaep.com');
  if (existingAdmin) {
    console.log('管理员账号已存在，更新密码...');
    existingAdmin.password = hashed;
    existingAdmin.updatedAt = new Date().toISOString();
  } else {
    usersData.users.push(adminUser);
    console.log('管理员账号已添加');
  }
  
  fs.writeFileSync(USERS_FILE_PATH, JSON.stringify(usersData, null, 2), 'utf-8');
  console.log('操作完成！');
}

addAdmin().catch(console.error);