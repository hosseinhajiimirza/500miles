# عامل کدنویسی OpenCode (حالت اختیاری) — مستندات

> **توجه:** محصول اصلی حالا «دستیار سفر» است و در [`docs/travel-assistant.md`](./travel-assistant.md) توضیح داده شده. این سند فقط حالت اختیاری عامل کدنویسی را پوشش می‌دهد که مسیرهای `/api/opencode/*` را ارائه می‌کند و به یک سرور OpenCode جداگانه نیاز دارد.

این سند جزئیات فنی اتصال سایت ۵۰۰ مایل به **سرور HTTP اوپن‌کد** را توضیح می‌دهد: معماری، قرارداد API، مدل وضعیت، امنیت، استقرار و آزمون‌ها.

---

## ۱. نمای کلی

```
┌────────────┐   fetch / EventSource    ┌──────────────────────────┐
│  مرورگر     │ ───────────────────────> │  Next.js Route Handlers  │
│  (Chat UI)  │ <─── SSE (session-filter) │  /api/opencode/*         │
└────────────┘                           └───────────┬──────────────┘
                                                     │ native fetch + Basic auth
                                                     ▼
                                         ┌──────────────────────────┐
                                         │  OpenCode HTTP server     │
                                         │  /api/session, /api/event │
                                         └───────────┬──────────────┘
                                                     │
                                         ┌───────────▼──────────────┐
                                         │ agent + AI provider       │
                                         └──────────────────────────┘

        SQLite (.data/chat.sqlite)  ← مالکیت گفتگوها و فراداده
```

اصول:

1. مرورگر هرگز با OpenCode حرف نمی‌زند و هیچ اعتبارنامه‌ای در باندل کلاینت نیست.
2. هر گفتگو یک session مستقل در OpenCode دارد.
3. مالکیت session در SQLite نگهداری می‌شود؛ بدون آن، session برای کاربر «وجود ندارد».
4. فقط **یک** اتصال SSE در هر پروسهٔ Node به `/api/event` باز می‌شود (EventHub) و بین بیننده‌ها fan-out می‌شود.

---

## ۲. API اوپن‌کد که استفاده می‌کنیم

بر اساس OpenAPI رسمی (`https://opencode.ai/docs/openapi.json`) و نسخهٔ **2.2.6** آزمون شده است.

| کاربرد | متد و مسیر upstream | نکته |
| --- | --- | --- |
| بررسی سلامت | `GET /api/info` | پاسخ بدون wrapper |
| ساخت session | `POST /api/session` | بدنه: `{ location: { directory }, title? }` → `{ data: Session.Info }` |
| خواندن session | `GET /api/session/:id` | شامل `outcome` (`succeeded` / `failed` / `interrupted`) |
| حذف session | `DELETE /api/session/:id` | `204 No Content` |
| ارسال پرسش | `POST /api/session/:id/prompt` | بدنه: `{ text }` → پیام در صف قرار می‌گیرد |
| تاریخچه | `GET /api/session/:id/message?order=asc&limit=N` | `{ data: Message[], cursor }` |
| وضعیت اجرا | `GET /api/session/active` | `{ data: { [sessionID]: { type: "running" } } }` |
| توقف | `POST /api/session/:id/interrupt` | پاسخ بدون wrapper: `{ interrupted: boolean }` |
| رویدادها | `GET /api/event` | SSE؛ فریم‌ها `data: {json}` و `: heartbeat` |

> قالب پاسخ‌ها یکدست نیست: بعضی مسیرها `{ data: ... }` برمی‌گردانند و بعضی مستقیم. کلاینت هر دو حالت را می‌پذیرد (`unwrap`).

### احراز هویت upstream

- اگر `OPENCODE_PASSWORD` تنظیم شود، هدر `Authorization: Basic base64(username:password)` برای همهٔ درخواست‌ها و استریم فرستاده می‌شود.
- در OpenCode 2.x سرویس پس‌زمینه با همین روش محافظت می‌شود؛ بدون رمز، `401` برمی‌گرداند.
- اعتبارنامه فقط در حافظهٔ سرور است و در خطاها/لاگ‌ها چاپ نمی‌شود.

---

## ۳. API خودمان

همهٔ مسیرها زیر `/api` و روی Node runtime اجرا می‌شوند. پاسخ خطا همیشه یکسان است:

```json
{
  "error": { "code": "session_not_found", "message": "Conversation not found." },
  "requestId": "b0c1…"
}
```

### `POST /api/opencode/chat`

```json
{
  "sessionId": null,
  "prompt": "Create a REST API using Express and MongoDB",
  "directory": "/absolute/path/to/project"
}
```

- `sessionId: null` → session جدید ساخته می‌شود (عنوان از پرسش گرفته می‌شود).
- `sessionId` موجود → فقط اگر متعلق به همین کاربر باشد استفاده می‌شود؛ `directory` نادیده گرفته می‌شود.
- پاسخ `202`:

```json
{
  "sessionId": "ses_…",
  "status": "queued",
  "messageId": "msg_…",
  "conversation": { "sessionId": "ses_…", "title": "…", "status": "running", "…": "…" }
}
```

### بقیهٔ مسیرها

| متد | مسیر | پاسخ |
| --- | --- | --- |
| GET | `/api/opencode/sessions` | `{ conversations: ConversationSummary[] }` (با وضعیت زندهٔ ادغام‌شده) |
| POST | `/api/opencode/sessions` | `201 { conversation }` |
| GET | `/api/opencode/sessions/:id` | `{ conversation }` |
| DELETE | `/api/opencode/sessions/:id` | `{ deleted: true }` |
| GET | `/api/opencode/sessions/:id/messages?limit=100&order=asc` | `{ sessionId, messages: ChatMessage[] }` |
| GET | `/api/opencode/sessions/:id/status` | `{ sessionId, status, outcome?, updatedAt? }` |
| POST | `/api/opencode/sessions/:id/abort` | `{ aborted: boolean, status }` |
| GET | `/api/opencode/sessions/:id/events` | `text/event-stream` |
| GET | `/api/opencode/health` | `{ ok, reachable, version?, latencyMs }` |

### هویت

| متد | مسیر | کار |
| --- | --- | --- |
| GET | `/api/auth/session` | هویت فعلی + حالت دسترسی (`open` / `login` / `disabled`) |
| POST | `/api/auth/login` | `{ password }` → کوکی امضاشدهٔ ورود |
| POST | `/api/auth/logout` | پاک‌کردن کوکی ورود |

---

## ۴. پروتکل استریم (SSE)

روت events رویدادهای OpenCode را به یک قرارداد کوچک تبدیل می‌کند. هر فریم:

```
data: {"type":"text-delta","messageId":"msg_…","delta":"سلام","at":1796…}
```

| type | معنا |
| --- | --- |
| `ready` | وضعیت اولیهٔ session هنگام اتصال |
| `connection` | وصل/قطع اتصال upstream (با تلاش دوباره) |
| `status` | `running` / `retrying` / `idle` / `completed` / `aborted` / `error` |
| `text-start`, `text-delta`, `text-end` | متن پاسخ دستیار |
| `reasoning-delta` | خروجی استدلال مدل (در UI نمایش داده نمی‌شود) |
| `tool` | `started` / `running` / `success` / `failed` همراه `toolId` و `messageId` |
| `retry` | تلاش دوبارهٔ ارائه‌دهنده |
| `error` | خطای اجرای عامل |

نکات:

- سرور هر ۱۵ ثانیه `: heartbeat` می‌فرستد.
- قطع اتصال مرورگر → لغو اشتراک؛ آخرین بیننده که رفت، اتصال upstream با ۳۰ ثانیه تنفس بسته می‌شود.
- خطای upstream باعث بسته‌شدن استریم کاربر نمی‌شود؛ EventHub با backoff (۱s تا ۳۰s) دوباره وصل می‌شود.
- `EventSource` مرورگر با توجه به `retry: 3000` خودش دوباره وصل می‌شود.

---

## ۵. مدل وضعیت

`status` ترکیبی از دو منبع رسمی است:

1. `GET /api/session/active` → اگر session آنجا بود: **running**
2. `GET /api/session/:id` → `outcome`:

| outcome | status |
| --- | --- |
| `succeeded` | `completed` |
| `failed` | `error` |
| `interrupted` | `aborted` |
| (خالی) | `idle` |

بنابراین **idle به معنی موفقیت نیست**. اگر اجرا با خطا تمام شود، `error` گزارش می‌شود؛ اگر کاربر متوقف کند، `aborted`.

