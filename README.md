# Spark X2.6 4B Abliterated · 推理 API 官网（GitHub Pages 静态站）

独立的新站点仓库，**不覆盖**旧的 `dakuai-chengqi-website` 仓库及其 Pages 页面。

## 站点内容

- 服务概览：OpenAI 兼容、流式 SSE、输出自然停止、不限流、已移除草稿模型、CPU-only 运行
- 在线演示：可填入自部署后端 Base URL，测试 `/v1/models`，走 `/v1/chat/completions` 流式对话
- API 文档：模型 ID、端点表、cURL / JavaScript / Python 示例、请求字段说明
- 规格与内存：模型元数据、8 GiB 内存下各上下文档位的实测 RSS 与 512K 可行性结论
- 托管说明：Pages 仅静态前端；后端需自行常驻部署

## 模型与接口要点

| 项目 | 值 |
|---|---|
| 模型 ID | `spark-x2.6-4b-abliterated` |
| 模型列表 | `GET /v1/models` |
| 对话补全 | `POST /v1/chat/completions`（支持 `stream: true` SSE） |
| 健康检查 | `GET /health` |
| 默认 Base URL（本地） | `http://127.0.0.1:18092` |
| 默认上下文 | 32,768 tokens；KV 缓存 q8_0；单槽位；4 线程；无 GPU |
| 输出长度 | 服务端 `n_predict = -1`（无限），模型输出 EOS 自然停止；服务端不限流 |

## 目录结构

```
index.html            单页站点（概览 / 演示 / 文档 / 规格 / 托管说明）
assets/css/style.css 样式（暗色主题、响应式、动效）
assets/js/app.js      演示页逻辑：连接测试、流式对话、本地配置存储
deploy/start-api.sh   自托管 API 启动脚本（无草稿、q8 KV、无限生成）
deploy/stop-api.sh    停止脚本
deploy/README_API.md  API 接口文档与内存可行性说明
.nojekyll             禁用 Jekyll 处理，保证静态资源原样发布
robots.txt            爬虫规则
```

## 本地预览

任选一种静态服务器在仓库根目录启动：

```bash
python3 -m http.server 8080
# 打开 http://127.0.0.1:8080
```

页面本身不依赖任何外部 CDN 或构建步骤。

## 部署到 GitHub Pages

1. 将本仓库推送到 GitHub（公开仓库可使用免费 Pages）。
2. 仓库 **Settings → Pages → Build and deployment**：
   - Source：`Deploy from a branch`
   - Branch：`main`，目录：`/ (root)`
3. 保存后等待发布，访问 `https://<用户名>.github.io/<仓库名>/`。

> Pages 只分发静态 HTML / CSS / JS，不运行模型、不提供后端接口。

## 后端托管要求（重要）

- 推理服务是本机进程，仅在运行机器开机、进程存活时可用；临时沙箱虚拟机不保证 24 小时在线，重启或回收后进程与内存状态不保留。
- 要让演示与 API 对外 24 小时可用，需把推理服务部署到常开主机（VPS、家用常开服务器或支持长驻进程的托管服务），并将该主机 Base URL 填入演示页。
- 公开暴露 API 时建议在反向代理层加鉴权（API Key / 访问控制）与并发保护；本部署默认开放、无限流。

## 512K 上下文结论（8 GiB RAM · CPU-only）

不可行：9 层全注意力的 q8 KV 缓存约 18.56 KiB/token，512K 仅 KV 即约 9.28 GiB（对齐后申请 9.56 GiB），叠加权重与计算缓冲总需求约 12 GiB，超过本机 8 GiB 物理内存。模型训练上下文为 1,048,576 tokens，但运行上下文受物理内存约束；要跑 512K 需 ≥ 约 12 GiB 可用内存，或 GPU / KV 缓存卸载方案。
