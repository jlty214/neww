# 镜相 · PORTRAIT NOTES

> 一张照片，读懂一个人的风格叙事。

「镜相」是一个本地优先的人物视觉分析应用。上传照片后，它会观察人物的**外貌特征、穿着打扮、配色与整体气质**，生成一份杂志式的中文人物手记。它不是人脸识别工具，也不给人打分。

![界面预览](docs/preview.png)

## 功能

- **人物速写**：脸型、发型、神态、身形、姿态，只描述照片里看得见的部分。
- **衣着拆解**：外套、内搭、下装、鞋履、配饰逐项分析，包含版型、颜色、材质质感与细节。
- **色彩采样**：从服装和配饰中提取 3–5 个主色，附中文色名与近似 HEX。
- **风格关键词**：把观察归纳为可读的气质标签，并写成约 2000 字、4 段式完整手记。
- **身形手记（可选）**：在手记之后，再写一份约 2000 字的身形观察：比例、肩颈、腰腹、胯线、下肢、足踝，胸部与腿部都会写细；另有需要显式确认的成人向版本（2000 字）与黄文版本（2500 字，含拟声词、前中后与射精描写），黄文生成后可以用自拟剧情重写一版（约 3000 字）。
- **多人照片**：最多识别 4 位人物，可切换查看每个人的独立分析。
- **三种视角**：综合、穿搭、气质，控制分析的侧重点。
- **本地优先**：默认使用本机 Qwen3-VL-2B 视觉模型，照片不离开电脑。
- **可导出**：一键复制全文，或导出 Markdown 手记。

## 快速开始

双击 **`启动镜相.bat`**。浏览器会自动打开 `http://127.0.0.1:8765`。

首次启动时，本地模型需要加载约 20–40 秒（约 4GB 权重进入显存）。单张照片的分析通常需要 4–7 分钟，第一次会慢一些；完整手记目标约 2000 字。界面右上角会显示模型状态。

### 环境要求

- Windows 10/11，项目已附带独立的 Python 3.12 运行时（`runtime/python`）。
- 推荐 NVIDIA 显卡，8GB 显存左右；没有显卡时会自动退回 CPU，速度明显变慢。
- 首次安装需要约 8.7GB 磁盘空间（模型 4.25GB + CUDA 依赖 + 运行时）。

### 手动启动

```powershell
$env:PYTHONPATH = "$PWD\.deps"
$env:PYTHONUTF8 = "1"
.\.runtime\python\python.exe app.py
```

或者：

```powershell
python app.py --port 8765
```

## 使用

1. 点击或拖入一张照片，也可以按 `Ctrl+V` 粘贴剪贴板里的图片。
2. 选择观察重点：**综合 / 穿搭 / 气质**。
3. 点击「生成人物手记」，等待分析完成。
4. 如果结果顶部出现 **「需要你确认」**，说明模型对某件衣物的品类没把握；选一个答案后点「确认并更新手记」，也可以点「暂不确认」跳过。
5. 多人照片会出现在顶部的切换标签中；可以复制全文或导出 Markdown。

也可以直接点击右下角的样片，先体验完整流程。

## 分析引擎

### 本地模型（默认）

- 模型：`Qwen3-VL-2B-Instruct`（Apache-2.0），也可换成 4B
- 来源：ModelScope，下载到 `models/Qwen3-VL-2B-Instruct`
- 推理：Transformers + PyTorch CUDA（bf16）；4B 用 4bit 量化（bitsandbytes）
- 首次分析会把模型加载进显存；之后常驻，直到关闭程序。

### 换更大的模型

默认是 2B。想要更强的本地效果，可以下 4B 并用 4bit 跑：

```powershell
python scripts\download_model.py --model Qwen/Qwen3-VL-4B-Instruct
$env:PORTRAIT_MODEL_PATH = "$PWD\models\Qwen3-VL-4B-Instruct"
$env:PORTRAIT_LOAD_4BIT = "1"
python app.py
```

`启动镜相.bat` 默认用 2B；想试 4B 就先 `set PORTRAIT_USE_4B=1` 再双击。实测在 8GB 显存的 5060 上：

| 模型 | 显存占用 | 加载 | 约 900 字手记 |
| --- | --- | --- | --- |
| 2B bf16 | 6.0 GB | 12 s | 118 s |
| 4B 4bit | 5.1 GB | 30 s | 306 s（含一次扩写） |

4B 的句子更具体、长文一致性更好，但慢一倍多；8B 在 8GB 显存上会 OOM，不建议。

重新下载模型：

```powershell
python scripts\download_model.py
```

### 在线 API（可选）

在右上角「分析设置」中切换到「在线 API」，填写 OpenAI 兼容接口。内置预设：

| 服务商 | API 地址 | 推荐模型 |
| --- | --- | --- |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-vl-max-latest` |
| OpenAI | `https://api.openai.com/v1` | `gpt-4.1-mini` |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4` | `glm-4.5v` |
| 自定义 | 任意 OpenAI 兼容地址 | 任意支持图片输入的模型 |