پیام‌ها هم وضعیت خودشان را دارند (`streaming` / `completed` / `failed`) و فعالیت ابزارها از `Session.Message.Assistant.Tool.state` استخراج می‌شود.

---

## ۶. داده و مالکیت

SQLite (ماژول داخلی `node:sqlite`، بدون وابستگی اضافه):

```sql
conversations (
  session_id TEXT PRIMARY KEY,   -- شناسهٔ OpenCode
  user_id TEXT NOT NULL,         -- هویت کوکی امضاشده
  directory TEXT NOT NULL,       -- مسیر تأییدشده
  title TEXT NOT NULL,
  created_at, updated_at,
  last_status, last_outcome, last_error
)
```

- تاریخچهٔ پیام‌ها در OpenCode است و تکرار نمی‌شود.
- جست‌وجوی هر session همیشه با `(session_id, user_id)` انجام می‌شود؛ session ناشناس و session دیگران هر دو `404 session_not_found` می‌دهند تا شناسه لو نرود.
- فایل‌ها: `OPENCODE_DATA_DIR/chat.sqlite` و در صورت نبود `APP_AUTH_SECRET`، `OPENCODE_DATA_DIR/auth-secret` (مجوز `0600`).

---

## ۷. متغیرهای محیطی

| متغیر | پیش‌فرض | توضیح |
| --- | --- | --- |
| `OPENCODE_URL` | `http://127.0.0.1:4096` | آدرس سرور OpenCode |
| `OPENCODE_USERNAME` | `opencode` (اگر رمز ست شده باشد) | کاربر Basic auth |
| `OPENCODE_PASSWORD` | — | رمز Basic auth سرور (نام کاربری `opencode`) |
| `OPENCODE_MODEL` | — | مدل گفتگوهای جدید به شکل `provider/model` |
| `OPENCODE_API_KEY` | — | کلید API مدل‌ها؛ فقط به کانتینر OpenCode داده می‌شود |
| `OPENCODE_IMAGE` | `ghcr.io/anomalyco/opencode:2.2.6` | تصویر رسمی سرور برای Compose |
| `OPENCODE_DIRECTORY` | `process.cwd()` | مسیر پیش‌فرض پروژه |
| `OPENCODE_ALLOWED_DIRECTORIES` | — | فهرست مجاز اضافی (کاما) |
| `OPENCODE_ACCESS_PASSWORD` | — | رمز ورود کاربران؛ بدون آن در production دستیار خاموش |
| `OPENCODE_ALLOW_ANONYMOUS` | `true` در dev، `false` در production | اجازهٔ استفادهٔ ناشناس |
| `APP_AUTH_SECRET` | تولید خودکار | راز امضای کوکی (حداقل ۱۶ نویسه) |
| `OPENCODE_DATA_DIR` | `.data` | محل SQLite و راز |
| `OPENCODE_TIMEOUT_MS` | `30000` | مهلت درخواست‌های عادی |
| `OPENCODE_MAX_PROMPT_CHARS` | `8000` | سقف طول پرسش |
| `OPENCODE_RATE_LIMIT_PER_MINUTE` | `20` | سهمیهٔ چت هر کاربر |
| `OPENCODE_SESSION_TTL_HOURS` | `720` | اعتبار کوکی |
| `OPENCODE_COOKIE_SECURE` | تشخیص خودکار | اجبار `Secure` روی کوکی |

---

## ۸. امنیت

| تهدید | کنترل |
| --- | --- |
| افشای اعتبارنامهٔ OpenCode | فقط در سرور؛ بدون `NEXT_PUBLIC_*`، بدون لاگ |
| دسترسی به session دیگران | مالکیت در SQLite + `404` یکسان |
| پیمایش مسیر / symlink escape | `realpath` + مقایسه با ریشه‌های مجاز |
| پرسش‌های غول‌آسا | سقف نویسه + سقف بدنهٔ JSON |
| سوءاستفادهٔ نرخ بالا | سهمیهٔ کاربر و IP (in-memory) |
| ورود با رمز | مقایسهٔ constant-time + محدودیت ۸ تلاش/دقیقه/IP |
| اجرای ناخواستهٔ عامل | در production بدون رمز دسترسی/اجازهٔ ناشناس، همهٔ مسیرهای چت خاموش‌اند |
| نشت جزئیات upstream | بدنهٔ خطای OpenCode ترجمه می‌شود؛ فقط `upstreamStatus` نگه داشته می‌شود |

