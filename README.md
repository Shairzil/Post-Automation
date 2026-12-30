# haeli-x AI Marketing Agent

Facebook, Instagram ar LinkedIn er jonno multi-agent marketing app. Next.js full-stack + Prisma + OpenRouter.
Multi-company: Haeli-X ei system ta nextED ke ar je kono company ke bikri korte parbe — protita company nijer account khule nijer page, post, lead alada rakhe.

## 7 ta AI agent

| Agent | Ki kore |
|---|---|
| **Strategist** | Goal theke A to Z funnel plan: AWARENESS → CONSIDERATION → LEAD → RETARGETING, din-wise post idea, ads advice |
| **Copywriter** | Protita platform er jonno alada caption + hashtag, reel er script, image prompt |
| **Creative** | OpenRouter image model diye post er image banay |
| **Publisher** | Schedule time hole nije nije post kore (proti minute check) |
| **Ads** | Leads (Instant Form) / Messages (Messenger) / Traffic / Awareness campaign banay — AI 3 ta A/B ad copy, interest targeting, lead form question; post boost o kore. Sob **PAUSED** obosthay toiri hoy |
| **Ads Optimizer** | Proti ghontay Ads Manager er shob ad er khoroch, lead, CPL, CTR ane. Ads autopilot ON thakle kharap ad pause kore, valo ad er budget 20% barai (apnar limit er moddhe) |
| **Inbox** | Messenger + Instagram DM pore, FAQ theke reply dey, phone number chay, lead banay; na jana prosno hole "Manush lagbe" mark kore |
| **Community** | Comment e public reply + "inbox e details dilam" private message (DM) pathay, lead dhore |
| **Lead scorer + Analyst** | Lead ke 0-100 score (HOT/WARM/COLD) dey, CRM/Google Sheet e pathay; organic + ads mile report lekhe |

**Autopilot** switch ON korle: notun post nije approve hoy, comment ar DM reply nije chole jay.
**Ads autopilot** alada switch (Ads Manager tab) — taka khoroch er bishoy, tai default OFF.

### Auto Content Agent (AI nije post banay + schedule kore)

**Auto Content (AI)** tab:
1. **Settings:** page, din e koyta post, koto diner, shomoy (khali = AI best time), style, logo, reference design, focus topic. "Nije post korbe" off thakle post Draft e thake (prothom dike off rakhun).
2. **Page analyze koro:** page er shesh 50 ta post er like/comment/share, kon shomoy valo, ki kaj kore/kore na, content pillar, (web research on thakle) trend.
3. **Ekhoni N ta post banao:** AI idea → Gemini design → chobi dekhe caption → best shomoy e schedule. Background e chole, progress dekhay.
4. **Autopilot ON:** 30 min por por check kore — shamner 3 diner post kome gele nije notun batch banay (6 ghontay ekbar er beshi na).

Update er por database e notun column lagbe: server bondho kore `npx prisma db push`, tarpor `npm run dev`.

### Post Studio (Gemini) + ekbare onek post

1. **Post Studio** tab → post ki niye likhun (headline/point dite paren, na dile AI likhbe) → style, size (1:1, 4:5, 9:16, 16:9), logo ar reference design upload → **Design banao**. Gemini 1-4 ta design dey.
2. Pochondo na hole niche "headline boro koro", "background blue koro" likhe **Edit** — notun version ashe.
3. **Queue te jog** → queue te chobi dekhe **AI caption**, ba nijer caption. Nijer banano onek chobi/video ekbare o queue te dewa jay.
4. Platform, prothom post er somoy ar **koto ghonta por por** (jemon 2 ghonta) diye **Shob schedule koro** → app nije ek ek kore post kore.

Ek page e duita auto-post er majhe kompokkhe 20 minute rakha hoy, tai PC bondho theke chalu korle shob ek sathe jabe na. Chobir moddhe Bangla lekha AI majhe majhe bhul kore — gurutto purno lekha English e rakhun.

### Lead kothay theke ashe (sob Leads tab e ek jaygay)

