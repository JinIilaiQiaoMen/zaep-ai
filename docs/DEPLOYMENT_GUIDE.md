# ZAEP Docker/Kubernetes 部署方案

## 一、Docker 部署

### 1.1 项目结构

```
deployments/
├── docker/
│   ├── docker-compose.yml           # 开发环境编排
│   ├── docker-compose.prod.yml      # 生产环境编排
│   ├── Dockerfile.web               # 前端镜像
│   ├── Dockerfile.gateway           # API网关镜像
│   ├── Dockerfile.service           # 微服务镜像
│   ├── nginx/
│   │   └── nginx.conf               # Nginx配置
│   └── .env                         # 环境变量
│
├── k8s/
│   ├── namespace.yaml               # 命名空间
│   ├── configmap.yaml               # 配置
│   ├── secrets.yaml                 # 密钥
│   ├── mysql.yaml                   # MySQL部署
│   ├── redis.yaml                   # Redis部署
│   ├── rabbitmq.yaml                # RabbitMQ部署
│   ├── gateway.yaml                 # API网关部署
│   ├── user-service.yaml            # 用户服务部署
│   ├── order-service.yaml           # 订单服务部署
│   └── ingress.yaml                 # 入口配置
│
└── scripts/
    ├── build.sh                     # 构建脚本
    ├── deploy.sh                    # 部署脚本
    └── init-db.sql                  # 数据库初始化
```

### 1.2 Dockerfile

#### 前端 Dockerfile

```dockerfile
# deployments/docker/Dockerfile.web

# 构建阶段
FROM node:20-alpine AS builder

WORKDIR /app

# 安装pnpm
RUN npm install -g pnpm

# 复制依赖文件
COPY package.json pnpm-lock.yaml ./

# 安装依赖
RUN pnpm install --frozen-lockfile

# 复制源代码
COPY . .

# 构建
RUN pnpm build

# 生产阶段
FROM nginx:alpine

# 复制构建产物
COPY --from=builder /app/dist /usr/share/nginx/html

# 复制Nginx配置
COPY deployments/docker/nginx/nginx.conf /etc/nginx/nginx.conf

# 暴露端口
EXPOSE 80

# 启动Nginx
CMD ["nginx", "-g", "daemon off;"]
```

#### API网关 Dockerfile

```dockerfile
# deployments/docker/Dockerfile.gateway

# 构建阶段
FROM golang:1.22-alpine AS builder

WORKDIR /app

# 安装依赖
RUN apk add --no-cache git

# 复制go.mod
COPY go.mod go.sum ./
RUN go mod download

# 复制源代码
COPY . .

# 构建
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /gateway ./cmd/gateway

# 生产阶段
FROM alpine:latest

WORKDIR /app

# 安装ca证书
RUN apk --no-cache add ca-certificates tzdata

# 复制二进制文件
COPY --from=builder /gateway /app/gateway
COPY configs/config.yaml /app/configs/

# 设置时区
ENV TZ=Asia/Shanghai

# 暴露端口
EXPOSE 8080

# 启动服务
CMD ["./gateway"]
```

#### 微服务 Dockerfile

```dockerfile
# deployments/docker/Dockerfile.service

# 构建阶段
FROM golang:1.22-alpine AS builder

ARG SERVICE_NAME

WORKDIR /app

# 安装依赖
RUN apk add --no-cache git

# 复制go.mod
COPY go.mod go.sum ./
RUN go mod download

# 复制源代码
COPY . .

# 构建
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /service ./cmd/${SERVICE_NAME}

# 生产阶段
FROM alpine:latest

ARG SERVICE_NAME

WORKDIR /app

# 安装ca证书
RUN apk --no-cache add ca-certificates tzdata

# 复制二进制文件
COPY --from=builder /service /app/service
COPY configs/config.yaml /app/configs/

# 设置时区
ENV TZ=Asia/Shanghai

# 暴露端口
EXPOSE 9000

# 启动服务
CMD ["./service"]
```

### 1.3 Docker Compose