API Key 只保存在本机浏览器的 `localStorage`，随分析请求发送到你填写的服务商。「镜相」不会把它写入服务器或日志。

#### 把 API 写进程序：config.json

不想每次在界面里填，可以在项目根目录放一个 `config.json`：

```json
{
  "engine": "api",
  "api_base": "https://dashscope.aliyuncs.com/compatible-mode/v1",
  "api_model": "qwen-vl-max-latest",
  "api_key": "sk-你的key",
  "fallback_models": [
    "cognitivecomputations/dolphin-mistral-24b-venice-edition"
  ]
}
```

- `fallback_models` 是主模型拒稿时的备用模型（OpenRouter 上的无审查模型），按顺序尝试；不写会用内置默认值，写空数组 `[]` 就关闭兜底。
- 主模型拒稿后，程序先用它把照片译成中性英文描述，再把这份描述和原来的要求一起交给备用模型写中文正文，并强制第三人称（她/他），不会把拒绝话术返回给前端。
- 备用模型写完后会自动润色一遍：优先用主模型改中文，主模型拒绝润色时改用备用模型；润色后字数缩水超过 25% 就退回原文，不会为了顺句把正文砍掉。
- 人物手记的 narrative 和身形手记的初稿也走同一套润色规则；润色若丢掉身形手记的小节标题，这次润色直接作废，保留原稿结构。
- `polish`：润色强度，可选 `off`（不润色）、`light`（只改错别字和拗口句子）、`standard`（默认，改措辞和节奏）、`strong`（大幅重写句子，保留全部情节与露骨细节）。
- 身形手记默认 2400–2800 字（目标 2600），成人向 2600 字，黄文 3000 字；前端传 `target` 可以覆盖。

- 双击 `配置API.bat` 会从 `config.example.json` 复制一份并打开记事本，改完保存即可；
- 服务启动时读取一次，`engine=api` 时前端自动切到在线模式，key 留在服务端、不发给浏览器；
- 请求里没带 `api_base/api_model/api_key` 时，服务端用 config 里的值兜底；
- `GET /api/status` 的 `config` 字段会显示是否读到了配置（key 只回报 `api_key_set`，不回报内容）；
- 想切回本地：把 `engine` 改成 `local`，或删掉 `config.json`。

### 衣着不确定时，先问用户

分析结果里有一个 `clarifications` 数组。模型对某件衣物的品类没把握时，不会硬猜，而是输出问题、选项和它当前使用的说法。前端会在结果顶部显示「需要你确认」卡片。

例如黑色紧贴腿部的下装，如果模型写成了「黑色紧身裤」，结果里会出现：

```json
{
  "question": "画面中腿部是黑色丝袜，还是黑色紧身裤？",
  "options": ["黑色丝袜", "黑色紧身裤", "黑色打底裤", "看不清"],
  "wrong_terms": ["黑色紧身裤", "紧身裤"]
}
```

用户选完后点击「确认并更新手记」，前端调用 `POST /api/clarify`。后端直接做三件事，不需要重新跑模型：

1. 把对应单品的描述改成用户选择的答案；
2. 在 summary、narrative、scene 中把 `wrong_terms` 替换成新答案；
3. 记录「已根据你的确认修正」，并移除已回答的问题。

除了模型主动提问，`engine.py` 还有一条规则兜底：只要下装描述同时包含「紧身裤/打底裤」和「黑/深色」，就自动生成一个「丝袜还是紧身裤」的确认问题，避免这个高频错误被漏掉。

### 调整「完整手记」字数

当前目标为 **1800–2200 字，约 2000 字，分 4 段展开**。实测一篇 1012 字的手记约消耗 915 + 321 个输出 token、耗时 5 分钟左右。想调整时改这三处：

1. `prompt.py`
   - `SYSTEM_PROMPT` 第 11 条：修改 `1800–2200` 和段落数。
   - `RESULT_SCHEMA` 里的 `narrative`：修改四段分工和每段字数。
   - `build_user_prompt` 最后的「narrative 是重点」提醒：同步修改目标字数。
2. `engine.py` 与 `app.py`
   - `max_new_tokens` 默认是 `4000`。2000 字手记加上 JSON 字段通常需要 2800–3400 个 token；目标再往上就按比例加。
   - 生成时使用 `repetition_penalty=1.15` 抑制复读；第一次生成后如果不足 900 字，会自动再生成 1–2 段可见的衣着/配饰细节来补足，并过滤掉空泛抒情句。
   - 即使模型仍然写超，`engine.py` 会先按句子去重，再把 narrative 截到 1200 字以内；JSON 被截断时会尝试自动补全，前端不会再把整段原始 JSON 当成手记展示。
