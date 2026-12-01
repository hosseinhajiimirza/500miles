# دستیار سفر ۵۰۰ مایل — مستندات فنی

دستیار سفر یک چت‌بات محدود به حوزهٔ گردشگری است که با **مدل OpenCode** و **ابزارهای دادهٔ زنده** برنامهٔ سفر می‌سازد. برخلاف حالت عامل کدنویسی، هیچ سرور OpenCode و هیچ دسترسی به فایل‌سیستم لازم نیست؛ فقط کلید مدل.

---

## ۱. معماری

```text
مرورگر (ChatDrawer)
   │  POST /api/travel/chat  ← SSE: meta/status/tool/text-delta/guard/done/error
   ▼
Next.js Route Handler
   ├─ هویت امضاشده + رمز دسترسی (بدون کوکی معتبر → 401)
   ├─ محدودیت نرخ و طول پرسش
   ├─ گارد موضوعی (مدل، JSON)
   ├─ حلقهٔ عامل (حداکثر ۴ دور ابزار)
   │    ├─ OpenAICompatibleModel  →  OpenCode inference
   │    └─ ToolRunner
   │         ├─ geocode_place      Nominatim
   │         ├─ get_weather        Open-Meteo
   │         ├─ plan_route         OSRM
   │         ├─ find_places        Overpass / OpenStreetMap
   │         └─ web_search         Tavily (اختیاری)
   └─ SQLite (.data/travel.sqlite)
```

مرورگر فقط با همین اپ حرف می‌زند. کلید مدل و کلید Tavily هرگز به کلاینت نمی‌رسند.

---

## ۲. مدل

- پروتکل: **OpenAI-compatible Chat Completions** با `stream: true` و `tools`.
- آدرس پیش‌فرض: `https://opencode.ai/inference/openai/v1` (کلید Console).
- برای کلید Go: `https://opencode.ai/inference/go/openai/v1`.
- **مهم برای Go:** این endpoint برای هر درخواست هدر `x-opencode-session` می‌خواهد؛ کلاینت به‌صورت خودکار شناسهٔ پایدار گفتگو (`conv_…`) را می‌فرستد. اگر با آدرس Console و کلید Go درخواست بدهی، پاسخ `402 Insufficient balance` است، چون Go فقط روی endpoint خودش حساب می‌شود.
- مدل با `TRAVEL_MODEL` تعیین می‌شود و **باید از tool calling پشتیبانی کند**؛ برای همین مدل‌های کدنویسی/چت قوی‌تر مثل `deepseek-v4.1-flash` یا `gpt-5.4-mini` انتخاب بهتری از مدل‌های خیلی کوچک‌اند. (روی Go بررسی شد: `deepseek-v4.1-flash` هم tool call و هم استریم را پشتیبانی می‌کند.)
- گارد موضوعی با `TRAVEL_GUARD_MODEL` (پیش‌فرض همان مدل) و `max_tokens` کم اجرا می‌شود.

اگر مدل انتخابی tool calling را پشتیبانی نکند، دستیار همچنان جواب می‌دهد اما دادهٔ زنده نمی‌گیرد و طبق پرامپت باید صریح بگوید عدد/قیمت قابل تأیید نیست. برای تجربهٔ کامل، مدلی با tools انتخاب کنید.

---

## ۳. محدودهٔ موضوعی

دو لایه:

1. **گارد پیش‌پرواز:** یک فراخوانی کوتاه مدل که پیام را به `travel` / `off_topic` / `jailbreak` دسته‌بندی می‌کند. برای `off_topic` و `jailbreak` پاسخ ثابت فارسی برگردانده می‌شود و مدل اصلی/ابزارها اجرا نمی‌شوند.
2. **پرامپت سیستمی:** نقش، منابع مجاز، قانون «عدد و قیمت نساز»، نحوهٔ پاسخ و ممنوعیت تغییر نقش.

اگر خروجی گارد JSON نامعتبر باشد (نه خطای شبکه)، به `travel` برمی‌گردد و لایهٔ دوم محافظت می‌کند؛ خطای احراز هویت/در دسترس نبودن مدل به کاربر گزارش می‌شود.

---

## ۴. ابزارهای دادهٔ زنده