#### 开发环境

```yaml
# deployments/docker/docker-compose.yml
version: '3.8'

services:
  # ==================== 前端 ====================
  web:
    build:
      context: ../..
      dockerfile: deployments/docker/Dockerfile.web
    ports:
      - "80:80"
    depends_on:
      - gateway
    networks:
      - zaep-network

  # ==================== API网关 ====================
  gateway:
    build:
      context: ../..
      dockerfile: deployments/docker/Dockerfile.gateway
    ports:
      - "8080:8080"
    environment:
      - GIN_MODE=debug
      - MYSQL_HOST=mysql
      - MYSQL_PORT=3306
      - MYSQL_USER=root
      - MYSQL_PASSWORD=root123
      - MYSQL_DATABASE=zaep
      - REDIS_HOST=redis
      - REDIS_PORT=6379
    depends_on:
      mysql:
        condition: service_healthy
      redis:
        condition: service_healthy
    networks:
      - zaep-network
    restart: on-failure

  # ==================== 微服务 ====================
  user-service:
    build:
      context: ../..
      dockerfile: deployments/docker/Dockerfile.service
      args:
        SERVICE_NAME: user-service
    ports:
      - "9001:9001"
    environment:
      - MYSQL_HOST=mysql
      - REDIS_HOST=redis
    depends_on:
      - mysql
      - redis
    networks:
      - zaep-network

  order-service:
    build:
      context: ../..
      dockerfile: deployments/docker/Dockerfile.service
      args:
        SERVICE_NAME: order-service
    ports:
      - "9101:9101"
    environment:
      - MYSQL_HOST=mysql
      - REDIS_HOST=redis
      - RABBITMQ_HOST=rabbitmq
    depends_on:
      - mysql
      - redis
      - rabbitmq
    networks:
      - zaep-network

  # ==================== 基础设施 ====================
  mysql:
    image: mysql:8.0
    ports:
      - "3306:3306"
    environment:
      MYSQL_ROOT_PASSWORD: root123
      MYSQL_DATABASE: zaep
      MYSQL_CHARACTER_SET_SERVER: utf8mb4
      MYSQL_COLLATION_SERVER: utf8mb4_unicode_ci
    volumes:
      - mysql-data:/var/lib/mysql
      - ../scripts/init_db.sql:/docker-entrypoint-initdb.d/init.sql
    command: --default-authentication-plugin=mysql_native_password
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - zaep-network

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis-data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - zaep-network

  rabbitmq:
    image: rabbitmq:3-management-alpine
    ports:
      - "5672:5672"
      - "15672:15672"
    environment:
      RABBITMQ_DEFAULT_USER: admin
      RABBITMQ_DEFAULT_PASS: admin123
    volumes:
      - rabbitmq-data:/var/lib/rabbitmq
    networks:
      - zaep-network

  # ==================== 监控 ====================
  prometheus:
    image: prom/prometheus:latest
    ports:
      - "9090:9090"
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml
    networks:
      - zaep-network

  grafana:
    image: grafana/grafana:latest
    ports:
      - "3000:3000"
    environment:
      - GF_SECURITY_ADMIN_PASSWORD=admin123
    volumes:
      - grafana-data:/var/lib/grafana
    networks:
      - zaep-network

networks:
  zaep-network:
    driver: bridge

volumes:
  mysql-data:
  redis-data:
  rabbitmq-data:
  grafana-data:
```

#### 生产环境