1. Facebook Lead Ads form (app theke banano ba Ads Manager e banano — duitai)
2. Messenger / Instagram DM (AI kotha bole phone number nibe)
3. Comment ("fee koto?")
4. Website form (Settings e code ache)
5. Manual (phone e ashle team add korbe)

Protita lead: AI score + "next action" → Settings e CRM URL dile nije CRM/Google Sheet e jay → calling team Leads tab e status update kore (NEW → CONTACTED → CONVERTED/LOST).

## Folder structure

```
marketing ai agent/
├─ package.json
├─ tsconfig.json
├─ next.config.mjs
├─ .env.example          -> copy kore .env banan
├─ instrumentation.ts    -> server start e scheduler chalu kore
├─ prisma/
│  └─ schema.prisma
├─ lib/
│  ├─ db.ts
│  ├─ auth.ts
│  ├─ ai.ts              -> OpenRouter (text + image), media file
│  ├─ agents.ts          -> strategist, copywriter, creative, publisher, community, scorer, analyst
│  ├─ ads.ts             -> ad campaign builder, lead form, performance, optimizer
│  ├─ inbox.ts           -> Messenger / Instagram DM agent
│  ├─ leads.ts           -> lead joma, Lead Ads sync, CRM e pathano
│  ├─ social.ts          -> Facebook / Instagram / LinkedIn API
│  └─ scheduler.ts
└─ app/
   ├─ layout.tsx
   ├─ globals.css
   ├─ page.tsx           -> login / register
   ├─ dashboard/
   │  └─ page.tsx        -> puro dashboard
   └─ api/
      └─ [...path]/
         └─ route.ts     -> shob API (folder er nam hubohu "[...path]")
```

## Local e chalano (Windows)

Node.js 20 ba tar beshi lagbe.

```bash
cd "E:\marketing ai agent"
copy .env.example .env        # tarpor .env e OPENROUTER_API_KEY bosan
npm install
npx prisma db push
npm run dev
```

> **Update korle** (notun version er file boshale): server bondho kore `npx prisma db push` abar chalan (database e notun table/column jog hobe, purono data thakbe), tarpor `npm run dev`.

Browser e `http://localhost:3000` → **Register** → company account khulun (jemon "nextED").
Tarpor: **Settings** e brand info → **Social Accounts** e page connect → **Campaign** e plan banan → **Shob post toiri koro** → Posts tab e check kore **Approve & schedule**.

> Local e Facebook ar LinkedIn post kaj korbe. **Instagram e image/video post er jonno app ta public https URL e thakte hobe** (Instagram nijer server theke image download kore). Tai Instagram test VPS e deploy korar por korun.

## AI key (Groq + Gemini)

App duita AI use kore:

| Kaj | Provider | Key kothay pabe |
|---|---|---|
| Lekha: caption, plan, inbox/comment reply, lead score, report, page analysis, web research | **Groq** | console.groq.com → API Keys → Create (free tier ache, limit er moddhe) |
| Chobi: Post Studio design, Auto Content design, chobi dekhe caption | **Google Gemini** | aistudio.google.com → Get API key → Create |

`.env` e:
```
GROQ_API_KEY="gsk_..."
GEMINI_API_KEY="AIza..."
```
Server restart korun. Settings tab er upore "AI connection" e duitai sobuj dekhabe.

### fal.ai (Gemini er moto design, fal e bill)

1. **fal.ai** e Sign up (Google/GitHub) → **Dashboard → Keys → Add key** → key copy.
2. `.env` e:
```
FAL_KEY="..."
IMAGE_PROVIDER="fal"
```
3. Server restart → Settings → AI connection e "fal.ai (nano-banana)" dekhabe.

Default model `fal-ai/nano-banana` (Google Gemini 2.5 Flash Image) — chobir moddhe lekha, logo, reference style bujhe; "Edit" o kaj kore. Signup er free credit shesh hole fal.ai te billing add korte hobe. Credit shesh hole Cloudflare key thakle app nije Cloudflare template e chole jay.

### Free chobi: Cloudflare (Gemini billing chara)

Cloudflare Workers AI (FLUX) shudhu background chobi banay, ar app nije tar upor headline, point, website ar logo boshiye Haeli-X template e post banay (3 ta layout ghuriye). Free daily limit ache.

