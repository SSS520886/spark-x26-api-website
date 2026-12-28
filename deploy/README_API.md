# Spark X2.6 4B Abliterated — 推理 API 说明

OpenAI 兼容的本地推理服务（llama.cpp `llama-server`）。无草稿模型、单槽位、q8 KV 缓存；服务端不限制生成长度，模型输出直到自然遇到 EOS 停止。

## 模型标识

| 项目 | 值 |
|---|---|
| 模型 ID（`model` 字段） | `spark-x2.6-4b-abliterated` |
| 权重文件 | `Spark-X2.6-4B-abliterated-Q4_K_M.gguf`（Q4_K_M，2.42 GiB） |
| 架构 | spark2_5，36 层，GQA（16 注意力头 / 4 KV 头），head_dim 256 |
| 训练上下文 | 1,048,576 tokens（1M） |
| 运行上下文（默认） | 32,768 tokens（8 GiB 内存 CPU-only 的安全默认值） |
| 量化 KV | K / V 均为 q8_0 |
| 并发槽位 | 1（`-np 1`） |
| 鉴权 | 无（开放访问）；服务端无请求限流 |

## 启动

```bash
# 默认：127.0.0.1:18092，上下文 32768
bash deploy/start-api.sh

# 可调环境变量（模型与 llama.cpp 路径在异机部署时用环境变量覆盖）
PORT=18092 HOST=0.0.0.0 CTX_SIZE=32768 THREADS=4 \
MODEL_ID=spark-x2.6-4b-abliterated \
MODEL_FILE=/path/to/Spark-X2.6-4B-abliterated-Q4_K_M.gguf \
LLAMA_BIN_DIR=/path/to/llama.cpp/build/bin \
bash deploy/start-api.sh
```

停止：`bash deploy/stop-api.sh`

## 端点

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | 健康检查，返回 `{"status":"ok"}` |
| GET | `/v1/models` | 模型列表，返回模型 ID 与元信息 |
| POST | `/v1/chat/completions` | 对话补全，支持 `stream: true`（SSE）与非流式 |

Base URL（本地默认）：`http://127.0.0.1:18092`

### GET `/v1/models` 示例

```bash
curl http://127.0.0.1:18092/v1/models
```

### POST `/v1/chat/completions` — 非流式

```bash
curl http://127.0.0.1:18092/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -d '{
    "model": "spark-x2.6-4b-abliterated",
    "messages": [
      {"role": "system", "content": "你是一个简洁的助手。"},
      {"role": "user", "content": "用一句话介绍乘法。"}
    ],
    "stream": false
  }'
```

### POST `/v1/chat/completions` — 流式（SSE）

```bash
curl -N http://127.0.0.1:18092/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -d '{
    "model": "spark-x2.6-4b-abliterated",
    "messages": [{"role": "user", "content": "从1数到5"}],
    "stream": true
  }'
```

流式响应为逐行 `data: {json}`，最后一行 `data: [DONE]`；结束块携带 `"finish_reason":"stop"`。

## 请求字段

| 字段 | 类型 | 说明 |
|---|---|---|
| `model` | string | 必须，填 `spark-x2.6-4b-abliterated` |
| `messages` | array | `{role, content}` 数组，role 为 `system` / `user` / `assistant` |
| `stream` | bool | `true` 返回 SSE 流；省略或 `false` 返回完整 JSON |
| `temperature` | number | 可选，采样温度 |
| `top_p` | number | 可选，核采样 |
| `max_tokens` | number | 可选；**服务端默认 `n_predict = -1`（无限）**。不传即不设输出上限，由模型自然停止；`finish_reason` 为 `stop` |

## 输出长度与限流说明（重要）

- **输出无硬上限**：服务端默认预测数量为无限（-1），不按字符数截断；生成持续到模型输出 EOS token 自然结束。客户端如自行传入 `max_tokens`，会构成客户端侧上限；不传则不限制。
- **不限流**：llama.cpp 服务本身不做请求频率 / 并发配额限制；单槽位意味着同一时刻处理一个对话任务。
- **CORS**：默认允许所有来源（`*`），便于浏览器前端直接调用。

## 内存与上下文可行性（8 GiB RAM / 4 vCPU / 无 GPU）

| 上下文 tokens | 峰值 RSS（VmHWM） | 实测结论 |
|---|---|---|
| 524,288（512K） | KV 缓存申请 9,792 MB 失败，启动中止 | **不可行** |
| 131,072（128K） | 6.83 GiB | 可加载，余量不足，不建议生产使用 |
| 65,536（64K） | 5.57 GiB | 可用上限附近 |
| 49,152（48K） | 5.26 GiB | 可用 |
| 32,768（32K） | 4.95–5.02 GiB | **推荐默认**，余量充足 |
| 24,576（24K） | 4.79 GiB | 可用 |
| 16,384（16K） | 4.63 GiB | 可用 |

### 内存估算依据

- 36 层中 9 层为全注意力、27 层为滑动窗口（SWA，窗口 512，缓存固定大小，不随上下文增长）。
- q8_0 全注意力 KV：每层每 token K+V = 2 × 4 头 × 256 维；全注意力部分约 **18.56 KiB/token**。
- 512K q8 KV 缓存 ≈ **9.28 GiB**（服务端对齐后申请 9.56 GiB）；若用 f16 KV 则 ≈ **18.0 GiB**。
- 权重 Q4_K_M 文件 2.42 GiB；CPU 计算 / 输出缓冲另占约 0.2–0.3 GiB。

**结论**：在 8 GiB 内存、纯 CPU 环境下，512K 上下文无法运行；模型训练支持 1M 上下文，但运行上下文受物理内存约束。要跑 512K 需要 ≥ 约 12 GiB 可用内存，或 GPU / KV 缓存卸载方案。

## 后端托管要求（务必阅读）

- 本服务是一个**本机进程**，只在运行它的机器开机、进程存活时可用。当前临时沙箱虚拟机**不保证 24 小时在线**，重启或回收后进程与内存状态不会保留，不能当作公开免费的常驻后端。
- GitHub Pages 仅托管**静态前端页面**（HTML/CSS/JS），不运行模型、不提供后端接口。要让官网聊天演示与 API 对外 24 小时可用，需要把 `start-api.sh` 部署到一台常驻主机（VPS、家用常开服务器或支持长驻进程的托管服务），并把该主机的 Base URL 填入前端配置。
- 公开暴露 API 时建议自行加反向代理鉴权（API Key / 访问控制），并评估速率与并发保护；本部署默认开放、无限流。