```yaml
# deployments/docker/docker-compose.prod.yml
version: '3.8'

services:
  # ==================== 前端 ====================
  web:
    image: registry.cn-hangzhou.aliyuncs.com/zaep/web:${VERSION:-latest}
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./ssl:/etc/nginx/ssl:ro
    depends_on:
      - gateway
    networks:
      - zaep-network
    deploy:
      replicas: 2
      resources:
        limits:
          memory: 512M
    restart: always

  # ==================== API网关 ====================
  gateway:
    image: registry.cn-hangzhou.aliyuncs.com/zaep/gateway:${VERSION:-latest}
    ports:
      - "8080:8080"
    environment:
      - GIN_MODE=release
      - MYSQL_HOST=mysql-master
      - REDIS_HOST=redis-cluster
    configs:
      - source: gateway-config
        target: /app/configs/config.yaml
    depends_on:
      - mysql-master
      - redis-cluster
    networks:
      - zaep-network
    deploy:
      replicas: 3
      resources:
        limits:
          cpus: '1'
          memory: 1G
    restart: always
    healthcheck:
      test: ["CMD", "wget", "-q", "--spider", "http://localhost:8080/health"]
      interval: 30s
      timeout: 10s
      retries: 3

  # ==================== 数据库 (主从) ====================
  mysql-master:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD}
      MYSQL_DATABASE: zaep
    volumes:
      - mysql-master-data:/var/lib/mysql
      - ./mysql/master.cnf:/etc/mysql/conf.d/master.cnf
    networks:
      - zaep-network
    deploy:
      resources:
        limits:
          memory: 4G

  mysql-slave:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD}
      MYSQL_DATABASE: zaep
    volumes:
      - mysql-slave-data:/var/lib/mysql
      - ./mysql/slave.cnf:/etc/mysql/conf.d/slave.cnf
    depends_on:
      - mysql-master
    networks:
      - zaep-network
    deploy:
      replicas: 2
      resources:
        limits:
          memory: 4G

  # ==================== Redis集群 ====================
  redis-cluster:
    image: redis:7-alpine
    command: redis-server --cluster-enabled yes
    volumes:
      - redis-data:/data
    networks:
      - zaep-network
    deploy:
      replicas: 3
      resources:
        limits:
          memory: 2G

configs:
  gateway-config:
    file: ./config/gateway.yaml

networks:
  zaep-network:
    driver: overlay

volumes:
  mysql-master-data:
  mysql-slave-data:
  redis-data:
```

### 1.4 Nginx配置

```nginx
# deployments/docker/nginx/nginx.conf

worker_processes auto;
error_log /var/log/nginx/error.log warn;
pid /var/run/nginx.pid;

events {
    worker_connections 10240;
    use epoll;
    multi_accept on;
}

http {
    include /etc/nginx/mime.types;
    default_type application/octet-stream;

    log_format main '$remote_addr - $remote_user [$time_local] "$request" '
                    '$status $body_bytes_sent "$http_referer" '
                    '"$http_user_agent" "$http_x_forwarded_for"';

    access_log /var/log/nginx/access.log main;

    sendfile on;
    tcp_nopush on;
    tcp_nodelay on;
    keepalive_timeout 65;
    types_hash_max_size 2048;

    # Gzip压缩
    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_types text/plain text/css text/xml application/json application/javascript application/rss+xml application/atom+xml image/svg+xml;

    # 上游服务器
    upstream gateway {
        server gateway:8080;
        keepalive 32;
    }

    # 缓存配置
    proxy_cache_path /var/cache/nginx levels=1:2 keys_zone=api_cache:10m max_size=100m inactive=60m;

    server {
        listen 80;
        server_name _;

        # 安全头
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-XSS-Protection "1; mode=block" always;

        # 前端静态文件
        location / {
            root /usr/share/nginx/html;
            index index.html;
            try_files $uri $uri/ /index.html;

            # 缓存
            expires 1d;
            add_header Cache-Control "public, immutable";
        }

        # API代理
        location /api/ {
            proxy_pass http://gateway/;
            proxy_http_version 1.1;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_set_header Connection "";

            # 超时配置
            proxy_connect_timeout 30s;
            proxy_send_timeout 60s;
            proxy_read_timeout 60s;

            # 缓存(仅GET)
            proxy_cache api_cache;
            proxy_cache_key "$request_method$request_uri";
            proxy_cache_valid 200 10m;
            proxy_cache_methods GET;
        }

        # WebSocket代理
        location /ws/ {
            proxy_pass http://gateway/ws/;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection "upgrade";
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_read_timeout 86400s;
        }

        # 健康检查
        location /health {
            access_log off;
            return 200 "healthy\n";
            add_header Content-Type text/plain;
        }
    }
}
```