1. **dash.cloudflare.com** e login → dan dike **Account ID** copy.
2. Upore dan e profile → **My Profile → API Tokens → Create Token** → **"Workers AI"** template → Continue → Create → token copy.
3. `.env` e:
```
CLOUDFLARE_ACCOUNT_ID="..."
CLOUDFLARE_API_TOKEN="..."
IMAGE_PROVIDER="cloudflare"
```
4. Server restart. Settings → AI connection e "Cloudflare FLUX + Haeli-X template (free)" dekhabe.

Template mode e: chobir lekha English e rakhun (Bangla juktakkhor thik moto na-o ashte pare), ar "Edit" hoy na — headline/point bodle abar Design banan. `IMAGE_PROVIDER` khali rakhle Gemini age chesta kore, limit/billing error hole nije Cloudflare e chole jay.

- Groq **chobi banate pare na**, tai design er jonno Cloudflare (free) ba Gemini key lagbe. Gemini image er jonno Google AI Studio te billing chalu korte hote pare (protita chobi te kichu khoroch).
- Groq free tier e minute/din e limit ache. Limit e porle app nije opekkha kore abar chesta kore; beshi kaj hole Groq e billing chalu korun.
- OpenRouter key dileo cholbe (Groq/Gemini na thakle oita use hoy).

## Meta (Facebook + Instagram) token

1. https://developers.facebook.com → **My Apps → Create App** → type **Business**.
2. App e **Facebook Login for Business**, **Pages API**, **Instagram Graph API**, **Marketing API** use case add korun.
3. Instagram account ke **Business/Creator** banan ar Facebook Page er sathe link korun.
4. **Tools → Graph API Explorer** → apnar app select → **Get User Access Token** → ei permission gulo tick korun:
   `pages_show_list, pages_read_engagement, pages_manage_posts, pages_manage_engagement, pages_read_user_content, pages_messaging, pages_manage_metadata, leads_retrieval, instagram_basic, instagram_content_publish, instagram_manage_comments, instagram_manage_messages, ads_management, ads_read, business_management`
5. Token ta **long-lived** korun (na hole 1-2 ghontay expire hoy). Browser e ei URL open korun:
   ```
   https://graph.facebook.com/v23.0/oauth/access_token?grant_type=fb_exchange_token&client_id=APP_ID&client_secret=APP_SECRET&fb_exchange_token=SHORT_TOKEN
   ```
   Je `access_token` ashbe seta copy korun.
6. App e **Social Accounts → Meta user token** box e paste → **Import**. Apnar shob page ar linked Instagram nije add hobe (page token expire hoy na).
7. Boost er jonno: Ads Manager er URL e `act=123456789` — oi number ta page er **Ad account** ghore din.

### Webhook (real-time lead + DM) — VPS e deploy er por

Webhook chara o app 3 minute por por nije DM ar lead form check kore. Real-time chaile:

1. `.env` e `META_APP_SECRET` (App → Settings → Basic → App Secret) ar `META_VERIFY_TOKEN` (nijer banano lomba random lekha) din.
2. Meta App → **Webhooks** product add → **Page** object:
   Callback URL `https://APNAR-DOMAIN/api/webhooks/meta`, Verify token = `META_VERIFY_TOKEN` → subscribe: `leadgen`, `messages`, `feed`.
3. **Instagram** object e o ek-i URL → `messages` subscribe.
4. App er **Social Accounts** e protita page/IG er pashe **Webhook ON** chapun.
5. Lead Ads er jonno: Meta Business Suite → **Lead Access** e apnar app ke access din (na dile lead ashbe na).

### Ad campaign banano (Ads Manager tab) — A to Z

Age: Social Accounts e page er **Ad account** ID, Settings e **Privacy Policy URL** ar **website** din.