| ابزار | منبع | خروجی | کش |
| --- | --- | --- | --- |
| `geocode_place` | Nominatim | نام، lat/lon | ۲۴ ساعت؛ حداکثر ۱ درخواست/ثانیه |
| `get_weather` | Open-Meteo | پیش‌بینی روزانه تا ۱۶ روز | ۳۰ دقیقه |
| `plan_route` | OSRM | فاصله و زمان رانندگی (بدون ترافیک لحظه‌ای) | ۱ ساعت |
| `find_places` | Overpass (۳ میرور) | دیدنی/رستوران/اقامتگاه/طبیعت از OSM | ۱۵ دقیقه |
| `web_search` | Tavily | قیمت/موجودی/رویداد زنده | ۲۰ دقیقه |

قواعد:

- همهٔ ابزارها تایم‌اوت دارند و خطایشان به مدل برمی‌گردد؛ مدل باید بدون داده جواب قطعی نسازد.
- Overpass عمومی گاهی ظرفیت ندارد؛ سه میرور امتحان می‌شود و در صورت شکست، مدل موظف است کمبود داده را بگوید.
- OSM قیمت و موجودی ندارد. برای «قیمت واقعی» باید `TAVILY_API_KEY` تنظیم شود؛ در غیر این صورت پاسخ باید بازهٔ «تخمینی» بدهد.
- مختصات و لینک‌ها همیشه از منبع می‌آیند، نه از حافظهٔ مدل.

---

## ۵. قرارداد API

### `POST /api/travel/chat`

```json
{ "sessionId": null, "prompt": "یک آخر هفتهٔ ۲ روزه از تهران به رشت بده" }
```

پاسخ `text/event-stream` است. هر فریم:

```text
data: {"type":"meta","sessionId":"conv_…","title":"…","at":1796…}
data: {"type":"status","status":"thinking","at":…}
data: {"type":"tool","toolId":"call_1","messageId":"msg_…","name":"get_weather","label":"آب‌وهوا","status":"started","at":…}
data: {"type":"tool",…,"status":"success","at":…}
data: {"type":"text-delta","messageId":"msg_…","delta":"…","at":…}
data: {"type":"guard","message":"…","at":…}          // فقط برای درخواست غیرسفری
data: {"type":"done","messageId":"msg_…","status":"completed","at":…}
data: {"type":"error","code":"assistant_timeout","message":"…","at":…}
```

- `sessionId` اگر `null` باشد، گفتگوی جدید ساخته می‌شود؛ `meta` شناسه را برمی‌گرداند.
- قطع اتصال کلاینت → مدل و ابزارها لغو می‌شوند و هر متن جزئی با وضعیت `aborted` ذخیره می‌شود.
- خطای HTTP قبل از استریم با همان قالب خطای بقیهٔ APIها برمی‌گردد.

### بقیهٔ مسیرها

| متد | مسیر | پاسخ |
| --- | --- | --- |
| GET | `/api/travel/sessions` | `{conversations: ConversationSummary[]}` |
| GET | `/api/travel/sessions/:id/messages?limit=200` | `{sessionId, messages: ChatMessage[]}` |
| DELETE | `/api/travel/sessions/:id` | `{deleted:true}` |
| GET | `/api/travel/health` | `{ok, configured, model, providerHost, webSearch}` |

`ChatMessage` شامل `role`, `text`, `tools` (با `label` فارسی), `createdAt`, `status` است.

---

## ۶. ذخیره‌سازی

SQLite داخلی (`node:sqlite`) در `.data/travel.sqlite`:

- `travel_conversations(id, user_id, title, status, created_at, updated_at)`
- `travel_messages(id, conversation_id, user_id, role, content, tools, status, created_at)`

مالکیت همیشه با `(user_id, conversation)` بررسی می‌شود. گفتگوهای حالت عامل کدنویسی در فایل دیگری‌اند و با این‌ها قاطی نمی‌شوند.

---

## ۷. متغیرهای محیطی