3. `web/app.js`
   - `narrativeChars` 负责在「完整手记」标题右侧显示实际字数；
   - 想改提示文案，可搜索「目标约 2000 字」。

如果只改提示词、不调 `max_new_tokens`，手记可能在 JSON 中途被截断，前端会显示格式提醒，而不是完整手记。

### 身形手记

结果页底部的「身形手记」是独立模块（`body.py` + `POST /api/body`），不重新跑人物手记，
只对同一张照片再生成一份更细的身体观察：

- **生成身形手记**：`mode=editorial`，目标约 2000 字，六段（整体比例 / 肩颈与上身 /
  腰腹与中段 / 胯线与下肢 / 足踝与鞋履 / 体态与动态），只写画面可见的部分。
- **成人向版本**：`mode=intimate`，先弹窗确认，再带 `consent=1` 请求；后端硬校验，
  没有确认一律 `403 consent_required`。目标约 2000 字（1800–2200），七段推进情事。
- 输出是带标题行的纯文本而不是 JSON，2B 模型长文截断时也能稳定解析。
- 首版不足目标字数 72% 时会带着初稿自动扩写一轮（`extended: true`）。
- 完整接口、解析规则与测试方式见 [`docs/身形手记.md`](docs/身形手记.md)。

本地 2B 模型写长文容易偏短，追 2000 字建议切到在线 API（本地约需 6–10 分钟）。

## 隐私与边界

- 本地模式下，照片只在内存中解码、缩放和分析，分析结束后释放；服务端**不保存原图**，也不生成缩略图。
- 不识别具体身份，不推测姓名、职业、民族、国籍、宗教、健康、性取向或精确年龄。
- 年龄与性别只作为「外观呈现」的描述，不是身份判断。
- 不做美丑评分、排名或价值判断。
- 分析他人照片前，请确认你拥有照片或已获得对方同意。不要用本工具跟踪、骚扰或评价他人。

## 项目结构

```
app.py                    本地 HTTP 服务、图片校验、API 路由
engine.py                 Qwen3-VL 本地推理 + OpenAI 兼容 API
prompt.py                 分析提示词与严格 JSON 结构
body.py                   身形手记：提示词、纯文本解析、字数控制
docs/身形手记.md          身形手记的接口与设计说明
web/                      前端（原生 HTML / CSS / JS，无构建步骤）
  index.html
  styles.css
  app.js
  assets/samples/         三张演示样片
models/                   Qwen3-VL 权重（下载后）
runtime/python/           随项目分发的 Python 3.12 运行时
scripts/download_model.py ModelScope 断点续传下载
scripts/install_deps.py   依赖安装（适配本机沙箱）
scripts/make_samples.py   演示样片准备脚本
启动镜相.bat              一键启动
```

## 常见问题

**右上角显示「本地模型未就绪」**

模型权重没有下载完整。运行 `python scripts\download_model.py`，确认 `models\Qwen3-VL-2B-Instruct\model.safetensors` 约 4.25GB。也可以先切换到在线 API。

**分析时报 CUDA out of memory**

关闭其他占用显存的程序（游戏、浏览器硬件加速、其他 AI 工具），或在 `engine.py` 中把 `max_pixels=1024 * 1024` 调小到 `768 * 768`。程序也会在无显卡时自动使用 CPU。

**端口 8765 被占用**

程序会自动尝试 8765–8784。也可以在启动时指定：

```powershell
python app.py --port 9000
```

**想换一个模型**

下载任意 Qwen3-VL 兼容权重，把目录放到 `models/` 下，并通过环境变量指定：

```powershell
$env:PORTRAIT_MODEL_PATH = "D:\models\Qwen3-VL-4B-Instruct"
python app.py
```

或修改 `app.py` 中 `LocalEngine()` 的默认路径。

**第一次分析很慢**

这是正常的：模型需要从磁盘加载约 4GB 权重到显存。加载完成后，单张照片通常需要几十秒；分辨率越高越慢。可以在启动时预热模型（默认已开启），或在设置中关闭预热。

## 开发

```powershell
# 只启动服务，不自动打开浏览器，也不预热模型
$env:PORTRAIT_WARMUP = "0"
$env:PYTHONPATH = "$PWD\.deps"
.\.venv\Scripts\python.exe app.py --no-browser --no-warmup
```

- 前端无构建步骤，修改 `web/` 后刷新即可。
- 服务只监听 `127.0.0.1`，并校验 `X-Portrait-Client` 请求头，避免被其他网页跨站调用。
- 上传图片会校验格式、尺寸、大小，去除 EXIF 并重新编码为 JPEG。

## 许可

- 应用代码：MIT。
- 视觉模型：Qwen3-VL-2B-Instruct，Apache-2.0，版权归阿里巴巴通义千问团队所有。
- 样片来自 Unsplash，遵循 Unsplash License；来源见 `web/assets/samples/CREDITS.md`。

---

镜相 · 衣着是无声的自述。