| Dhap | Ki set kora jay |
|---|---|
| Objective | Leads (Instant Form), Messages (Messenger), Traffic (Website), Awareness (Reach) |
| Taka & somoy | Proti din (Daily) ba mot (Lifetime) budget, shuru tarikh-somoy, koto din; Lifetime hole din er nirdishto ghonta + bar (jemon shondha 6-12, Shukro-Shoni) |
| Location | Desh, division, shohor (+10/15/25/40/80 km radius), elaka/neighborhood, zip, ba Google Maps pin + km radius |
| Manush | Boyosh, gender, bhasha (Bengali, English), interest (AI suggest kore) |
| Audience | Retargeting audience dekhao / bad dao (include/exclude) |
| Placement | Automatic, ba nije bachai: FB Feed/Story/Reels/Video/Marketplace, IG Feed/Story/Reels/Explore, Messenger Story |
| Identity | Instagram e page er bodole Instagram account er nam/chobi |
| Ad lekha | AI 3 ta A/B variant (primary text, headline, description) — edit kora jay |
| Lead form | Nam/Phone/Email auto + 6 ta nijer prosno (option soho ba free text) + Shohor, Jonmo tarikh, Gender, Pesha, Company; Higher intent (review screen); form er por Website / Call / Messenger button |
| Creative | Image, Video (video + cover image), Carousel (2-10 card, protita card e image + headline) |

Campaign + ad set + protita variant er ad Meta te **PAUSED** obosthay toiri hoy. Ads Manager e preview dekhe ON korun (ba app er performance table e **ON**).

### Audience (Ads Manager tab → Audience box)

- Je page e message korechilo / like-comment korechilo (last 1-365 din)
- Je Instagram e engage / DM korechilo
- Je lead form puron korechilo
- App er shob lead er phone/email list (SHA-256 hash kore pathano hoy)
- Lookalike: kono audience er moto notun manush (1-10%)

Jemon: "Messaged 90 din" ke **dekhao**, "Lead form submit" ke **bad dao** → je kotha boleche kintu form dey nai tader abar ad. Prothombar Ads Manager e Custom Audience terms accept korte hote pare; audience bhorte kichu ghonta lagte pare.

### Messenger niyom

- User er shesh message er **24 ghontar moddhe** reply dite hoy — er por app reply pathate parbe na (Meta block kore).
- Comment er private reply comment er **7 diner moddhe** jete hoy.
- Apnar team Meta Business Suite theke kono conversation e nije reply dile, oi conversation e AI nije bondho hoye jay (webhook ON thakle). App er Inbox theke "AI bondho/chalu" o kora jay.

## CRM / Google Sheet e lead

Settings → **CRM / Google Sheet** e URL din. Notun lead ashlei JSON POST hobe:

```json
{ "event": "lead.created", "company": "nextED",
  "lead": { "id": "...", "name": "...", "contact": "017... / a@b.com", "source": "Facebook Lead Ad",
            "campaign": "...", "message": "...", "score": 82, "temperature": "HOT", "nextAction": "...",
            "fields": { "...": "..." }, "createdAt": "..." } }
```

**Google Sheet e nite:** Sheet khulun → Extensions → Apps Script → nicher code paste → Deploy → New deployment → Web app → *Execute as: Me*, *Who has access: Anyone* → URL copy kore Settings e din → **Test lead pathao**.

```javascript
function doPost(e) {
  const d = JSON.parse(e.postData.contents).lead;
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (sh.getLastRow() === 0) sh.appendRow(["Date","Name","Contact","Source","Campaign","Score","Temp","Message","Next action","Caller","Call note"]);
  sh.appendRow([new Date(d.createdAt), d.name, d.contact, d.source, d.campaign, d.score, d.temperature, d.message, d.nextAction, "", ""]);
  return ContentService.createTextOutput("ok");
}
```

**crm.nexted.app e nite:** CRM e ekta `POST /api/leads/webhook` endpoint banan je ei JSON nibe; Secret dile header `X-HX-Signature` = body er HMAC-SHA256 (hex) check korben.

## Website lead form

Settings → **Website lead form** er code copy kore website e boshan. Form submit korle lead sorasori app e ashe (AI score + CRM). Public URL (VPS) lagbe.

## "Connect with Facebook" button (client ek click e connect)

Ekbar setup korle apni ba je kono client Social Accounts e **Connect with Facebook** chepe login → page select → Allow korlei connect. Token nije long-lived hoy, bar bar connect lage na.