---

## 二、Kubernetes 部署

### 2.1 命名空间

```yaml
# deployments/k8s/namespace.yaml
apiVersion: v1
kind: Namespace
metadata:
  name: zaep
  labels:
    name: zaep
    environment: production
```

### 2.2 配置与密钥

```yaml
# deployments/k8s/configmap.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: zaep-config
  namespace: zaep
data:
  MYSQL_HOST: "mysql-service"
  MYSQL_PORT: "3306"
  REDIS_HOST: "redis-service"
  REDIS_PORT: "6379"
  RABBITMQ_HOST: "rabbitmq-service"
  RABBITMQ_PORT: "5672"
  LOG_LEVEL: "info"
  GIN_MODE: "release"

---
# deployments/k8s/secrets.yaml
apiVersion: v1
kind: Secret
metadata:
  name: zaep-secrets
  namespace: zaep
type: Opaque
stringData:
  MYSQL_ROOT_PASSWORD: "your-secure-password"
  MYSQL_USER: "zaep"
  MYSQL_PASSWORD: "your-secure-password"
  REDIS_PASSWORD: "your-redis-password"
  JWT_SECRET: "your-jwt-secret-key"
  RABBITMQ_PASSWORD: "your-rabbitmq-password"
```

### 2.3 MySQL部署

```yaml
# deployments/k8s/mysql.yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: mysql-pvc
  namespace: zaep
spec:
  accessModes:
    - ReadWriteOnce
  storageClassName: standard
  resources:
    requests:
      storage: 50Gi

---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: mysql
  namespace: zaep
spec:
  serviceName: mysql-service
  replicas: 1
  selector:
    matchLabels:
      app: mysql
  template:
    metadata:
      labels:
        app: mysql
    spec:
      containers:
      - name: mysql
        image: mysql:8.0
        ports:
        - containerPort: 3306
        env:
        - name: MYSQL_ROOT_PASSWORD
          valueFrom:
            secretKeyRef:
              name: zaep-secrets
              key: MYSQL_ROOT_PASSWORD
        - name: MYSQL_DATABASE
          value: zaep
        - name: MYSQL_USER
          valueFrom:
            secretKeyRef:
              name: zaep-secrets
              key: MYSQL_USER
        - name: MYSQL_PASSWORD
          valueFrom:
            secretKeyRef:
              name: zaep-secrets
              key: MYSQL_PASSWORD
        volumeMounts:
        - name: mysql-data
          mountPath: /var/lib/mysql
        - name: init-scripts
          mountPath: /docker-entrypoint-initdb.d
        resources:
          requests:
            cpu: "500m"
            memory: "1Gi"
          limits:
            cpu: "2000m"
            memory: "4Gi"
        livenessProbe:
          exec:
            command: ["mysqladmin", "ping", "-h", "localhost"]
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          exec:
            command: ["mysql", "-h", "localhost", "-e", "SELECT 1"]
          initialDelaySeconds: 10
          periodSeconds: 5
      volumes:
      - name: mysql-data
        persistentVolumeClaim:
          claimName: mysql-pvc
      - name: init-scripts
        configMap:
          name: mysql-init-scripts

---
apiVersion: v1
kind: Service
metadata:
  name: mysql-service
  namespace: zaep
spec:
  selector:
    app: mysql
  ports:
  - port: 3306
    targetPort: 3306
  clusterIP: None
```

### 2.4 Redis部署