نکته‌ها:

- محدودیت نرخ **درون‌حافظه‌ای** است؛ برای چند نمونه، Redis/Upstash جایگزین کنید (`RateLimiter` جدا شده است).
- هویت پیش‌فرض ناشناس است (کوکی امضاشده). برای ورود واقعی، `resolveIdentity` را به IdP خود وصل کنید؛ بقیهٔ کد بدون تغییر می‌ماند.
- SQLite برای یک نمونهٔ Node مناسب است؛ برای مقیاس افقی به Postgres مهاجرت کنید.

---

## ۹. استقرار

### Node مستقیم

```bash
npm ci
npm run build
OPENCODE_URL=http://127.0.0.1:4096 \
OPENCODE_DIRECTORY=/srv/project \
OPENCODE_ACCESS_PASSWORD=… \
APP_AUTH_SECRET=… \
OPENCODE_DATA_DIR=/var/lib/500miles \
npm start
```

از Node **24** استفاده کنید (`node:sqlite`).

### داکر

`compose.yaml` یک volume برای `.data` و `host.docker.internal` را آماده کرده است:

```bash
OPENCODE_DIRECTORY=/Users/me/project \
OPENCODE_ACCESS_PASSWORD=… \
docker compose up -d --build
```

- اگر سرور OpenCode بیرون از داکر است، `OPENCODE_URL=http://host.docker.internal:4096` (یا آدرس واقعی) بدهید.
- `OPENCODE_DIRECTORY` باید هم برای اعتبارسنجی این اپ و هم برای اجرای OpenCode قابل‌دسترسی باشد. اگر لازم است داخل کانتینر هم دیده شود، همان مسیر مطلق را mount کنید (نمونهٔ کامنت‌شده در `compose.yaml`).
- فایل‌سیستم کانتینر read-only است؛ SQLite روی volume `/app/.data` می‌نشیند.

### فقط کلید API دارید؟

سرور OpenCode یک سرویس میزبانی‌شده نیست؛ APIای که این اپ صدا می‌زند همان `opencode serve` است. کلید API فقط **مدل‌ها** را فعال می‌کند (OpenCode Console/Go) و رمز HTTP سرور نیست. دو مقدار را جابه‌جا نکنید:

| مقدار | نقش |
| --- | --- |
| `OPENCODE_API_KEY` | کلید مدل (Bearer) که به خود OpenCode داده می‌شود |
| `OPENCODE_PASSWORD` | رمز Basic auth سرور HTTP (نام کاربری همیشه `opencode`) |

راه یک‌فرمانی با Compose:

```bash
OPENCODE_API_KEY=sk-... \
OPENCODE_PASSWORD=a-long-server-password \
OPENCODE_ACCESS_PASSWORD=assistant-login-password \
OPENCODE_DIRECTORY="$PWD" \
OPENCODE_MODEL=opencode/deepseek-v4.1-flash \
docker compose -f compose.yaml -f compose.opencode.yaml up -d --build
```

`compose.opencode.yaml` تصویر رسمی `ghcr.io/anomalyco/opencode:2.2.6` را با `serve --hostname 0.0.0.0 --port 4096` اجرا می‌کند، دیتابیس/تنظیمات و پروژه را volume می‌کند و فقط اپ را به آن وصل می‌کند. پورت OpenCode روی میزبان منتشر نمی‌شود. `OPENCODE_ACCESS_PASSWORD` رمز ورود کاربر به خود دستیار در سایت است؛ در production بدون آن چت عمداً خاموش است.

بدون Compose، همان کار روی یک سرور:

```bash
OPENCODE_PASSWORD=a-long-server-password \
OPENCODE_API_KEY=sk-... \
opencode serve --hostname 0.0.0.0 --port 4096
```

سپس در اپ: `OPENCODE_URL=http://127.0.0.1:4096` و همان `OPENCODE_PASSWORD`.

**مدل:** OpenCode باید بداند کدام مدل را اجرا کند. این اپ در ساخت هر session مقدار `OPENCODE_MODEL` را به `POST /api/session` می‌فرستد:

- کلید Console: `opencode/<model-id>` مثل `opencode/deepseek-v4.1-flash`
- کلید Go: `opencode-go/<model-id>` مثل `opencode-go/deepseek-v4.1-flash`
- ارائه‌دهندهٔ دیگر: `anthropic/claude-sonnet-4-5`، `openai/gpt-5.1` و…

اگر خالی بماند و سرور هم مدل پیش‌فرض نداشته باشد، پیام «No model is available for session» برمی‌گردد.

کلیدهای دیگر ارائه‌دهنده‌ها (OpenAI/Anthropic/…) را به‌جای `OPENCODE_API_KEY` به کانتینر OpenCode بدهید (مثلاً `ANTHROPIC_API_KEY`).

### پراکسی معکوس (SSE)

برای nginx حتماً بافر را خاموش کنید، وگرنه استریم تکه‌تکه نمی‌رسد:

```nginx
location /api/opencode/ {
  proxy_pass http://127.0.0.1:3000;
  proxy_http_version 1.1;
  proxy_set_header Connection "";
  proxy_buffering off;
  proxy_cache off;
  proxy_read_timeout 3600s;
}
```

---

## ۱۰. آزمون و راستی‌آزمایی

```bash
npm test        # ۱۷ فایل، ۱۲۶ تست (شامل دستیار سفر؛ کلاینت/ابزارها با پاسخ جعلی)
npm run lint
npm run typecheck
npm run build
```

تست‌ها به شبکه یا OpenCode واقعی نیاز ندارند: یک `node:http` کوچک نقش OpenCode را بازی می‌کند و پاسخ‌های `{ data: … }`، `204`، `401`، `409`، timeout و connection-refused بررسی می‌شوند.

راستی‌آزمایی دستی روی سرور واقعی:

```bash
# ۱) هویت بگیرید (کوکی را نگه دارید)
curl -i http://localhost:3000/api/auth/session

# ۲) سلامت OpenCode
curl -b "miles_chat_id=…" http://localhost:3000/api/opencode/health

# ۳) پرسش
curl -b "miles_chat_id=…" -H 'content-type: application/json' \
  -d '{"sessionId":null,"prompt":"Reply with exactly: pong"}' \
  http://localhost:3000/api/opencode/chat

# ۴) استریم
curl -N -b "miles_chat_id=…" \
  http://localhost:3000/api/opencode/sessions/ses_…/events
```

در این پروژه با نسخهٔ **OpenCode 2.2.6** بررسی شد: ساخت session، صف‌کردن پرسش، استریم متن، تاریخچه، وضعیت `completed`، توقف واقعی (`running → aborted`, outcome=`interrupted`) و حذف session.

---

## ۱۱. کارهای دستی لازم

1. اجرای سرور OpenCode (یا OpenCode Desktop) و تنظیم `OPENCODE_URL`.
2. گذاشتن `OPENCODE_PASSWORD` (رمز HTTP سرور) و `OPENCODE_API_KEY` روی خود سرور OpenCode در صورت استفاده از کلید مدل.
3. تنظیم `OPENCODE_MODEL` روی `provider/model` تا گفتگوهای جدید مدل داشته باشند.
4. تنظیم `OPENCODE_DIRECTORY` روی مسیر واقعی پروژه (همان مسیری که OpenCode می‌بیند).
5. تعیین `OPENCODE_ACCESS_PASSWORD` (یا `OPENCODE_ALLOW_ANONYMOUS=true` برای دمو) — در غیر این صورت دستیار در production خاموش است.
6. نگه‌داشتن `.data` روی volume یا مسیر پایدار.
7. در صورت استفاده از چند نمونه: جایگزینی rate limiter و SQLite با سرویس مشترک.

---

## ۱۲. محدودیت‌های شناخته‌شده

- مجوز/فرم‌های تعاملی OpenCode (permission prompts) در این نسخهٔ UI پیاده نشده‌اند؛ اگر عامل به تأیید نیاز داشته باشد، اجرا منتظر می‌ماند تا از OpenCode خودتان تأیید کنید.
- تاریخچه به‌صورت صفحه‌بندی کامل پیاده نشده (تا ۲۰۰ پیام آخر).
- `reasoning-delta` دریافت می‌شود اما در رابط کاربری نمایش داده نمی‌شود.
- اگر OpenCode در میانهٔ کار خاموش شود، وضعیت session تا راه‌اندازی دوباره `error`/`idle` می‌ماند.