| متغیر | پیش‌فرض | توضیح |
| --- | --- | --- |
| `OPENCODE_API_KEY` | — | کلید مدل (الزامی) |
| `TRAVEL_INFERENCE_URL` | `https://opencode.ai/inference/openai/v1` | آدرس سازگار OpenAI |
| `TRAVEL_MODEL` | `deepseek-v4.1-flash` | شناسهٔ خام مدل |
| `TRAVEL_GUARD_MODEL` | همان مدل | مدل ارزان‌تر گارد |
| `TAVILY_API_KEY` | — | فعال‌سازی `web_search` |
| `TRAVEL_MAX_PROMPT_CHARS` | `4000` | سقف پرسش |
| `TRAVEL_MAX_TOOL_ROUNDS` | `4` | حداکثر دور ابزار |
| `TRAVEL_TIMEOUT_MS` | `25000` | مهلت هر فراخوانی مدل |
| `TRAVEL_MAX_HISTORY` | `16` | پیام‌های ارسالی به مدل |
| `OPENCODE_ACCESS_PASSWORD` | — | رمز ورود کاربر به دستیار |
| `OPENCODE_ALLOW_ANONYMOUS` | dev: true / prod: false | استفادهٔ ناشناس |
| `APP_AUTH_SECRET` | تولید خودکار | راز کوکی |
| `OPENCODE_DATA_DIR` | `.data` | محل SQLite |
| `OPENCODE_RATE_LIMIT_PER_MINUTE` | `20` | سهمیهٔ چت هر کاربر |

---

## ۸. امنیت

| تهدید | کنترل |
| --- | --- |
| پرسش غیرسفری / تغییر نقش | گارد JSON + پرامپت سیستمی |
| نشت کلید مدل یا Tavily | فقط سمت سرور؛ بدون `NEXT_PUBLIC_*` و بدون لاگ |
| دسترسی به گفتگوی دیگران | مالکیت در SQLite → `404` |
| پرسش/بدنهٔ بزرگ | سقف نویسه + محدودیت بدنهٔ JSON |
| سوءاستفادهٔ نرخ بالا | سهمیهٔ کاربر + IP (in-memory) |
| داده‌سازی قیمت | قانون صریح «عدد نساز»؛ بدون منبع، بازهٔ تخمینی |
| SSRF | هیچ URLی از کاربر fetch نمی‌شود؛ ابزارها فقط endpointهای ثابت را صدا می‌زنند |

نکته‌ها: محدودیت نرخ درون‌حافظه‌ای است؛ برای چند نمونه Redis/Upstash بگذارید. هویت پیش‌فرض ناشناس و امضاشده است؛ برای ورود واقعی `resolveIdentity` را به IdP وصل کنید.

---

## ۹. استقرار

```bash
# حداقل
OPENCODE_API_KEY=sk-... \
OPENCODE_ACCESS_PASSWORD=choose-a-strong-password \
npm start
```

```bash
# داکر
docker compose up -d --build
```

- کانتینر وب به `OPENCODE_API_KEY`، `TRAVEL_*` و (اختیاری) `TAVILY_API_KEY` نیاز دارد.
- `.data` باید روی volume باشد (در `compose.yaml` آماده است).
- برای nginx بافر SSE را خاموش کنید:

```nginx
location /api/travel/ {
  proxy_pass http://127.0.0.1:3000;
  proxy_http_version 1.1;
  proxy_set_header Connection "";
  proxy_buffering off;
  proxy_cache off;
  proxy_read_timeout 3600s;
}
```

- Node 24 برای `node:sqlite`.

---

## ۱۰. آزمون و راستی‌آزمایی

```bash
npm test        # ۱۷ فایل، ۱۲۶ تست
npm run typecheck
npm run lint
npm run build
```

تست‌ها شامل: کلاینت استریم OpenAI (tool callهای تکه‌تکه)، ابزارها با پاسخ جعلی، گارد و JSON، مالکیت SQLite، سرویس (ابزار → پاسخ → ذخیره، رد غیرسفری، توقف و ذخیرهٔ متن ناقص) هستند.

**راستی‌آزمایی انجام‌شده (بدون کلید واقعی):**

- مدل جعلی OpenAI-compatible + ابزارهای واقعی: `get_weather` واقعاً Nominatim و Open-Meteo را صدا زد و دادهٔ زندهٔ رشت در پاسخ آمد.
- مسیرها: `meta`، `tool started/success`، `text-delta`، `done completed`.
- تاریخچه: پیام کاربر + دستیار با فعالیت ابزار در SQLite.
- گفتگوی دوم با همان `sessionId` ادامه یافت.
- درخواست «یک کد پایتون بنویس» → `guard`، بدون فراخوانی مدل اصلی/ابزار.
- قطع اتصال در میانهٔ اجرا → وضعیت گفتگو `aborted` و متن ناقص ذخیره شد.
- UI: ارسال از کادر هیرو، نمایش چیپ «آب‌وهوا»، استریم پاسخ، بدون خطای کنسول.