```yaml
# deployments/k8s/redis.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: redis
  namespace: zaep
spec:
  replicas: 1
  selector:
    matchLabels:
      app: redis
  template:
    metadata:
      labels:
        app: redis
    spec:
      containers:
      - name: redis
        image: redis:7-alpine
        ports:
        - containerPort: 6379
        command:
        - redis-server
        - --appendonly yes
        - --maxmemory 2gb
        - --maxmemory-policy allkeys-lru
        resources:
          requests:
            cpu: "100m"
            memory: "512Mi"
          limits:
            cpu: "500m"
            memory: "2Gi"
        livenessProbe:
          exec:
            command: ["redis-cli", "ping"]
          initialDelaySeconds: 10
          periodSeconds: 5

---
apiVersion: v1
kind: Service
metadata:
  name: redis-service
  namespace: zaep
spec:
  selector:
    app: redis
  ports:
  - port: 6379
    targetPort: 6379
```

### 2.5 API网关部署

```yaml
# deployments/k8s/gateway.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: gateway
  namespace: zaep
spec:
  replicas: 3
  selector:
    matchLabels:
      app: gateway
  template:
    metadata:
      labels:
        app: gateway
        version: v1
    spec:
      containers:
      - name: gateway
        image: registry.cn-hangzhou.aliyuncs.com/zaep/gateway:latest
        imagePullPolicy: Always
        ports:
        - containerPort: 8080
        envFrom:
        - configMapRef:
            name: zaep-config
        env:
        - name: MYSQL_PASSWORD
          valueFrom:
            secretKeyRef:
              name: zaep-secrets
              key: MYSQL_PASSWORD
        - name: JWT_SECRET
          valueFrom:
            secretKeyRef:
              name: zaep-secrets
              key: JWT_SECRET
        resources:
          requests:
            cpu: "200m"
            memory: "256Mi"
          limits:
            cpu: "1000m"
            memory: "1Gi"
        livenessProbe:
          httpGet:
            path: /health
            port: 8080
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 8080
          initialDelaySeconds: 5
          periodSeconds: 5

---
apiVersion: v1
kind: Service
metadata:
  name: gateway-service
  namespace: zaep
spec:
  selector:
    app: gateway
  ports:
  - port: 8080
    targetPort: 8080

---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: gateway-hpa
  namespace: zaep
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: gateway
  minReplicas: 2
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
```

### 2.6 订单服务部署

```yaml
# deployments/k8s/order-service.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: order-service
  namespace: zaep
spec:
  replicas: 3
  selector:
    matchLabels:
      app: order-service
  template:
    metadata:
      labels:
        app: order-service
        version: v1
    spec:
      containers:
      - name: order-service
        image: registry.cn-hangzhou.aliyuncs.com/zaep/order-service:latest
        imagePullPolicy: Always
        ports:
        - containerPort: 9101
        envFrom:
        - configMapRef:
            name: zaep-config
        env:
        - name: MYSQL_PASSWORD
          valueFrom:
            secretKeyRef:
              name: zaep-secrets
              key: MYSQL_PASSWORD
        resources:
          requests:
            cpu: "100m"
            memory: "256Mi"
          limits:
            cpu: "500m"
            memory: "512Mi"
        livenessProbe:
          httpGet:
            path: /health
            port: 9101
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 9101
          initialDelaySeconds: 5
          periodSeconds: 5

---
apiVersion: v1
kind: Service
metadata:
  name: order-service
  namespace: zaep
spec:
  selector:
    app: order-service
  ports:
  - port: 9101
    targetPort: 9101
```

### 2.7 Ingress配置

```yaml
# deployments/k8s/ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: zaep-ingress
  namespace: zaep
  annotations:
    kubernetes.io/ingress.class: nginx
    cert-manager.io/cluster-issuer: letsencrypt-prod
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    nginx.ingress.kubernetes.io/proxy-body-size: "50m"
    nginx.ingress.kubernetes.io/proxy-read-timeout: "60"
    nginx.ingress.kubernetes.io/proxy-send-timeout: "60"
spec:
  tls:
  - hosts:
    - api.zaep.com
    - www.zaep.com
    secretName: zaep-tls
  rules:
  - host: www.zaep.com
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: web-service
            port:
              number: 80
  - host: api.zaep.com
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: gateway-service
            port:
              number: 8080
```

### 2.8 前端部署