1. developers.facebook.com → apnar App → **Add product** → **Facebook Login for Business** (ba Facebook Login).
2. Facebook Login → **Settings** → **Valid OAuth Redirect URIs** e din: `APP_URL/api/meta/callback`
   (local e `http://localhost:3000/api/meta/callback`, VPS e `https://apnar-domain/api/meta/callback`).
3. **App settings → Basic**:
   - App ID ar App Secret copy kore `.env` e `META_APP_ID`, `META_APP_SECRET` e din → server restart.
   - Privacy Policy URL: `APP_URL/privacy` (app e ready ache — nijer tottho diye check kore nin)
   - User data deletion → Data deletion callback URL: `APP_URL/api/meta/data-deletion`
   - App domains: apnar domain
4. Social Accounts e **Connect with Facebook** chapun.

**Development mode e** shudhu App er role (Admin/Developer/Tester) ache emon manush connect korte pare — apni ar apnar team.
**Onno company (client) der jonno:** Business Verification + App Review (upor er permission gula er Advanced Access) pass korte hobe, ar app https domain (VPS) e thakte hobe. Review er age client apnake tar page er admin banale apnar Connect diyei tar page o chole ashbe.

Token paste kore Import korleo (`META_APP_ID`/`SECRET` thakle) app nije token long-lived kore ney.

## LinkedIn token

1. https://www.linkedin.com/developers → **Create app** → apnar Company Page link korun (page admin ke verify korte hobe).
2. **Products** e **Share on LinkedIn** ar **Community Management API** request korun.
3. **Auth** tab → OAuth 2.0 tools → scope `w_organization_social` (company page) ba `w_member_social` (personal) diye token banan.
4. App e **Social Accounts → Manual add**: Platform = LINKEDIN, Author URN = `urn:li:organization:<company page id>` (personal hole `urn:li:person:<id>`), token paste.
5. LinkedIn token 60 din por expire hoy — tokhon notun token diye abar add korun.
6. LinkedIn e text ar image post hoy. Video ar comment auto-reply ekhono nai.

## Video / Reel

AI puro video banay na. REEL type post e AI **script** ar **cover image** dey. Apnara video edit kore post card e **Upload** dile seta video/reel hisebe post hobe (Facebook video, Instagram Reels).

## Ads

Ad sob somoy **PAUSED** obosthay toiri hoy (campaign + ad set + ad). Ads Manager e giye check kore ON korben — bhul kore taka khoroch hobe na. Budget ad account er currency te (BDT account hole 500 = 500 taka/din).

## Onno company ke bikri korte hole (important)

- Ekhon app ta **Development mode** e: shudhu je page e apni/apnar team admin, shudhu oi page gulo chalano jabe.
- Onno company er page chalate: Meta te **Business Verification** + **App Review** (upore permission gulo er **Advanced Access**) pass korte hobe. LinkedIn eo Community Management API approval lagbe.
- Protita client company app e nijer account Register kore, nijer token diye page connect korbe. Data ek company theke arek company te dekha jay na.

## VPS e deploy (Ubuntu)

```bash
# Node 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs nginx
sudo npm i -g pm2

# code upload kore folder e jan
cd /var/www/marketing-agent
cp .env.example .env    # APP_URL="https://marketing.haeli-x.com" din, key bosan
npm install
npx prisma db push
npm run build
pm2 start npm --name marketing-agent -- start
pm2 save && pm2 startup
```

Nginx (`/etc/nginx/sites-available/marketing`):

```nginx
server {
  server_name marketing.haeli-x.com;
  client_max_body_size 200M;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 300s;
  }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/marketing /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d marketing.haeli-x.com
```

**Ekta instance chalaben** (pm2 cluster mode na) — na hole scheduler duibar post kore dite pare.

### Database (PostgreSQL)

App PostgreSQL use kore. `.env` e
`DATABASE_URL="postgresql://postgres:PASSWORD@localhost:5432/Marketing%20Agent?schema=public"` → `npx prisma db push`.
VPS e notun database banie oi nam o password din.

## Backup

`dev.db` (database) ar `uploads/` (image/video) folder backup rakhben.

## Problem hole