**برای تأیید نهایی با مدل واقعی** فقط `OPENCODE_API_KEY` را بدهید (و مدل انتخابی) تا یک اجرای واقعی هم انجام شود؛ همهٔ ابزارها و UI بدون کلید تست شده‌اند.

---

## ۱۱. دیباگ و لاگ‌ها

هر درخواست یک `requestId` دارد. اگر خطایی رخ دهد، همان شناسه زیر پیام خطا در UI («کد پیگیری») نشان داده می‌شود و در کنسول مرورگر هم لاگ می‌شود.

لاگ‌های سرور روی stdout هستند:

```bash
docker compose logs -f web | grep '\[travel:'
# یا وقتی با npm اجرا می‌کنید، همان خروجی ترمینال
```

| خط لاگ | معنی |
| --- | --- |
| `[travel:start]` | requestId، conversationId، مدل، فعال بودن جست‌وجوی وب |
| `[travel:model]` | خطای ارائه‌دهنده: status، model، endpoint، `upstreamMessage` و `upstreamBody` (کلیدها `***` می‌شوند) |
| `[travel:tool]` | خطای یک ابزار زنده (Nominatim/OSM/…) |
| `[travel:guard]` | رد شدن موضوع، یا شکست گارد (fail-open) |
| `[travel:error]` | خطای نهایی + requestId + details |
| `[travel:done]` | وضعیت پایانی، طول متن، تعداد ابزار، زمان اجرا |

### بررسی سریع مدل بدون UI

در کنسول مرورگر (وقتی روی سایت هستید):

```js
fetch("/api/travel/health?probe=1").then((r) => r.json()).then(console.log);
```

این یک completion کوچک واقعی می‌فرستد و مدل/میزبان و در صورت خطا `code`، `details.upstreamStatus` و `details.upstreamMessage` (پاک‌سازی‌شده) را برمی‌گرداند؛ لاگ `[travel:model]` هم ثبت می‌شود.

### خطاهای رایج ارائه‌دهنده

| وضعیت | معنی | چه چیزی را بررسی کنیم |
| --- | --- | --- |
| 401 / 403 | کلید رد شد | `OPENCODE_API_KEY` و نوع کلید (Console یا Go) |
| 402 | اعتبار Console کافی نیست | اگر اشتراک Go داری `TRAVEL_INFERENCE_URL` را روی endpoint Go بگذار؛ وگرنه اعتبار Console را شارژ کن |
| 404 | مدل یا مسیر API پیدا نشد | `TRAVEL_MODEL` بدون پیشوند provider، و `TRAVEL_INFERENCE_URL` |
| 400 / 422 | درخواست رد شد | پشتیبانی tool calling توسط مدل، نام مدل، endpoint |
| 429 | محدودیت نرخ | کمی بعد دوباره تلاش؛ سهمیهٔ ارائه‌دهنده |
| 5xx | قطعی ارائه‌دهنده | وضعیت سرویس provider |

> بدنهٔ خطای provider هرگز خام به مرورگر نمی‌رود؛ نسخهٔ پاک‌سازی‌شده فقط در لاگ سرور ثبت می‌شود.

## ۱۲. محدودیت‌ها

- پیش‌بینی هوا حداکثر ۱۶ روز؛ برای تاریخ دورتر باید بازهٔ اقلیمی تخمینی گفته شود.
- OSRM ترافیک لحظه‌ای ندارد؛ زمان رانندگی تقریبی است.
- Overpass عمومی ممکن است شلوغ باشد؛ میرورها و کش کمک می‌کنند اما تضمین ۱۰۰٪ نیست.
- قیمت/موجودی واقعی بدون Tavily تأیید نمی‌شود و پاسخ‌ها باید صریحاً «تخمینی» باشند.
- رزرو/پرداخت در این نسخه وجود ندارد.
- محدودیت نرخ و SQLite برای یک نمونهٔ Node طراحی شده‌اند.