```yaml
# deployments/k8s/web.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  namespace: zaep
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
      - name: web
        image: registry.cn-hangzhou.aliyuncs.com/zaep/web:latest
        imagePullPolicy: Always
        ports:
        - containerPort: 80
        resources:
          requests:
            cpu: "50m"
            memory: "64Mi"
          limits:
            cpu: "200m"
            memory: "256Mi"
        livenessProbe:
          httpGet:
            path: /health
            port: 80
          initialDelaySeconds: 10
          periodSeconds: 10

---
apiVersion: v1
kind: Service
metadata:
  name: web-service
  namespace: zaep
spec:
  selector:
    app: web
  ports:
  - port: 80
    targetPort: 80
```

---

## 三、CI/CD 配置

### 3.1 GitLab CI

```yaml
# .gitlab-ci.yml

stages:
  - test
  - build
  - deploy

variables:
  DOCKER_REGISTRY: registry.cn-hangzhou.aliyuncs.com
  IMAGE_PREFIX: zaep
  VERSION: ${CI_COMMIT_SHORT_SHA}

# 测试
test:
  stage: test
  image: golang:1.22
  script:
    - go test -v -race ./...
  only:
    - merge_requests
    - main

# 构建前端
build-web:
  stage: build
  image: docker:latest
  services:
    - docker:dind
  script:
    - docker login -u $REGISTRY_USER -p $REGISTRY_PASSWORD $DOCKER_REGISTRY
    - docker build -t $DOCKER_REGISTRY/$IMAGE_PREFIX/web:$VERSION -f deployments/docker/Dockerfile.web .
    - docker push $DOCKER_REGISTRY/$IMAGE_PREFIX/web:$VERSION
  only:
    - main

# 构建网关
build-gateway:
  stage: build
  image: docker:latest
  services:
    - docker:dind
  script:
    - docker login -u $REGISTRY_USER -p $REGISTRY_PASSWORD $DOCKER_REGISTRY
    - docker build -t $DOCKER_REGISTRY/$IMAGE_PREFIX/gateway:$VERSION -f deployments/docker/Dockerfile.gateway .
    - docker push $DOCKER_REGISTRY/$IMAGE_PREFIX/gateway:$VERSION
  only:
    - main

# 部署到开发环境
deploy-dev:
  stage: deploy
  image: bitnami/kubectl:latest
  script:
    - kubectl set image deployment/web web=$DOCKER_REGISTRY/$IMAGE_PREFIX/web:$VERSION -n zaep-dev
    - kubectl set image deployment/gateway gateway=$DOCKER_REGISTRY/$IMAGE_PREFIX/gateway:$VERSION -n zaep-dev
  environment:
    name: development
  only:
    - develop

# 部署到生产环境
deploy-prod:
  stage: deploy
  image: bitnami/kubectl:latest
  script:
    - kubectl set image deployment/web web=$DOCKER_REGISTRY/$IMAGE_PREFIX/web:$VERSION -n zaep
    - kubectl set image deployment/gateway gateway=$DOCKER_REGISTRY/$IMAGE_PREFIX/gateway:$VERSION -n zaep
  environment:
    name: production
  when: manual
  only:
    - main
```

---

## 四、部署脚本

### 4.1 构建脚本