- **"GROQ_API_KEY .env e dewa nai"** ba **"GEMINI_API_KEY din"** → `.env` e key bosiye server restart.
- **Meta: (#200) permission** → token e permission tick kora nai, abar token banan.
- **Instagram: APP_URL public https hote hobe** → VPS e deploy korun.
- **Post FAILED** → Posts tab e lal lekha error dekhun, thik kore abar Approve korun.
- **Inbox e message ashe na** → token e `pages_messaging` / `instagram_manage_messages` nai, ba Instagram account Meta import diye add kora hoy nai (manual add e page id thake na).
- **Lead form sync e lead ashe na** → `leads_retrieval` permission ar Business Suite e **Lead Access** check korun.
- **Ad campaign fail** → error lekha Ads Manager tab er table e dekhabe (jemon ad account e payment method nai, privacy URL nai).

## Profit, Sales CRM, Landing Page, Customers (lav-loss er puro chokro)

Prothome **npx prisma db push** chalan (notun table/column ashbe, purono data thakbe). Tarpor server restart.

**1. Profit & Numbers** (sidebar)
- "Protita bikri te lav", "Gore bikrir dam", "Max CAC", "Mashik budget" din → Save.
- Ads Manager e "Performance sync" korle din-bhittik ad khoroch ashe (last 90 din).
- App dekhay: khoroch, lead, bikri, CPL, conversion, CAC, ROAS, net lav/loss, break-even, budget pace.
  Loss er dike gele lal shotorkobarta.

**2. Ads Manager → "Shiddhanto" column**
- Protita ad: Barao +20% / Chalu rakho / Opekkha / Thik koro / Bondho koro, karon shoho.
- Bikri (30d) ber kore: Lead Ad er ad nam, ba landing page link er `utm_content` = ad er nam.
- "+20%" button chaple confirm er por ad set budget barbe (Max daily budget er moddhe).

**3. Leads & Sales CRM**
- "Ekhoni call din" (5 minute er niyom) ar "Ajker follow-up" list.
- Lead khulle: Call/WhatsApp button, call log (fol + note + porer follow-up), timeline.
- Status: Notun → Jogajog hoyeche → Agrohi → Bikri hoyeche / Hariyeche (karon shoho).
- "Bikri hoyeche" korle dam jiggesh kore, customer hoy, referral code pay, Pixel e "Purchase" jay.
- **Auto follow-up**: Settings → Messaging e SMS ba WhatsApp set korun, tarpor CRM e switch ON.
  Default: lead ashar 0, 2, 5 din por message. Bikri/Hariyeche hole thame. 5 minute por por check hoy.

**4. Landing Pages & Tracking**
- Offer likhe "Page banao" → AI page lekhe (DRAFT) → Edit → "LIVE koro". Link: `https://apnar-domain/l/<slug>`.
- Pixel ID + Conversions API token dile: page e PageView/Lead, server theke Lead + Purchase (double count hoy na).
- UTM builder: protita ad e alada link (utm_content = ad er nam).
- App ta public domain e (VPS) thaklei page baire theke khulbe.

**5. Customers & Referral**
- Bikri hoya shob customer, tader referral code, ke koto jon ene diyeche.
- AI diye review / referral / offer message → shob ba select kora customer ke WhatsApp/SMS e (confirm er por).
- `{ref_link}` = LIVE landing page + `?ref=CODE` (oi link e form puron korle lead e "ref" dekhabe).

**SMS gateway URL udahoron** (Settings → Messaging):
`https://bulksmsbd.net/api/smsapi?api_key=KEY&type=text&number={to}&senderid=SENDERID&message={msg}`
Number `8801XXXXXXXXX` format e jay. WhatsApp Cloud API er jonno Phone number ID + token; 24 ghontar baire
prothom message e approved template lage (template e {{1}} = nam, {{2}} = message).

## Notun 8 ta feature (Story/Carousel, Email, Payment/Shop, AI call, Google/YouTube/TikTok, SEO, Influencer, Competitor)

Prothome: `npm install` (notun package: nodemailer), tarpor `npx prisma db push`, tarpor `npm run dev`.

**Story + Carousel post** — Posts & Schedule → "Nijer post" e Dhoron: Story ba Carousel (2-10 chobi).
Facebook Story (chobi), Instagram Story (chobi/video), Facebook multi-photo, Instagram carousel. Instagram er jonno APP_URL public https hote hobe.

**Email Marketing** — Settings → Email (SMTP) e Gmail App password ba Brevo/Zoho SMTP. Tarpor Email Marketing tab:
AI diye lekha → Draft → Test → Pathao. Open/click gona hoy, unsubscribe link nije thake.

**Payments & Online Shop** — Settings → Payment e SSLCommerz Store ID/Password (sandbox e free test).
- Payment link: kono amount + kiser jonno → link (bKash/Nagad/card). CRM e lead khulle "💳 Payment link".
- Payment hole lead nije "Bikri hoyeche" hoy, Pixel e Purchase jay.
- Online dokan: product add korun → `https://apnar-domain/shop/<public key>` link share korun.

**AI calling** — Settings → AI calling:
- Vapi: API key, assistant ID, phone number ID. Assistant prompt e {{name}}, {{offer}}, {{faq}} variable.
- Nijer agent (E:\Calling agent): app POST kore `{leadId, phone, name, offer, faq, callbackUrl}`; call shesh e agent `callbackUrl` e
  `{leadId, outcome, summary, transcript, interested, nextFollowUpAt}` POST korbe, header `X-HX-Signature` = HMAC-SHA256(body, company public key).
- CRM e "🤖 AI call" button, ba "Auto ON" korle X minute e keu call na dile AI call (shokal 9 - rat 9).
- Khoroch provider er per-minute hishabe (Vapi dashboard e dekhun).

**Google Ads / YouTube / TikTok** — "Google, YouTube & TikTok" tab:
1. Google Cloud e OAuth client banan, .env e GOOGLE_CLIENT_ID/SECRET, redirect `<APP_URL>/api/google/callback`.
   Google Ads API, Business Profile API enable korun.
2. Google Ads → API Center → developer token → .env GOOGLE_ADS_DEV_TOKEN (live account e "Basic access" apply).
3. "Connect Google" → customer ID select → Save.
- Search campaign AI diye (keyword, headline, description) PAUSED e toiri hoy.
- YouTube (Video) campaign Google Ads e banan; app khoroch/fol dekhay ar ON/OFF kore.
- TikTok: Marketing API app er long-term token + advertiser ID → khoroch/fol sync, ON/OFF.
- Shob platform er khoroch Ads Manager table ar Profit & Numbers e ek sathe.

**SEO & Google Business** — Website audit (score + ki korte hobe), keyword plan (Google Ads connect thakle ashol search sankhya),
SEO blog lekha. Google Business Profile: review dekha, AI reply, profile e post. (Business Profile API er access Google theke request korte hoy.)

**Influencer** — Instagram business/creator account er follower/engagement app nije ane (apnar Instagram business account connect thakte hobe).
Protita influencer er tracking code + link → oi link e lead/bikri/lav dekhay. AI outreach message + fit score.

**Competitor** — Instagram stats, Meta Ad Library link (Bangladesh er commercial ad API te ashe na, tai oder ad paste korte hoy),
AI bishleshon: positioning, hook, offer, faka jayga, apnar ki kora uchit.

## UGC Video Factory (onek UGC video ek sathe)

Content & Posting → **UGC Video Factory**. Prothome `npm install` (ffmpeg-static ashbe) + `npx prisma db push`.
1. Notun batch → product/offer likhun.
2. **Reaction clip** (manusher mukh, 3-6 s, 9:16) 3-5 ta ar **Demo clip** (product/app/office, 8-15 s) 3-5 ta upload.
3. "AI diye 20 ta hook" → dorkar hole edit (line: `Hook | CTA | Caption`). Video te English/Banglish - Bangla horof bhange.
4. **Pilot: 5 ta banao** → dekhun → valo hole **Shob 100 ta banao**. Background e chole, protiti video ~5-20 s.
5. **Post e pathao**: Facebook/Instagram e draft ba X ghonta por por schedule (Reels). Download o kora jay.
Combination = hook × reaction × demo (20 × 5 × 5 = 500 porjonto). Kono per-video API khoroch nai.
FFmpeg na pele .env e `FFMPEG_PATH="C:\ffmpeg\bin\ffmpeg.exe"` din.

## AI Video Maker (content likhle puro video)

Content & Posting → **AI Video Maker**. `npm run dev` nijei database update kore (`prisma db push`).
1. Content likhun (idea, offer, ba pura script) → **Creative** ba **UGC** bachun → **Video banao**.
2. App nije: script (Groq) → voice → chobi/AI presenter → motion → Bangla caption → logo + CTA end card → mp4.
3. Pochondo na hole "Script / scene edit" e kotha ba chobi bodle abar banan. Ja bodlan nai sheta notun kore banay na (abar taka kate na).
- **Creative**: chobi te zoom/pan (motion free) ba "AI motion". Voice "Nai" dile shudhu lekha + music.
- **UGC (free)**: phone-style voice-over + apnar nijer clip/AI chobi. Kotha bola AI presenter er jonno fal.ai lage (`USE_FAL="true"`, taka kate).
- **Photo video**: 1 ta chobi + 1 ta audio (max 2 minute) dile chobir manush oi audio te kotha bole. Caption audio shune nije lekhe (Groq Whisper), sheshe logo + CTA card. **Stork** (15 second ~$0.07, Pro ~$0.14): shudhu mukh ar matha nore, prompt lage na. **WaveSpeed**: haat-shorir o nore, prompt e kemon kore bolbe likha jay. Duitar key: Settings > AI connection e boshan; 15 second ~$0.23 (Fast), ~$0.45 (480p), ~$0.90 (720p). Key chara "Shudhu zoom / pan" free.
- **Free setup**: lekha = Groq, chobi = Cloudflare, voice = Azure Speech F0 (`AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`) ba Gemini.
- Nijer product/app er chobi ba clip dile AI oigula thik scene e boshay.
- Karo chobi presenter hisebe dile tar onumoti lagbe. AI presenter ke shotti customer/review hisebe dekhaben na.

## Ja ekhono nai

- LinkedIn Ads ar LinkedIn comment/DM (LinkedIn Marketing API approval lage)
- Carousel **post** (organic) — carousel ad ache
- Lead form e conditional prosno (uttor onujayi porer prosno bodlano) — eta Ads Manager e korte hobe

## Control & Growth (notun)

Sidebar er **Control & Growth** e:

| Tab | Kaj |
|---|---|
| Command | Likhe proshno ba kaj ("ei mashe koto lead", "inbox dekhao", "draft: admission offer") |
| Mash er Approval & Budget | Puro mash er post ek bare approve, mash er ad limit |
| Alerts & Audit | Alert, ke ki approve korlo, stop list, "gese kina" jachai |
| Appointment Booking | Slot toiri, public link `/book/<key>`, reminder |
| AI Visibility (AEO/GEO) | AI er uttore brand er nam/website ashe kina |
| CRM Import | Purono CRM er CSV (kauke message jay na), CRM theke event webhook |
| Agency & Group | Onno account ke access, group report, client chukti, white label nam |

Default niyom:

- **Member** publish/approve korte pare na (owner "Niyom" theke chalu korte paren). Ad ON/scale, account connect, broadcast shudhu owner.
- WhatsApp/SMS/Messenger e "STOP" / "message diben na" bolle stop list e jay. WhatsApp er ta dhorte Meta App e WhatsApp `messages` webhook (`/api/webhooks/meta`) lagbe.
- Post pathate giye uttor harale status **Jachai korun** hoy; app nije abar pathay na.
- Ad limit (0 = off) shudhu app theke ON/scale kora Meta ad atkay. Ads Manager theke chalu kora ad atkate pare na. Limit chalu thakle Google/TikTok ad app theke ON hoy na.
- Subscription billing, license server, self-host installer nai. "Client chukti" shudhu hisab rakhe.

### Test

- `npm test` — niyom gulor test (database lage na)
- `npm run simulate` — nakol Meta diye ek mash er simulation; **alada** test database lagbe (`tests/simulate.ts` er upore dhap lekha)