```bash
#!/bin/bash
# deployments/scripts/build.sh

set -e

VERSION=${VERSION:-$(git rev-parse --short HEAD)}
REGISTRY=${REGISTRY:-registry.cn-hangzhou.aliyuncs.com}
IMAGE_PREFIX=${IMAGE_PREFIX:-zaep}

echo "Building images with version: $VERSION"

# 构建前端
echo "Building web..."
docker build -t $REGISTRY/$IMAGE_PREFIX/web:$VERSION -f deployments/docker/Dockerfile.web .
docker tag $REGISTRY/$IMAGE_PREFIX/web:$VERSION $REGISTRY/$IMAGE_PREFIX/web:latest

# 构建网关
echo "Building gateway..."
docker build -t $REGISTRY/$IMAGE_PREFIX/gateway:$VERSION -f deployments/docker/Dockerfile.gateway .
docker tag $REGISTRY/$IMAGE_PREFIX/gateway:$VERSION $REGISTRY/$IMAGE_PREFIX/gateway:latest

# 构建微服务
SERVICES=("user-service" "order-service" "product-service" "warehouse-service" "purchase-service" "finance-service")
for SERVICE in "${SERVICES[@]}"; do
    echo "Building $SERVICE..."
    docker build -t $REGISTRY/$IMAGE_PREFIX/$SERVICE:$VERSION \
        --build-arg SERVICE_NAME=$SERVICE \
        -f deployments/docker/Dockerfile.service .
    docker tag $REGISTRY/$IMAGE_PREFIX/$SERVICE:$VERSION $REGISTRY/$IMAGE_PREFIX/$SERVICE:latest
done

echo "Build completed!"
```

### 4.2 部署脚本

```bash
#!/bin/bash
# deployments/scripts/deploy.sh

set -e

VERSION=${VERSION:-latest}
REGISTRY=${REGISTRY:-registry.cn-hangzhou.aliyuncs.com}
IMAGE_PREFIX=${IMAGE_PREFIX:-zaep}
NAMESPACE=${NAMESPACE:-zaep}

echo "Deploying to namespace: $NAMESPACE with version: $VERSION"

# 登录Docker Registry
docker login -u $REGISTRY_USER -p $REGISTRY_PASSWORD $REGISTRY

# 推送镜像
docker push $REGISTRY/$IMAGE_PREFIX/web:$VERSION
docker push $REGISTRY/$IMAGE_PREFIX/gateway:$VERSION

SERVICES=("user-service" "order-service" "product-service" "warehouse-service" "purchase-service" "finance-service")
for SERVICE in "${SERVICES[@]}"; do
    docker push $REGISTRY/$IMAGE_PREFIX/$SERVICE:$VERSION
done

# 更新Kubernetes部署
kubectl set image deployment/web web=$REGISTRY/$IMAGE_PREFIX/web:$VERSION -n $NAMESPACE
kubectl set image deployment/gateway gateway=$REGISTRY/$IMAGE_PREFIX/gateway:$VERSION -n $NAMESPACE

for SERVICE in "${SERVICES[@]}"; do
    kubectl set image deployment/$SERVICE $SERVICE=$REGISTRY/$IMAGE_PREFIX/$SERVICE:$VERSION -n $NAMESPACE
done

# 等待部署完成
kubectl rollout status deployment/web -n $NAMESPACE
kubectl rollout status deployment/gateway -n $NAMESPACE

echo "Deploy completed!"
```

---

## 五、运维命令

```bash
# 开发环境启动
docker-compose -f deployments/docker/docker-compose.yml up -d

# 查看日志
docker-compose -f deployments/docker/docker-compose.yml logs -f gateway

# 停止服务
docker-compose -f deployments/docker/docker-compose.yml down

# Kubernetes部署
kubectl apply -f deployments/k8s/namespace.yaml
kubectl apply -f deployments/k8s/configmap.yaml
kubectl apply -f deployments/k8s/secrets.yaml
kubectl apply -f deployments/k8s/mysql.yaml
kubectl apply -f deployments/k8s/redis.yaml
kubectl apply -f deployments/k8s/gateway.yaml
kubectl apply -f deployments/k8s/order-service.yaml
kubectl apply -f deployments/k8s/web.yaml
kubectl apply -f deployments/k8s/ingress.yaml

# 查看部署状态
kubectl get pods -n zaep
kubectl get services -n zaep
kubectl get ingress -n zaep

# 查看日志
kubectl logs -f deployment/gateway -n zaep

# 扩容
kubectl scale deployment gateway --replicas=5 -n zaep

# 回滚
kubectl rollout undo deployment/gateway -n zaep
```

---

**文档版本**: v1.0  
**部署方式**: Docker Compose / Kubernetes
